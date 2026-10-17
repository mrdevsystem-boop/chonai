import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { In, Repository } from "typeorm";
import { HotProduct, HotProductSourceName } from "../database/entities/hot-product.entity";
import { AppConfig } from "../config/configuration";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { HOT_CATEGORIES, findHotCategory } from "./hot-categories";
import {
  HOT_LIST_LIMIT_DEFAULT,
  HOT_PRODUCTS_CATEGORIES_CACHE_KEY,
  hotProductsCategoryCacheKey,
  MANUAL_RANK_BASE,
} from "./hot-products.constants";
import { HotLinkState } from "./hot-link-state";
import { HotLinkType, resolveHotLink } from "./hot-link.util";
import { HotProductRefreshScheduler, HotRefreshSummary } from "./hot-product-refresh.scheduler";
import { HotProductListQueryDto, HotSort } from "./dto/hot-product-list-query.dto";
import { AdminHotProductListQueryDto } from "./dto/admin-hot-product-list-query.dto";
import { CreateHotProductDto } from "./dto/create-hot-product.dto";
import { MANUAL_ONLY_FIELDS, UpdateHotProductDto } from "./dto/update-hot-product.dto";
import { PreviewUrlDto } from "./dto/preview-url.dto";
import { parseProductPage, ProductPagePreview } from "./product-page-parser";
import { PreviewFetchError, safeFetchHtml } from "./safe-html-fetch";
import { UrlNotAllowedError } from "./ssrf-guard";

export interface HotProductRequestContext {
  adminUserId: string;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Public item shape (ARCHITECTURE.md "Public API"). `affiliate_url_override` is NEVER exposed raw — only the resolved `url`. */
export interface PublicHotProduct {
  id: string;
  name: string;
  brand: string | null;
  imageUrl: string;
  price: number;
  listPrice: number | null;
  discountPercent: number | null;
  rating: number | null;
  reviewCount: number;
  soldCount: number | null;
  sellerName: string | null;
  source: HotProductSourceName;
  sourceLabel: string;
  categorySlug: string;
  url: string;
  linkType: HotLinkType;
}

export interface HotCategorySummary {
  slug: string;
  label: string;
  count: number;
}

/** Internal cached shape: the public item + the fields needed to sort in memory after the cache read. */
interface CachedHotItem extends PublicHotProduct {
  _rank: number;
  _pinned: boolean;
}

export interface AdminHotProduct extends PublicHotProduct {
  externalId: string;
  categoryLabel: string;
  productUrl: string;
  affiliateUrlOverride: string | null;
  isHidden: boolean;
  isPinned: boolean;
  rank: number;
  lastSeenAt: string;
  /** Not shown publicly (tiki row older than staleHours and not pinned). */
  isStale: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminHotProductList {
  items: AdminHotProduct[];
  categories: { slug: string; label: string }[];
  affiliate: { wrapEnabled: boolean; healthy: boolean | null; checkedAt: string | null };
}

export interface UrlPreviewResult extends ProductPagePreview {
  /** URL after redirects — a good default for `productUrl`. */
  finalUrl: string;
  /** true when the page yielded none of name/image/price (bot-blocked or sparse page): the form should rely on manual entry. */
  empty: boolean;
}

const SOURCE_LABELS: Record<string, string> = {
  tiki: "Tiki",
  "tiki.vn": "Tiki",
  "shopee.vn": "Shopee",
  "lazada.vn": "Lazada",
  "tiktok.com": "TikTok Shop",
  "dienmayxanh.com": "Điện máy Xanh",
  "thegioididong.com": "Thế Giới Di Động",
  "cellphones.com.vn": "CellphoneS",
  "fptshop.com.vn": "FPT Shop",
};

/** Human-readable shop label for a manual row, derived from its product URL's host (no invented data). */
export function sourceLabelFor(source: HotProductSourceName, productUrl: string): string {
  if (source === "tiki") return SOURCE_LABELS.tiki;
  try {
    const host = new URL(productUrl).hostname.replace(/^(www|m)\./i, "").toLowerCase();
    const known = Object.keys(SOURCE_LABELS).find((k) => k !== "tiki" && (host === k || host.endsWith(`.${k}`)));
    return known ? SOURCE_LABELS[known] : host;
  } catch {
    return "Khác";
  }
}

/**
 * In-memory twin of the public SQL visibility rule (ARCHITECTURE.md): visible
 * = !is_hidden AND (is_pinned OR source='manual' OR last_seen_at newer than
 * staleHours). Used for the Admin `isStale` flag and unit-tested; the SQL in
 * `visibleQuery()` is the authoritative read path (proven live against Postgres).
 */
export function isHotProductStale(row: { source: HotProductSourceName; isPinned: boolean; lastSeenAt: Date }, staleHours: number, now = Date.now()): boolean {
  return row.source === "tiki" && !row.isPinned && now - row.lastSeenAt.getTime() > staleHours * 3_600_000;
}

export function isHotProductVisible(row: { source: HotProductSourceName; isPinned: boolean; isHidden: boolean; lastSeenAt: Date }, staleHours: number, now = Date.now()): boolean {
  return !row.isHidden && !isHotProductStale(row, staleHours, now);
}

function discountPercentOf(price: number, listPrice: number | null): number | null {
  if (listPrice === null || listPrice <= price) return null;
  return Math.round(((listPrice - price) / listPrice) * 100);
}

/** Pinned first (stable), then the requested sort. Pure — unit tested. */
export function sortHotItems<T extends { _rank: number; _pinned: boolean; price: number; discountPercent: number | null; name: string }>(items: T[], sort: HotSort): T[] {
  const byHot = (a: T, b: T) => a._rank - b._rank || a.name.localeCompare(b.name);
  const sorters: Record<HotSort, (a: T, b: T) => number> = {
    hot: byHot,
    discount: (a, b) => (b.discountPercent ?? -1) - (a.discountPercent ?? -1) || byHot(a, b),
    price_asc: (a, b) => a.price - b.price || byHot(a, b),
    price_desc: (a, b) => b.price - a.price || byHot(a, b),
  };
  const cmp = sorters[sort];
  return [...items].sort((a, b) => Number(b._pinned) - Number(a._pinned) || cmp(a, b));
}

/**
 * Feature: hot-products. Owns persistence + read/resolve logic for both the
 * public showcase and the Admin screen (same single-service-two-controllers
 * shape as `ProductDiscoveryService`). The refresh job lives in
 * `HotProductRefreshScheduler`; this service only triggers it for the Admin
 * "Làm mới ngay" action.
 */
@Injectable()
export class HotProductsService {
  private readonly logger = new Logger(HotProductsService.name);

  constructor(
    @InjectRepository(HotProduct) private readonly products: Repository<HotProduct>,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
    private readonly linkState: HotLinkState,
    private readonly refresher: HotProductRefreshScheduler,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  // ------------------------------------------------------------------
  // Public reads
  // ------------------------------------------------------------------

  async listCategories(): Promise<HotCategorySummary[]> {
    return this.cache.getOrSet(HOT_PRODUCTS_CATEGORIES_CACHE_KEY, () => this.loadCategories());
  }

  private async loadCategories(): Promise<HotCategorySummary[]> {
    const rows = await this.visibleQuery()
      .select("p.categorySlug", "slug")
      .addSelect("COUNT(*)::int", "count")
      .groupBy("p.categorySlug")
      .getRawMany<{ slug: string; count: number }>();
    const counts = new Map(rows.map((r) => [r.slug, Number(r.count)]));
    return HOT_CATEGORIES.filter((c) => (counts.get(c.slug) ?? 0) > 0).map((c) => ({ slug: c.slug, label: c.label, count: counts.get(c.slug) ?? 0 }));
  }

  async listProducts(query: HotProductListQueryDto): Promise<PublicHotProduct[]> {
    if (query.ids && query.ids.length > 0) {
      return this.loadByIds([...new Set(query.ids)]);
    }
    if (!query.category) {
      throw new BadRequestException("Vui lòng chọn danh mục hoặc truyền danh sách sản phẩm cần so sánh");
    }
    const items = await this.cache.getOrSet(hotProductsCategoryCacheKey(query.category), () => this.loadCategoryItems(query.category as string));
    const sorted = sortHotItems(items, query.sort ?? "hot");
    return sorted.slice(0, query.limit ?? HOT_LIST_LIMIT_DEFAULT).map(stripInternal);
  }

  private async loadCategoryItems(slug: string): Promise<CachedHotItem[]> {
    const rows = await this.visibleQuery().andWhere("p.categorySlug = :slug", { slug }).getMany();
    return rows.map((r) => this.toCachedItem(r));
  }

  private async loadByIds(ids: string[]): Promise<PublicHotProduct[]> {
    const rows = await this.visibleQuery().andWhere({ id: In(ids) }).getMany();
    const byId = new Map(rows.map((r) => [r.id, r]));
    // keep the requested order; silently drop ids that are hidden/stale/unknown
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [stripInternal(this.toCachedItem(row))] : [];
    });
  }

  /** ARCHITECTURE.md visibility rule: !is_hidden AND (is_pinned OR source='manual' OR last_seen_at > now() - staleHours). */
  private visibleQuery() {
    const { staleHours } = this.config.get("hotProducts", { infer: true });
    return this.products
      .createQueryBuilder("p")
      .where("p.isHidden = false")
      .andWhere("(p.isPinned = true OR p.source = 'manual' OR p.lastSeenAt > now() - (CAST(:staleHours AS text) || ' hours')::interval)", { staleHours });
  }

  private linkCtx() {
    return { deeplinkBase: this.config.get("hotProducts", { infer: true }).deeplinkBase, affiliateHealthy: this.linkState.isAffiliateHealthy() };
  }

  private toPublic(row: HotProduct): PublicHotProduct {
    const link = resolveHotLink(row, this.linkCtx());
    return {
      id: row.id,
      name: row.name,
      brand: row.brand,
      imageUrl: row.imageUrl,
      price: Number(row.price),
      listPrice: row.listPrice === null ? null : Number(row.listPrice),
      discountPercent: row.discountPercent,
      rating: row.rating === null ? null : Number(row.rating),
      reviewCount: row.reviewCount,
      soldCount: row.soldCount,
      sellerName: row.sellerName,
      source: row.source,
      sourceLabel: sourceLabelFor(row.source, row.productUrl),
      categorySlug: row.categorySlug,
      url: link.url,
      linkType: link.linkType,
    };
  }

  private toCachedItem(row: HotProduct): CachedHotItem {
    return { ...this.toPublic(row), _rank: row.rank, _pinned: row.isPinned };
  }

  // ------------------------------------------------------------------
  // Admin
  // ------------------------------------------------------------------

  async adminList(query: AdminHotProductListQueryDto, ctx: HotProductRequestContext): Promise<AdminHotProductList> {
    const qb = this.products.createQueryBuilder("p");
    if (query.category) qb.andWhere("p.categorySlug = :c", { c: query.category });
    if (!query.includeHidden) qb.andWhere("p.isHidden = false");
    qb.orderBy("p.categorySlug", "ASC").addOrderBy("p.isPinned", "DESC").addOrderBy("p.rank", "ASC").addOrderBy("p.name", "ASC");
    const rows = await qb.getMany();

    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_HOT_PRODUCTS_LIST_VIEW",
      resourceType: "hot_product",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });

    const { deeplinkBase } = this.config.get("hotProducts", { infer: true });
    return {
      items: rows.map((r) => this.toAdmin(r)),
      categories: HOT_CATEGORIES.map((c) => ({ slug: c.slug, label: c.label })),
      affiliate: {
        wrapEnabled: !!deeplinkBase,
        healthy: deeplinkBase ? this.linkState.isAffiliateHealthy() : null,
        checkedAt: this.linkState.getCheckedAt()?.toISOString() ?? null,
      },
    };
  }

  private toAdmin(row: HotProduct): AdminHotProduct {
    const { staleHours } = this.config.get("hotProducts", { infer: true });
    const stale = isHotProductStale(row, staleHours);
    return {
      ...this.toPublic(row),
      externalId: row.externalId,
      categoryLabel: findHotCategory(row.categorySlug)?.label ?? row.categorySlug,
      productUrl: row.productUrl,
      affiliateUrlOverride: row.affiliateUrlOverride,
      isHidden: row.isHidden,
      isPinned: row.isPinned,
      rank: row.rank,
      lastSeenAt: row.lastSeenAt.toISOString(),
      isStale: stale,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async getOrThrow(id: string): Promise<HotProduct> {
    const row = await this.products.findOne({ where: { id } });
    if (!row) throw new NotFoundException("Không tìm thấy sản phẩm");
    return row;
  }

  async adminCreate(dto: CreateHotProductDto, ctx: HotProductRequestContext): Promise<AdminHotProduct> {
    const price = dto.price;
    const listPrice = dto.listPrice ?? null;
    this.assertListPrice(price, listPrice);

    const rank = await this.nextManualRank(dto.categorySlug);
    const saved = await this.products.save(
      this.products.create({
        source: "manual",
        externalId: randomUUID(),
        categorySlug: dto.categorySlug,
        name: dto.name,
        brand: dto.brand ?? null,
        imageUrl: dto.imageUrl,
        price: String(price),
        listPrice: listPrice === null ? null : String(listPrice),
        discountPercent: discountPercentOf(price, listPrice),
        rating: dto.rating === undefined || dto.rating === null ? null : dto.rating.toFixed(2),
        reviewCount: dto.reviewCount ?? 0,
        soldCount: dto.soldCount ?? null,
        sellerName: dto.sellerName ?? null,
        productUrl: dto.productUrl,
        affiliateUrlOverride: dto.affiliateUrlOverride ?? null,
        isHidden: false,
        isPinned: false,
        rank,
        lastSeenAt: new Date(),
      })
    );
    await this.invalidateAll();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_HOT_PRODUCT_CREATE",
      resourceType: "hot_product",
      resourceId: saved.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { categorySlug: saved.categorySlug, hasAffiliateOverride: !!saved.affiliateUrlOverride },
    });
    return this.toAdmin(saved);
  }

  async adminUpdate(id: string, dto: UpdateHotProductDto, ctx: HotProductRequestContext): Promise<AdminHotProduct> {
    const row = await this.getOrThrow(id);
    const changed: string[] = [];

    const touchedContent = MANUAL_ONLY_FIELDS.filter((f) => dto[f] !== undefined);
    if (touchedContent.length > 0 && row.source !== "manual") {
      throw new BadRequestException("Chỉ sản phẩm nhập thủ công mới sửa được nội dung. Với sản phẩm Tiki, chỉ chỉnh được link affiliate, ẩn/hiện và ghim.");
    }

    if (dto.affiliateUrlOverride !== undefined) {
      row.affiliateUrlOverride = dto.affiliateUrlOverride;
      changed.push("affiliateUrlOverride");
    }
    if (dto.isHidden !== undefined) {
      row.isHidden = dto.isHidden;
      changed.push("isHidden");
    }
    if (dto.isPinned !== undefined) {
      row.isPinned = dto.isPinned;
      changed.push("isPinned");
    }

    if (row.source === "manual" && touchedContent.length > 0) {
      if (dto.name !== undefined) row.name = dto.name;
      if (dto.imageUrl !== undefined) row.imageUrl = dto.imageUrl;
      if (dto.productUrl !== undefined) row.productUrl = dto.productUrl;
      if (dto.brand !== undefined) row.brand = dto.brand;
      if (dto.sellerName !== undefined) row.sellerName = dto.sellerName;
      if (dto.rating !== undefined) row.rating = dto.rating === null ? null : dto.rating.toFixed(2);
      if (dto.reviewCount !== undefined) row.reviewCount = dto.reviewCount;
      if (dto.soldCount !== undefined) row.soldCount = dto.soldCount;

      const price = dto.price !== undefined ? dto.price : Number(row.price);
      const listPrice = dto.listPrice !== undefined ? dto.listPrice : row.listPrice === null ? null : Number(row.listPrice);
      this.assertListPrice(price, listPrice);
      row.price = String(price);
      row.listPrice = listPrice === null ? null : String(listPrice);
      row.discountPercent = discountPercentOf(price, listPrice);

      if (dto.categorySlug !== undefined && dto.categorySlug !== row.categorySlug) {
        row.categorySlug = dto.categorySlug;
        row.rank = await this.nextManualRank(dto.categorySlug);
      }
      row.lastSeenAt = new Date(); // manual rows: now() on create/edit
      changed.push(...touchedContent);
    }

    const saved = await this.products.save(row);
    await this.invalidateAll();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_HOT_PRODUCT_UPDATE",
      resourceType: "hot_product",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { changedFields: changed, hasAffiliateOverride: !!saved.affiliateUrlOverride },
    });
    return this.toAdmin(saved);
  }

  /** Only `source='manual'` rows are deletable; fetched rows are hidden instead (the next refresh would just recreate them). */
  async adminDelete(id: string, ctx: HotProductRequestContext): Promise<void> {
    const row = await this.getOrThrow(id);
    if (row.source !== "manual") {
      throw new BadRequestException("Chỉ xóa được sản phẩm nhập thủ công. Với sản phẩm Tiki, hãy dùng chức năng Ẩn.");
    }
    await this.products.delete(id);
    await this.invalidateAll();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_HOT_PRODUCT_DELETE",
      resourceType: "hot_product",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }

  async adminRefresh(ctx: HotProductRequestContext): Promise<HotRefreshSummary> {
    const summary = await this.refresher.runOnce();
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_HOT_PRODUCTS_REFRESH",
      resourceType: "hot_product",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { skipped: summary.skipped, ok: summary.categories.filter((c) => c.status === "ok").length, failed: summary.categories.filter((c) => c.status === "failed").length },
    });
    return summary;
  }

  /**
   * Best-effort product-page preview for the Admin "Lấy thông tin" button.
   * SSRF-hardened (see ssrf-guard.ts / safe-html-fetch.ts). Blocked and
   * failed attempts are audited too (host only — never the full URL, which
   * may carry tokens) because a blocked attempt is a security signal.
   */
  async previewUrl(dto: PreviewUrlDto, ctx: HotProductRequestContext): Promise<UrlPreviewResult> {
    const host = safeHost(dto.url);
    const record = (outcome: string) =>
      this.audit.record({
        actorUserId: ctx.adminUserId,
        actorType: "ADMIN",
        action: "ADMIN_HOT_PRODUCT_PREVIEW_URL",
        resourceType: "hot_product",
        requestId: ctx.requestId,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { host, outcome },
      });

    try {
      const { finalUrl, html } = await safeFetchHtml(dto.url);
      const parsed = parseProductPage(html, finalUrl.toString());
      await record("ok");
      return { ...parsed, finalUrl: finalUrl.toString(), empty: parsed.name === null && parsed.imageUrl === null && parsed.price === null };
    } catch (err) {
      if (err instanceof UrlNotAllowedError) {
        await record("blocked");
        throw new BadRequestException({ code: "URL_NOT_ALLOWED", message: err.message });
      }
      if (err instanceof PreviewFetchError) {
        await record("fetch_failed");
        throw new BadRequestException({ code: "PREVIEW_FETCH_FAILED", message: err.message });
      }
      this.logger.warn(`preview-url unexpected error for host ${host}: ${err instanceof Error ? err.message : String(err)}`);
      await record("error");
      throw new BadRequestException({ code: "PREVIEW_FETCH_FAILED", message: "Không lấy được thông tin từ trang này. Vui lòng nhập thông tin thủ công." });
    }
  }

  // ------------------------------------------------------------------
  // helpers
  // ------------------------------------------------------------------

  private assertListPrice(price: number, listPrice: number | null): void {
    if (listPrice !== null && listPrice <= price) {
      throw new BadRequestException("Giá gốc phải lớn hơn giá bán (hoặc để trống nếu không giảm giá)");
    }
  }

  private async nextManualRank(categorySlug: string): Promise<number> {
    const result = await this.products
      .createQueryBuilder("p")
      .select("MAX(p.rank)", "max")
      .where("p.source = 'manual' AND p.categorySlug = :c", { c: categorySlug })
      .getRawOne<{ max: number | null }>();
    return result?.max === null || result?.max === undefined ? MANUAL_RANK_BASE : Number(result.max) + 1;
  }

  private async invalidateAll(): Promise<void> {
    await this.cache.invalidateMany([HOT_PRODUCTS_CATEGORIES_CACHE_KEY, ...HOT_CATEGORIES.map((c) => hotProductsCategoryCacheKey(c.slug))]);
  }
}

function stripInternal(item: CachedHotItem): PublicHotProduct {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _rank, _pinned, ...pub } = item;
  return pub;
}

function safeHost(raw: string): string | null {
  try {
    return new URL(raw).hostname.slice(0, 255);
  } catch {
    return null;
  }
}

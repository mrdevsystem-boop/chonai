import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { AiSearchKeyword } from "../database/entities/ai-search-keyword.entity";
import { DiscoveredProductCache } from "../database/entities/discovered-product-cache.entity";
import { ProductSearchQuery } from "../database/entities/product-search-query.entity";
import { TrendingKeywordCandidate, TrendingKeywordCandidateStatus } from "../database/entities/trending-keyword-candidate.entity";
import { AuditService } from "../audit/audit.service";
import { CacheService } from "../common/cache.service";
import { AppConfig } from "../config/configuration";
import { PRODUCT_DISCOVERY_PORT, ProductDiscoveryPort } from "./product-discovery.port";
import { CreateProductKeywordDto } from "./dto/create-product-keyword.dto";
import { UpdateProductKeywordDto } from "./dto/update-product-keyword.dto";
import { ApproveTrendingCandidateDto } from "./dto/approve-trending-candidate.dto";
import { matchesKeyword, normalize } from "./providers/accesstrade.provider";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §E). Single Redis key, no
 * parameterization — the public read has no query params, no per-visitor
 * variance (NFR-1).
 */
export const PUBLIC_FEATURED_CACHE_KEY = "product-discovery:featured";

export interface ProductKeywordRequestContext {
  adminUserId: string;
  requestId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AiSearchKeywordAdminView {
  id: string;
  text: string;
  campaign: string;
  order: number;
  isActive: boolean;
  createdByAdminId: string | null;
  /** null = "chưa cập nhật". */
  lastResolvedAt: string | null;
  /** null = never resolved; 0 = "không có sản phẩm phù hợp"; >0 = "N sản phẩm". */
  lastResolvedProductCount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicDiscoveredProduct {
  externalId: string;
  name: string;
  imageUrl: string;
  price: string;
  currency: string;
  affiliateUrl: string;
}

export interface FeaturedKeywordProducts {
  keywordId: string;
  keywordText: string;
  products: PublicDiscoveredProduct[];
}

export interface TrendingKeywordCandidateAdminView {
  id: string;
  text: string;
  normalizedText: string;
  searchCount: number;
  status: TrendingKeywordCandidateStatus;
  firstSeenAt: string;
  lastComputedAt: string;
  decidedByAdminId: string | null;
  decidedAt: string | null;
  createdAiSearchKeywordId: string | null;
  createdAt: string;
}

function toTrendingCandidateAdminView(c: TrendingKeywordCandidate): TrendingKeywordCandidateAdminView {
  return {
    id: c.id,
    text: c.text,
    normalizedText: c.normalizedText,
    searchCount: c.searchCount,
    status: c.status,
    firstSeenAt: c.firstSeenAt.toISOString(),
    lastComputedAt: c.lastComputedAt.toISOString(),
    decidedByAdminId: c.decidedByAdminId,
    decidedAt: c.decidedAt ? c.decidedAt.toISOString() : null,
    createdAiSearchKeywordId: c.createdAiSearchKeywordId,
    createdAt: c.createdAt.toISOString(),
  };
}

function toAdminView(k: AiSearchKeyword): AiSearchKeywordAdminView {
  return {
    id: k.id,
    text: k.text,
    campaign: k.campaign,
    order: k.order,
    isActive: k.isActive,
    createdByAdminId: k.createdByAdminId,
    lastResolvedAt: k.lastResolvedAt ? k.lastResolvedAt.toISOString() : null,
    lastResolvedProductCount: k.lastResolvedProductCount,
    createdAt: k.createdAt.toISOString(),
    updatedAt: k.updatedAt.toISOString(),
  };
}

/**
 * Owns all persistence for this feature (keyword CRUD, cache-table read, the
 * "which keywords are due" query lives in the scheduler) — the only thing
 * injected into both `AdminProductKeywordsController` and
 * `PublicProductDiscoveryController`, mirroring the (reverted)
 * admin-ai-prompts design's single-service-two-controllers shape
 * (ARCHITECTURE.md §A).
 */
@Injectable()
export class ProductDiscoveryService {
  private readonly logger = new Logger(ProductDiscoveryService.name);

  constructor(
    @InjectRepository(AiSearchKeyword) private readonly keywords: Repository<AiSearchKeyword>,
    @InjectRepository(DiscoveredProductCache) private readonly cacheRows: Repository<DiscoveredProductCache>,
    @InjectRepository(ProductSearchQuery) private readonly searchQueries: Repository<ProductSearchQuery>,
    @InjectRepository(TrendingKeywordCandidate) private readonly trendingCandidates: Repository<TrendingKeywordCandidate>,
    @Inject(PRODUCT_DISCOVERY_PORT) private readonly provider: ProductDiscoveryPort,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
    private readonly config: ConfigService<AppConfig, true>
  ) {}

  private async getOrThrow(id: string): Promise<AiSearchKeyword> {
    const keyword = await this.keywords.findOne({ where: { id } });
    if (!keyword) throw new NotFoundException("Không tìm thấy từ khóa");
    return keyword;
  }

  async list(ctx: ProductKeywordRequestContext): Promise<{ items: AiSearchKeywordAdminView[]; accesstradeConfigured: boolean }> {
    const rows = await this.keywords.find({ order: { order: "ASC", createdAt: "ASC" } });
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_PRODUCT_KEYWORDS_LIST_VIEW",
      resourceType: "ai_search_keyword",
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return { items: rows.map(toAdminView), accesstradeConfigured: this.provider.isConfigured() };
  }

  async create(dto: CreateProductKeywordDto, ctx: ProductKeywordRequestContext): Promise<AiSearchKeywordAdminView> {
    let order = dto.order;
    if (order === undefined) {
      const result = await this.keywords.createQueryBuilder("k").select("MAX(k.order)", "max").getRawOne<{ max: number | null }>();
      order = (result?.max ?? -1) + 1;
    }
    const keyword = await this.keywords.save(
      this.keywords.create({
        text: dto.text,
        campaign: dto.campaign,
        order,
        isActive: true,
        createdByAdminId: ctx.adminUserId,
        lastResolvedAt: null,
        lastResolvedProductCount: null,
      })
    );
    // Harmless-but-not-strictly-necessary on create (a brand-new keyword has
    // no cached products yet) — included anyway for invalidation-policy
    // consistency (ARCHITECTURE.md §E2).
    await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_PRODUCT_KEYWORD_CREATE",
      resourceType: "ai_search_keyword",
      resourceId: keyword.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return toAdminView(keyword);
  }

  /**
   * Does NOT touch `discovered_product_cache` or the lastResolvedAt/
   * lastResolvedProductCount summary — the row keeps serving its
   * last-known-cached products (now technically stale relative to the new
   * text/campaign) until the next scheduled refresh tick naturally replaces
   * them (ARCHITECTURE.md §E1, UC-02). Changing `campaign` alone is exactly
   * as valid a use case as changing `text` — both are just "what this row
   * searches for next tick."
   */
  async update(id: string, dto: UpdateProductKeywordDto, ctx: ProductKeywordRequestContext): Promise<AiSearchKeywordAdminView> {
    const keyword = await this.getOrThrow(id);
    if (dto.text !== undefined) keyword.text = dto.text;
    if (dto.campaign !== undefined) keyword.campaign = dto.campaign;
    if (dto.order !== undefined) keyword.order = dto.order;
    const saved = await this.keywords.save(keyword);
    await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_PRODUCT_KEYWORD_UPDATE",
      resourceType: "ai_search_keyword",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return toAdminView(saved);
  }

  /**
   * UC-03: deactivating stops serving cached products immediately (the
   * public read's `WHERE is_active` filter already handles this — no cache
   * row is deleted, only the read cache is invalidated so the very next
   * public read recomputes without this keyword) and excludes it from the
   * next scheduled refresh batch.
   */
  async toggle(id: string, ctx: ProductKeywordRequestContext): Promise<AiSearchKeywordAdminView> {
    const keyword = await this.getOrThrow(id);
    keyword.isActive = !keyword.isActive;
    const saved = await this.keywords.save(keyword);
    await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_PRODUCT_KEYWORD_TOGGLE",
      resourceType: "ai_search_keyword",
      resourceId: id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return toAdminView(saved);
  }

  /** Hard delete — `discovered_product_cache` rows cascade-delete via the FK (UC-04). */
  async delete(id: string, ctx: ProductKeywordRequestContext): Promise<void> {
    const keyword = await this.getOrThrow(id);
    await this.keywords.delete(id);
    await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_PRODUCT_KEYWORD_DELETE",
      resourceType: "ai_search_keyword",
      resourceId: keyword.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
  }

  /**
   * Public read (ARCHITECTURE.md §E2). Pure Postgres(+Redis-cache) read —
   * NEVER calls Accesstrade (NFR-3). A keyword failing any of the qualifying
   * conditions (never resolved, resolved-to-zero, past the staleness
   * ceiling, or inactive) is simply absent from the array — never rendered
   * as an empty section (UC-06 step 4).
   */
  async listFeatured(): Promise<FeaturedKeywordProducts[]> {
    return this.cache.getOrSet(PUBLIC_FEATURED_CACHE_KEY, () => this.loadFeatured());
  }

  private async loadFeatured(): Promise<FeaturedKeywordProducts[]> {
    const { featuredKeywordsMax, staleHours } = this.config.get("productDiscovery", { infer: true });
    const keywords = await this.keywords
      .createQueryBuilder("k")
      .where("k.isActive = true")
      .andWhere("k.lastResolvedAt IS NOT NULL")
      .andWhere("k.lastResolvedProductCount > 0")
      .andWhere("k.lastResolvedAt > now() - (CAST(:staleHours AS text) || ' hours')::interval", { staleHours })
      .orderBy("k.order", "ASC")
      .addOrderBy("k.createdAt", "ASC")
      .take(featuredKeywordsMax)
      .getMany();

    if (keywords.length === 0) return [];

    const products = await this.cacheRows.find({
      where: { keywordId: In(keywords.map((k) => k.id)) },
      order: { position: "ASC" },
    });
    const byKeyword = new Map<string, PublicDiscoveredProduct[]>();
    for (const p of products) {
      const list = byKeyword.get(p.keywordId) ?? [];
      list.push({
        externalId: p.externalId,
        name: p.name,
        imageUrl: p.imageUrl,
        price: p.price,
        currency: p.currency,
        affiliateUrl: p.affiliateUrl,
      });
      byKeyword.set(p.keywordId, list);
    }

    return keywords
      .map((k) => ({ keywordId: k.id, keywordText: k.text, products: byKeyword.get(k.id) ?? [] }))
      .filter((group) => group.products.length > 0);
  }

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 1). Searches the
   * ALREADY-CACHED `discovered_product_cache` table — NEVER calls the live
   * Accesstrade API (that has no free-text search anyway; see
   * `AccesstradeProvider`'s own doc comment). Used both by
   * `AiService.handleToolCall`'s `search_products` tool (synchronous, inline,
   * same turn) and by `GET /ai/products/for-you` (Decision 3).
   *
   * Loads every active keyword's cached rows (bounded — capped by
   * `productsPerKeyword` x active-keyword-count, a few hundred rows at most,
   * same cost class `AccesstradeProvider` already accepts for its own local
   * scan) and matches in JS with the exact same diacritic-insensitive
   * substring matcher `AccesstradeProvider` uses — applied BOTH directions
   * (query-in-candidate and candidate-in-query) against both the product
   * name and the keyword text, so a short query like "iphone" matches a
   * longer product title and a longer query can still match a short keyword.
   *
   * Documented limitation (not fixed by this matcher): a genuinely different
   * word for the same category — e.g. "điện thoại" for a product whose name
   * and keyword text are literally "iPhone" — will NOT match, because no
   * synonym/semantic table exists. Substring matching only ever
   * connects a query to text it literally overlaps with.
   */
  async searchCachedProducts(query: string, limit: number): Promise<PublicDiscoveredProduct[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const activeKeywords = await this.keywords.find({ where: { isActive: true } });
    if (activeKeywords.length === 0) return [];
    const keywordTextById = new Map(activeKeywords.map((k) => [k.id, k.text]));

    const rows = await this.cacheRows.find({ where: { keywordId: In(activeKeywords.map((k) => k.id)) } });

    const matches = rows.filter((row) => {
      const keywordText = keywordTextById.get(row.keywordId) ?? "";
      return queryMatches(row.name, trimmed) || queryMatches(keywordText, trimmed);
    });

    return matches.slice(0, limit).map((p) => ({
      externalId: p.externalId,
      name: p.name,
      imageUrl: p.imageUrl,
      price: p.price,
      currency: p.currency,
      affiliateUrl: p.affiliateUrl,
    }));
  }

  /**
   * Feature: trending-keywords (ARCHITECTURE.md Decision 1). Logs one real
   * user product search — called ONLY from `AiService`'s `search_products`
   * tool branch (`handleSearchProductsTool`), NEVER from
   * `getProductsForYou`'s internal `searchCachedProducts` calls, which
   * replay the user's own past memory entries rather than a search the user
   * just typed; logging those would double-count and pollute the trending
   * signal (see `TrendingKeywordAggregationScheduler`'s own doc comment).
   *
   * Best-effort: a write failure here must never break the user's search
   * response — this is analytics, not the search result itself.
   */
  async recordSearchQuery(query: string, userId: string | null): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) return;
    try {
      await this.searchQueries.save(
        this.searchQueries.create({
          queryText: trimmed.slice(0, 200),
          queryNormalized: normalize(trimmed).slice(0, 200),
          userId,
        })
      );
    } catch (err) {
      this.logger.warn(`recordSearchQuery failed (search response unaffected): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Feature: trending-keywords (ARCHITECTURE.md Decision 3). Read-only list
   * for the Admin "Từ khóa hot chờ duyệt" screen — defaults to PENDING,
   * matching the architecture doc's own `?status=PENDING` example, but
   * accepts any status so the screen can also show decided history later
   * without a second endpoint.
   */
  async listTrendingCandidates(status?: TrendingKeywordCandidateStatus): Promise<TrendingKeywordCandidateAdminView[]> {
    const rows = await this.trendingCandidates.find({
      where: status ? { status } : {},
      order: { searchCount: "DESC", firstSeenAt: "ASC" },
    });
    return rows.map(toTrendingCandidateAdminView);
  }

  private async getTrendingCandidateOrThrow(id: string): Promise<TrendingKeywordCandidate> {
    const candidate = await this.trendingCandidates.findOne({ where: { id } });
    if (!candidate) throw new NotFoundException("Không tìm thấy từ khóa đang chờ duyệt");
    return candidate;
  }

  /**
   * Feature: trending-keywords (ARCHITECTURE.md Decision 3). Reuses `create()`
   * verbatim — the SAME underlying keyword-creation service call the manual
   * "add keyword" admin form already uses, never duplicated — so an approved
   * trending term becomes a completely ordinary `ai_search_keywords` row,
   * resolved by the exact same background refresh cycle as any other keyword.
   * Only a PENDING candidate may be approved (a decided one is final —
   * ARCHITECTURE.md Decision 3: "a rejected term is not reconsidered").
   */
  async approveTrendingCandidate(id: string, dto: ApproveTrendingCandidateDto, ctx: ProductKeywordRequestContext): Promise<TrendingKeywordCandidateAdminView> {
    const candidate = await this.getTrendingCandidateOrThrow(id);
    if (candidate.status !== TrendingKeywordCandidateStatus.PENDING) {
      throw new BadRequestException(`Candidate is ${candidate.status}, not PENDING — cannot approve`);
    }

    const keyword = await this.create({ text: candidate.text, campaign: dto.campaign }, ctx);

    candidate.status = TrendingKeywordCandidateStatus.APPROVED;
    candidate.decidedByAdminId = ctx.adminUserId;
    candidate.decidedAt = new Date();
    candidate.createdAiSearchKeywordId = keyword.id;
    const saved = await this.trendingCandidates.save(candidate);

    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_TRENDING_CANDIDATE_APPROVE",
      resourceType: "trending_keyword_candidate",
      resourceId: candidate.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { campaign: dto.campaign, createdAiSearchKeywordId: keyword.id },
    });
    return toTrendingCandidateAdminView(saved);
  }

  /**
   * Marks REJECTED, no keyword created. The unique `normalizedText`
   * constraint already prevents this term being re-inserted as a new
   * candidate later, even if it keeps trending (ARCHITECTURE.md Decision 3 —
   * "reconsider after N days" is an explicitly open item, not built now).
   */
  async rejectTrendingCandidate(id: string, ctx: ProductKeywordRequestContext): Promise<TrendingKeywordCandidateAdminView> {
    const candidate = await this.getTrendingCandidateOrThrow(id);
    if (candidate.status !== TrendingKeywordCandidateStatus.PENDING) {
      throw new BadRequestException(`Candidate is ${candidate.status}, not PENDING — cannot reject`);
    }

    candidate.status = TrendingKeywordCandidateStatus.REJECTED;
    candidate.decidedByAdminId = ctx.adminUserId;
    candidate.decidedAt = new Date();
    const saved = await this.trendingCandidates.save(candidate);

    await this.audit.record({
      actorUserId: ctx.adminUserId,
      actorType: "ADMIN",
      action: "ADMIN_TRENDING_CANDIDATE_REJECT",
      resourceType: "trending_keyword_candidate",
      resourceId: candidate.id,
      requestId: ctx.requestId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
    });
    return toTrendingCandidateAdminView(saved);
  }
}

/** Bidirectional substring match, reusing `matchesKeyword`'s own normalize()/includes() logic in both directions — see `searchCachedProducts`'s doc comment. */
function queryMatches(candidate: string, query: string): boolean {
  return matchesKeyword(candidate, query) || matchesKeyword(query, candidate);
}

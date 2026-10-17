import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { HotProduct } from "../database/entities/hot-product.entity";
import { AppConfig } from "../config/configuration";
import { CacheService } from "../common/cache.service";
import { isAffiliateLinkHealthy } from "../product-discovery/providers/accesstrade.provider";
import { HOT_CATEGORIES, HotCategory } from "./hot-categories";
import { HOT_PRODUCTS_CATEGORIES_CACHE_KEY, hotProductsCategoryCacheKey, MANUAL_RANK_BASE } from "./hot-products.constants";
import { HOT_PRODUCT_SOURCE, HotProductCandidate, HotProductSource } from "./hot-product-source.port";
import { HotLinkState } from "./hot-link-state";
import { wrapDeepLink } from "./hot-link.util";

export interface HotCategoryRefreshResult {
  slug: string;
  status: "ok" | "failed";
  fetched: number;
  /** Unflagged rows that fell out of this refresh's top list and were removed. */
  removed: number;
  error?: string;
}

export interface HotRefreshSummary {
  /** true = another run was already in progress; nothing was done. */
  skipped: boolean;
  startedAt: string;
  finishedAt: string;
  categories: HotCategoryRefreshResult[];
  affiliate: { wrapEnabled: boolean; healthy: boolean | null };
  /** tiki rows deleted by the >30-day cleanup. */
  cleanedUp: number;
}

/**
 * TypeORM's postgres driver returns `[rows, rowCount]` for DELETE ... RETURNING
 * through `query()`, but a bare rows array in other versions/paths — accept both.
 */
export function affectedCount(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  if (raw.length === 2 && Array.isArray(raw[0]) && typeof raw[1] === "number") return raw[1];
  return raw.length;
}

/** ARCHITECTURE.md "Refresh": tiki rows unseen this long (and with no override/pin) are deleted. */
const CLEANUP_AFTER_DAYS = 30;

/**
 * Feature: hot-products (ARCHITECTURE.md "Refresh"). Mirrors
 * `TrendingKeywordAggregationScheduler`'s INLINE pattern
 * (`OnModuleInit` + `setInterval`, one run at boot, public `runOnce()`
 * so the Admin "Làm mới ngay" endpoint, a script, or a test can trigger it
 * without waiting for the interval). Local-only reasoning identical to every
 * other `setInterval` collector in this codebase.
 *
 * Failure model (Owner's standing rule "lỗi nhà cung cấp thì bỏ ra"):
 *  - PER-CATEGORY isolated try/catch: one category failing never affects the
 *    others and never crashes the job. A failed category is left completely
 *    untouched (last-known-good), and stale hiding eventually removes it
 *    from the public read if the failure persists.
 *  - Upsert by (source, external_id, category_slug) updating ONLY fetched
 *    fields + `rank` + `last_seen_at`; `affiliate_url_override`, `is_hidden`
 *    and `is_pinned` are Admin-owned and are NEVER in the update set.
 *
 * DOCUMENTED DEVIATION from ARCHITECTURE.md: on a SUCCESSFUL category
 * refresh, unflagged tiki rows that dropped out of the new top list are
 * deleted immediately (instead of lingering until stale/30d). Otherwise a
 * product that fell out of the top-N would keep its old rank and sit
 * alongside the fresh top-N for up to `staleHours`, inflating the list past
 * `perCategoryLimit` and interleaving stale ranks. Rows with an override,
 * a pin or a hide flag are kept (Admin intent is never destroyed by a
 * refresh).
 */
@Injectable()
export class HotProductRefreshScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HotProductRefreshScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly intervalMs: number;

  constructor(
    @InjectRepository(HotProduct) private readonly products: Repository<HotProduct>,
    @Inject(HOT_PRODUCT_SOURCE) private readonly source: HotProductSource,
    private readonly cache: CacheService,
    private readonly linkState: HotLinkState,
    private readonly config: ConfigService<AppConfig, true>
  ) {
    this.intervalMs = config.get("hotProducts", { infer: true }).refreshIntervalSeconds * 1000;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.runOnce(), this.intervalMs);
    this.timer.unref();
    void this.runOnce();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Public so the Admin refresh endpoint, a script, or a test can call it directly. Never throws. */
  async runOnce(): Promise<HotRefreshSummary> {
    const startedAt = new Date();
    const { perCategoryLimit, deeplinkBase } = this.config.get("hotProducts", { infer: true });
    if (this.running) {
      return {
        skipped: true,
        startedAt: startedAt.toISOString(),
        finishedAt: startedAt.toISOString(),
        categories: [],
        affiliate: { wrapEnabled: !!deeplinkBase, healthy: deeplinkBase ? this.linkState.isAffiliateHealthy() : null },
        cleanedUp: 0,
      };
    }
    this.running = true;
    const results: HotCategoryRefreshResult[] = [];
    let sampleUrl: string | null = null;
    let cleanedUp = 0;
    let healthy: boolean | null = null;

    try {
      for (const category of HOT_CATEGORIES) {
        const result = await this.refreshCategory(category, perCategoryLimit);
        results.push(result.summary);
        if (!sampleUrl && result.sampleUrl) sampleUrl = result.sampleUrl;
      }

      // Health gate, ONCE per run (ARCHITECTURE.md "Effective link"): one
      // sample wrapped link, first-hop only. Unhealthy -> read path serves
      // direct URLs for wrapped links until the next run re-checks.
      if (deeplinkBase) {
        try {
          const sample = sampleUrl ?? (await this.anyTikiProductUrl()) ?? "https://tiki.vn/";
          healthy = await isAffiliateLinkHealthy(wrapDeepLink(deeplinkBase, sample));
        } catch (err) {
          healthy = false;
          this.logger.warn(`hot-products affiliate health gate errored (treated as unhealthy): ${err instanceof Error ? err.message : String(err)}`);
        }
        this.linkState.setAffiliateHealthy(healthy);
        if (!healthy) this.logger.warn("hot-products: wrapped affiliate link is unhealthy at its first hop — serving direct URLs until the next refresh");
      }

      try {
        const deleted: unknown = await this.products.query(
          `DELETE FROM hot_products
           WHERE source = 'tiki' AND last_seen_at < now() - ($1 || ' days')::interval
             AND affiliate_url_override IS NULL AND is_pinned = false
           RETURNING id`,
          [String(CLEANUP_AFTER_DAYS)]
        );
        cleanedUp = affectedCount(deleted);
      } catch (err) {
        this.logger.warn(`hot-products cleanup failed (non-fatal): ${err instanceof Error ? err.message : String(err)}`);
      }

      await this.cache.invalidateMany([HOT_PRODUCTS_CATEGORIES_CACHE_KEY, ...HOT_CATEGORIES.map((c) => hotProductsCategoryCacheKey(c.slug))]);
    } catch (err) {
      // Defensive: nothing above should throw, but a scheduler tick must never crash the app.
      this.logger.warn(`hot-products refresh tick failed unexpectedly: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.running = false;
    }

    const ok = results.filter((r) => r.status === "ok").length;
    this.logger.log(`hot-products refresh: ${ok}/${results.length} categories ok, affiliate healthy=${healthy}, cleaned up ${cleanedUp}`);
    return {
      skipped: false,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      categories: results,
      affiliate: { wrapEnabled: !!deeplinkBase, healthy },
      cleanedUp,
    };
  }

  /** Isolated per-category unit: ANY failure becomes a `failed` result; this method never throws. */
  private async refreshCategory(category: HotCategory, limit: number): Promise<{ summary: HotCategoryRefreshResult; sampleUrl: string | null }> {
    let candidates: HotProductCandidate[];
    try {
      candidates = await this.source.fetchHot(category, limit);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.warn(`hot-products: category ${category.slug} fetch failed — keeping last-known-good rows: ${error}`);
      return { summary: { slug: category.slug, status: "failed", fetched: 0, removed: 0, error }, sampleUrl: null };
    }

    try {
      const removed = await this.persist(category, candidates);
      return { summary: { slug: category.slug, status: "ok", fetched: candidates.length, removed }, sampleUrl: candidates[0]?.productUrl ?? null };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      this.logger.warn(`hot-products: category ${category.slug} persist failed — keeping last-known-good rows: ${error}`);
      return { summary: { slug: category.slug, status: "failed", fetched: candidates.length, removed: 0, error }, sampleUrl: null };
    }
  }

  private async persist(category: HotCategory, candidates: HotProductCandidate[]): Promise<number> {
    if (candidates.length === 0) throw new Error("source returned an empty candidate list");
    const now = new Date();
    const source = this.source.sourceName;
    const rows = candidates.map((c, index) => ({
      source,
      externalId: c.externalId,
      categorySlug: category.slug,
      name: c.name,
      brand: c.brand,
      imageUrl: c.imageUrl,
      price: String(c.price),
      listPrice: c.listPrice === null ? null : String(c.listPrice),
      discountPercent: c.discountPercent,
      rating: c.rating === null ? null : c.rating.toFixed(2),
      reviewCount: c.reviewCount,
      soldCount: c.soldCount,
      sellerName: c.sellerName,
      productUrl: c.productUrl,
      // 1-based; always below MANUAL_RANK_BASE because perCategoryLimit is small.
      rank: Math.min(index + 1, MANUAL_RANK_BASE - 1),
      lastSeenAt: now,
      updatedAt: now,
    }));

    return this.products.manager.transaction(async (em) => {
      // Update set deliberately EXCLUDES affiliate_url_override / is_hidden / is_pinned / created_at.
      await em
        .createQueryBuilder()
        .insert()
        .into(HotProduct)
        .values(rows)
        .orUpdate(
          ["name", "brand", "image_url", "price", "list_price", "discount_percent", "rating", "review_count", "sold_count", "seller_name", "product_url", "rank", "last_seen_at", "updated_at"],
          ["source", "external_id", "category_slug"]
        )
        .execute();

      const removed: unknown = await em.query(
        `DELETE FROM hot_products
         WHERE source = $1 AND category_slug = $2 AND NOT (external_id = ANY($3::text[]))
           AND is_pinned = false AND is_hidden = false AND affiliate_url_override IS NULL
         RETURNING id`,
        [source, category.slug, rows.map((r) => r.externalId)]
      );
      return affectedCount(removed);
    });
  }

  private async anyTikiProductUrl(): Promise<string | null> {
    const row = await this.products.findOne({ where: { source: "tiki" }, order: { lastSeenAt: "DESC" } });
    return row?.productUrl ?? null;
  }
}

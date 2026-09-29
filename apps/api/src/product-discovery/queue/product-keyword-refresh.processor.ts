import { Inject, Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { Job } from "bullmq";
import { AiSearchKeyword } from "../../database/entities/ai-search-keyword.entity";
import { DiscoveredProductCache } from "../../database/entities/discovered-product-cache.entity";
import { CacheService } from "../../common/cache.service";
import { ConfigService } from "@nestjs/config";
import { AppConfig } from "../../config/configuration";
import { DiscoveredProduct, PRODUCT_DISCOVERY_PORT, ProductDiscoveryPort } from "../product-discovery.port";
import { PUBLIC_FEATURED_CACHE_KEY } from "../product-discovery.service";
import { PRODUCT_KEYWORD_REFRESH_QUEUE, ProductKeywordRefreshJob } from "./product-keyword-refresh.constants";
import { normalize, isAffiliateLinkHealthy } from "../providers/accesstrade.provider";

/**
 * Owner finding, 2026-09-17: seeding real keywords surfaced the "iPhone"
 * keyword resolving to 4 cached rows that were all the SAME "S-Buyback"
 * trade-in/buyback listing (a service — "we'll buy your old phone" — not a
 * product for sale), differing only by a generic promotional banner image
 * filename (`..._1.png`/`..._2.png`/`..._3.png`/`..._4.png`), i.e. visually
 * identical cards. Two independent filters, applied in order before the
 * existing `productsPerKeyword` cap:
 *
 * 1. Drop rows whose name matches a small deny-list of trade-in/buyback
 *    terms — these are real Accesstrade listings but not "a product," so
 *    they never belong in a price-comparison result regardless of image.
 * 2. De-duplicate by `imageUrl` — even outside the buyback case, several
 *    distinct real listings sharing one image (a merchant's own catalog
 *    quirk) provide zero comparison value shown side by side; keep only the
 *    first (Accesstrade's own return order, already relevance-ish) of each
 *    image.
 *
 * Both are heuristics, not a guarantee of "every card is a genuine distinct
 * product" — documented limitation, not a claim of perfect curation.
 */
const NON_PRODUCT_LISTING_TERMS = ["buyback", "thu cũ", "thu mua", "thu hồi", "đổi cũ lấy mới", "trả góp 0%"];

export function filterToDistinctProducts(products: DiscoveredProduct[]): DiscoveredProduct[] {
  const seenImages = new Set<string>();
  const result: DiscoveredProduct[] = [];
  for (const p of products) {
    const nameNormalized = normalize(p.name);
    if (NON_PRODUCT_LISTING_TERMS.some((term) => nameNormalized.includes(normalize(term)))) continue;
    if (seenImages.has(p.imageUrl)) continue;
    seenImages.add(p.imageUrl);
    result.push(p);
  }
  return result;
}

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §D2). Per-keyword isolation,
 * last-known-good preserved.
 *
 * Deliberate choice, flagged explicitly (matches the SA doc): unlike
 * `PriceCheckProcessor` (which lets an unexpected error propagate to BullMQ
 * as a genuine job failure/retry), this processor CATCHES INTERNALLY and
 * always completes the BullMQ job normally, even on an Accesstrade failure —
 * because a vendor hiccup here is an expected, documented outcome (UC-10),
 * not an application error, and should not appear as a "failed job" in
 * queue-health dashboards/metrics the way a real bug would.
 *
 * This single control-flow shape produces all three documented outcomes
 * without any sentinel value:
 *   - not configured -> early return, nothing written (UC-08)
 *   - configured, genuine zero matches -> transaction still runs with
 *     capped = [], writing lastResolvedProductCount: 0 (UC-09,
 *     distinguishable from "never resolved" because lastResolvedAt is now
 *     non-null)
 *   - configured, vendor throws -> caught, early return, prior
 *     cache/summary rows untouched (UC-10)
 *
 * Failure isolation (UC-10/AC1): each keyword is its own BullMQ job — one
 * job's internal catch (or even an uncaught exception, which BullMQ would
 * just mark that one job failed) never affects any other keyword's job. No
 * shared transaction, no shared in-memory state across keywords.
 *
 * Staleness ceiling (UC-10) is NOT enforced here — it is enforced at READ
 * time by the public endpoint (ProductDiscoveryService.listFeatured, §E2),
 * per `productDiscovery.staleHours`. This keeps this processor simple (it
 * only ever writes "what Accesstrade just said") and puts the single staleness
 * policy in one place.
 */
@Processor(PRODUCT_KEYWORD_REFRESH_QUEUE)
export class ProductKeywordRefreshProcessor extends WorkerHost {
  private readonly logger = new Logger(ProductKeywordRefreshProcessor.name);
  private readonly productsPerKeyword: number;

  constructor(
    @InjectRepository(AiSearchKeyword) private readonly keywords: Repository<AiSearchKeyword>,
    private readonly dataSource: DataSource,
    @Inject(PRODUCT_DISCOVERY_PORT) private readonly provider: ProductDiscoveryPort,
    private readonly cache: CacheService,
    config: ConfigService<AppConfig, true>
  ) {
    super();
    this.productsPerKeyword = config.get("productDiscovery", { infer: true }).productsPerKeyword;
  }

  async process(job: Job<ProductKeywordRefreshJob>): Promise<void> {
    const { keywordId } = job.data;
    const keyword = await this.keywords.findOne({ where: { id: keywordId } });
    if (!keyword || !keyword.isActive) return; // deactivated/deleted after enqueue — UC-03/AC2

    if (!this.provider.isConfigured()) {
      this.logger.debug(`Accesstrade not configured — skipping refresh for keyword ${keywordId}`);
      return; // UC-08: no-op, no DB write, keyword stays "chưa cập nhật"
    }

    let products: DiscoveredProduct[];
    try {
      products = await this.provider.searchProducts(keyword.text, keyword.campaign);
    } catch (err) {
      // UC-10: transient vendor failure — leave existing cache/summary untouched.
      this.logger.warn(`Accesstrade search failed for keyword ${keywordId} (campaign=${keyword.campaign}): ${err instanceof Error ? err.message : String(err)}`);
      return;
    }

    let capped = filterToDistinctProducts(products).slice(0, this.productsPerKeyword);

    // Owner finding + explicit instruction, 2026-09-29: a whole campaign's
    // affiliate links can go dead at Accesstrade's own redirect layer while
    // the datafeed API itself keeps returning normal-looking data (confirmed
    // live for "cellphones_cps" — every product's aff_link 500'd). Checking
    // every candidate would be wasteful; every product in a campaign shares
    // the same underlying redirect mechanism (confirmed live: identical
    // deep_link ID across unrelated products in the same campaign), so one
    // check on the first candidate is representative of the whole batch.
    // An unhealthy result clears the cache (capped = []) rather than
    // preserving last-known-good — those cached links are the exact broken
    // ones the Owner reported, not something worth keeping around. This
    // re-runs every refresh cycle, so a campaign Accesstrade fixes later is
    // picked back up automatically — nothing here is a permanent blacklist.
    if (capped.length > 0 && !(await isAffiliateLinkHealthy(capped[0].affiliateUrl))) {
      this.logger.warn(
        `Affiliate link health check failed for keyword ${keywordId} (campaign=${keyword.campaign}) — clearing cache rather than serving dead links`
      );
      capped = [];
    }

    await this.dataSource.transaction(async (trx) => {
      await trx.delete(DiscoveredProductCache, { keywordId });
      if (capped.length > 0) {
        await trx.insert(
          DiscoveredProductCache,
          capped.map((p, i) => ({
            keywordId,
            position: i,
            externalId: p.externalId,
            name: p.name,
            imageUrl: p.imageUrl,
            price: p.price,
            currency: p.currency,
            affiliateUrl: p.affiliateUrl,
          }))
        );
      }
      await trx.update(AiSearchKeyword, { id: keywordId }, { lastResolvedAt: new Date(), lastResolvedProductCount: capped.length });
    });
    await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
  }
}

import { Injectable, Logger } from "@nestjs/common";
import { HotCategory } from "../hot-categories";
import { HotProductCandidate, HotProductSource } from "../hot-product-source.port";
import { decodeHtmlEntities } from "../product-page-parser";

/**
 * Feature: hot-products (ARCHITECTURE.md "Port + Tiki source"). Reads
 * Tiki's PUBLIC listing JSON (the website's own endpoint — no key needed
 * from a server with a normal browser UA).
 *
 * KNOWN RISK (documented, not hidden): this is Tiki's unofficial,
 * website-internal endpoint and may change without notice. Mitigations:
 * the `HotProductSource` port abstraction, per-category failure isolation in
 * the refresh job, last-known-good rows on failure, stale hiding, and a low
 * request volume (≈16 calls per refresh, default every 6h).
 *
 * VERIFIED LIVE GOTCHAS (2026-10-17) this file is built around:
 *  - `sort=top_seller` ("Bán chạy") is NOT real sales order — its top results
 *    were new listings with `quantity_sold` null. `sort=default` ("Phổ biến")
 *    returns genuinely hot items, so we fetch `sort=default` and rank
 *    OURSELVES by `quantity_sold` desc (null -> 0), tie-break
 *    `rating_average x review_count`.
 *  - `list_price` is 0 on every item seen; the real pre-discount price is
 *    `original_price` (consistent with `discount_rate`). 0 is treated as
 *    "unknown" -> null, never as a price.
 *  - `quantity_sold` is often null/absent -> `soldCount: null` (shown as
 *    "not shown", never 0).
 *  - `seller` is null on every item seen (only `seller_id` is present, with no
 *    name) -> `sellerName: null`. We do not invent a seller name.
 */

const TIKI_LISTING_URL = "https://tiki.vn/api/personalish/v1/blocks/listings";
const TIKI_SITE_URL = "https://tiki.vn/";
const PAGE_SIZE = 40;
const PAGES_PER_CATEGORY = 2;
const REQUEST_TIMEOUT_MS = 10_000;
/** Same browser UA the repo's other server-side fetches use (`isAffiliateLinkHealthy`). */
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

/** Subset of Tiki's listing item we read. Everything optional on purpose — the payload is unofficial. */
export interface TikiListingItem {
  id?: number | string;
  name?: string;
  brand_name?: string | null;
  price?: number;
  list_price?: number;
  original_price?: number;
  discount_rate?: number;
  rating_average?: number;
  review_count?: number;
  quantity_sold?: { value?: number | null } | null;
  thumbnail_url?: string;
  url_path?: string;
  seller?: { name?: string | null } | null;
  inventory_status?: string | null;
  availability?: number | null;
}

function positiveNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function isPurchasable(item: TikiListingItem): boolean {
  if (item.availability === 0) return false;
  const status = (item.inventory_status ?? "").toLowerCase();
  return status !== "out_of_stock" && status !== "unavailable";
}

/** Exported for unit tests. Returns null for an item that cannot be shown truthfully (no id/name/image/price/url, or not purchasable). */
export function mapTikiItem(item: TikiListingItem): HotProductCandidate | null {
  if (item.id === undefined || item.id === null || !item.name || !item.thumbnail_url || !item.url_path) return null;
  if (!isPurchasable(item)) return null;
  const price = positiveNumber(item.price);
  if (price === null) return null;
  if (!/^https?:\/\//i.test(item.thumbnail_url)) return null;

  const listPriceRaw = positiveNumber(item.list_price) ?? positiveNumber(item.original_price);
  const listPrice = listPriceRaw !== null && listPriceRaw > price ? listPriceRaw : null;

  const discountRaw = positiveNumber(item.discount_rate);
  const discountPercent = discountRaw !== null ? Math.min(100, Math.round(discountRaw)) : null;

  const rating = positiveNumber(item.rating_average);
  const reviewCount = typeof item.review_count === "number" && item.review_count > 0 ? Math.floor(item.review_count) : 0;

  const soldRaw = item.quantity_sold?.value;
  const soldCount = typeof soldRaw === "number" && Number.isFinite(soldRaw) && soldRaw >= 0 ? Math.floor(soldRaw) : null;

  const path = item.url_path.replace(/^\/+/, "");

  return {
    externalId: String(item.id),
    // Tiki returns names with literal HTML entities ("Lock&amp;Lock") — decode so the UI never shows "&amp;".
    name: decodeHtmlEntities(item.name).trim().slice(0, 300),
    brand: item.brand_name ? decodeHtmlEntities(item.brand_name).trim().slice(0, 120) || null : null,
    imageUrl: item.thumbnail_url,
    price,
    listPrice,
    discountPercent,
    rating: rating !== null ? Math.min(5, Math.round(rating * 100) / 100) : null,
    reviewCount,
    soldCount,
    sellerName: item.seller?.name ? item.seller.name.trim().slice(0, 160) || null : null,
    productUrl: `${TIKI_SITE_URL}${path}`,
  };
}

/** Exported for unit tests. Rank = sold desc (null -> 0), tie-break rating x reviews desc, then price asc for determinism. */
export function rankCandidates(candidates: HotProductCandidate[]): HotProductCandidate[] {
  const score = (c: HotProductCandidate) => (c.rating ?? 0) * c.reviewCount;
  return [...candidates].sort((a, b) => {
    const sold = (b.soldCount ?? 0) - (a.soldCount ?? 0);
    if (sold !== 0) return sold;
    const tie = score(b) - score(a);
    if (tie !== 0) return tie;
    return a.price - b.price;
  });
}

function imageKey(url: string): string {
  return url.split("?")[0];
}

@Injectable()
export class TikiHotProductSource implements HotProductSource {
  readonly sourceName = "tiki" as const;
  private readonly logger = new Logger(TikiHotProductSource.name);

  async fetchHot(category: HotCategory, limit: number): Promise<HotProductCandidate[]> {
    const raw: TikiListingItem[] = [];
    for (let page = 1; page <= PAGES_PER_CATEGORY; page++) {
      raw.push(...(await this.fetchPage(category, page)));
    }

    const mapped = raw
      .map(mapTikiItem)
      .filter((c): c is HotProductCandidate => c !== null)
      .filter((c) => !category.excludeNamePattern?.test(c.name));
    if (mapped.length === 0) {
      // An empty/unusable result is indistinguishable from "endpoint changed" — fail so the caller keeps last-known-good.
      throw new Error(`Tiki returned no usable products for category ${category.slug} (${raw.length} raw items)`);
    }

    // Rank FIRST, then dedupe, so when variants of one product share an image the best-selling one is the survivor.
    const seenImages = new Set<string>();
    const seenIds = new Set<string>();
    const unique: HotProductCandidate[] = [];
    for (const c of rankCandidates(mapped)) {
      const key = imageKey(c.imageUrl);
      if (seenImages.has(key) || seenIds.has(c.externalId)) continue;
      seenImages.add(key);
      seenIds.add(c.externalId);
      unique.push(c);
    }
    return unique.slice(0, limit);
  }

  private async fetchPage(category: HotCategory, page: number): Promise<TikiListingItem[]> {
    const url = `${TIKI_LISTING_URL}?limit=${PAGE_SIZE}&category=${category.tikiCategoryId}&sort=default&page=${page}`;
    const res = await fetch(url, {
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Tiki listing HTTP ${res.status} (category=${category.slug}, page=${page})`);
    let body: { data?: unknown };
    try {
      body = (await res.json()) as { data?: unknown };
    } catch (err) {
      throw new Error(`Tiki listing returned invalid JSON (category=${category.slug}, page=${page}): ${err instanceof Error ? err.message : String(err)}`);
    }
    if (!Array.isArray(body.data)) {
      throw new Error(`Tiki listing has no data[] (category=${category.slug}, page=${page})`);
    }
    this.logger.debug(`tiki ${category.slug} page ${page}: ${body.data.length} items`);
    return body.data as TikiListingItem[];
  }
}

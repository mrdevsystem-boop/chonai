/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §C; USE_CASES.md §1.1/§1.2).
 * A brand-new, standalone port — NOT an extension of
 * `../shopping-catalog/price-ingestion.port.ts`. That port answers "for a
 * product that already exists locally, what does each known merchant charge
 * for it?" (keyed by an internal productId). This port answers the opposite
 * question: "given a short free-text keyword scoped to a merchant campaign,
 * with no existing local product row, discover real products (name, image,
 * price, a trackable link) that match it." `PriceIngestionPort`/
 * `ShoppingCatalogService`/`DealRadarService` are entirely untouched by this
 * feature.
 */
export const PRODUCT_DISCOVERY_PORT = "PRODUCT_DISCOVERY_PORT";

/** Vendor-agnostic — any future non-Accesstrade provider (a direct Lazada/Tiki integration, a second affiliate network, ...) satisfies this same shape. */
export interface DiscoveredProduct {
  /** Composite "<vendor product id>::<campaign>" — never CHỌNAI-generated. */
  externalId: string;
  name: string;
  imageUrl: string;
  /** Numeric string, same convention as MerchantPriceQuote.price. */
  price: string;
  currency: string;
  /** Vendor's own trackable deep-link, byte-for-byte as returned — never rewritten/proxied. */
  affiliateUrl: string;
}

export interface ProductDiscoveryPort {
  /**
   * Resolves `keyword` into real products, searched within `campaign` only
   * — Accesstrade has no cross-campaign or server-side free-text search
   * (confirmed live — ARCHITECTURE.md §C1/§C2), so a keyword is meaningless
   * without a target campaign to scan. Returns [] for a genuine zero-match
   * search result. THROWS on a real vendor/network/timeout/API error —
   * callers (the refresh processor) rely on this distinction to tell
   * "legitimately no matches" (UC-09) apart from "vendor is down, keep
   * last-known-good" (UC-10). Never fabricates data under any circumstance.
   */
  searchProducts(keyword: string, campaign: string): Promise<DiscoveredProduct[]>;

  /**
   * True only when this provider has real, usable credentials. The refresh
   * scheduler/processor checks this BEFORE calling searchProducts() at all
   * — when false, no HTTP call is attempted and no cache write happens
   * (UC-08). Checked by the *caller*, not inferred from searchProducts()'s
   * return value, so an empty array from "not configured" is never confused
   * with an empty array from "genuinely zero Accesstrade matches within that
   * campaign".
   */
  isConfigured(): boolean;
}

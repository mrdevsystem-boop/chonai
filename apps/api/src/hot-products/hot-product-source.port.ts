import { HotCategory } from "./hot-categories";

/**
 * Feature: hot-products (ARCHITECTURE.md "Port + Tiki source"). A fetched
 * product before persistence. Every nullable figure is null when the source
 * did not provide it — never invented.
 */
export interface HotProductCandidate {
  externalId: string;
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
  /** Canonical, non-affiliate product URL. */
  productUrl: string;
}

/**
 * Pluggable "where hot products come from" — same pattern as
 * `ProductDiscoveryPort`, so a future paid/other source slots in without
 * redesign. Implementations must THROW on any network/HTTP/parse failure
 * (the caller keeps last-known-good for that category); they must never
 * return a partial/empty list to signal failure.
 */
export interface HotProductSource {
  /** `HotProduct.source` value for rows this source produces (also drives affiliate-wrap eligibility). */
  readonly sourceName: "tiki";
  fetchHot(category: HotCategory, limit: number): Promise<HotProductCandidate[]>;
}

export const HOT_PRODUCT_SOURCE = Symbol("HOT_PRODUCT_SOURCE");

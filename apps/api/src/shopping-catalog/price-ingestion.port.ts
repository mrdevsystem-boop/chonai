/**
 * External integration boundary (IMPLEMENTATION_PLAN.md §8/§22, Owner
 * Decision 1/3): merchant/price-data ingestion has no named source
 * anywhere in the canonical documents. This interface is the ONLY seam
 * through which product/merchant price data may enter the system — no
 * scraper, paid data provider, or other external call is ever made
 * directly from ShoppingCatalogService or DealRadarService. The stub
 * implementation (SeededPriceIngestionPort) returns only what already
 * exists in Postgres (seeded rows) — never fabricated, never fetched from
 * the outside world. A real implementation can be dropped in later behind
 * this same interface without redesigning either domain.
 */
export const PRICE_INGESTION_PORT = "PRICE_INGESTION_PORT";

export interface MerchantPriceQuote {
  merchantId: string;
  price: string;
  productUrl: string | null;
  observedAt: Date;
}

export interface PriceIngestionPort {
  /**
   * Returns the latest known price for `productId` at every merchant that
   * currently carries it. A real implementation would call out to a
   * price-data provider; the stub reads only already-seeded rows.
   */
  fetchLatestPrices(productId: string): Promise<MerchantPriceQuote[]>;
}

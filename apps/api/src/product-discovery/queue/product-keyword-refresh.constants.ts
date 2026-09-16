/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §D). New BullMQ queue name,
 * mirroring `PriceCheckScheduler`/`PRICE_CHECK_QUEUE`'s exact existing
 * pattern — interval-based producer, deterministic per-item jobId so
 * overlapping ticks de-duplicate, a public `runOnce()` any future cloud
 * scheduler can call directly.
 */
export const PRODUCT_KEYWORD_REFRESH_QUEUE = "product-keyword-refresh";

export interface ProductKeywordRefreshJob {
  keywordId: string;
}

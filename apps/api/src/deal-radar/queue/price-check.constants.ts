/**
 * New queue name for Slice 06, explicitly authorized by the Owner
 * (Slice 06 approved scope: "BullMQ price-check job/processor"). Not one
 * of IMPLEMENTATION_PLAN.md §14's originally-listed six queue names
 * (notifications, reminders, ai, email, analytics, cleanup) — that list
 * predates this slice's explicit approval and is extended here the same
 * way `reminders` and `ai` themselves were additions in earlier slices.
 */
export const PRICE_CHECK_QUEUE = "price-check";

export interface PriceCheckJob {
  /** Re-checks every active watchlist item / alert for this product against its current price. */
  productId: string;
}

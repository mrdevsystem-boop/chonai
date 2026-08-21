import { PriceCheckProcessor } from "./price-check.processor";
import { DealWatchlistStatus } from "../../database/entities/deal-watchlist-item.entity";
import { PriceAlertStatus, PriceAlertType } from "../../database/entities/price-alert.entity";
import { NotificationType } from "../../database/entities/notification.entity";

describe("PriceCheckProcessor", () => {
  let processor: PriceCheckProcessor;
  let watchlist: any;
  let alerts: any;
  let priceHistory: any;
  let notifications: any;
  let metrics: any;
  let cache: any;

  const productId = "product-1";

  beforeEach(() => {
    watchlist = { find: jest.fn(async () => []), save: jest.fn(async (x) => x) };
    alerts = { find: jest.fn(async () => []), save: jest.fn(async (x) => x) };
    priceHistory = { find: jest.fn(async () => []) };
    notifications = { enqueue: jest.fn() };
    metrics = { increment: jest.fn() };
    cache = { invalidate: jest.fn() };
    processor = new PriceCheckProcessor(watchlist, alerts, priceHistory, notifications, metrics, cache);
  });

  it("does nothing when there is no price history for the product", async () => {
    await processor.process({ data: { productId } } as any);
    expect(notifications.enqueue).not.toHaveBeenCalled();
  });

  it("marks a watching item TARGET_REACHED and notifies when the current price is at or below target", async () => {
    priceHistory.find.mockResolvedValueOnce([
      { price: "12000000", observedAt: new Date("2026-01-01") },
      { price: "9500000", observedAt: new Date("2026-01-10") },
    ]);
    watchlist.find.mockResolvedValueOnce([{ id: "w-1", userId: "u-1", productId, status: DealWatchlistStatus.WATCHING, targetPrice: "10000000", targetTolerance: null }]);

    await processor.process({ data: { productId } } as any);

    expect(watchlist.save).toHaveBeenCalledWith(expect.objectContaining({ status: DealWatchlistStatus.TARGET_REACHED }));
    expect(notifications.enqueue).toHaveBeenCalledWith(expect.objectContaining({ userId: "u-1", type: NotificationType.PRICE_ALERT_TRIGGERED }));
    // Real bug found in live E2E verification: a direct DB write here
    // bypasses DealRadarService, so its read-cache must be invalidated
    // here too, or GET /deal-radar/watchlist would keep serving a stale
    // "watching" row for the rest of the cache TTL.
    expect(cache.invalidate).toHaveBeenCalledWith("deal-radar:watchlist:u-1");
  });

  it("does not trigger a watching item still above its target price", async () => {
    priceHistory.find.mockResolvedValueOnce([{ price: "11000000", observedAt: new Date() }]);
    watchlist.find.mockResolvedValueOnce([{ id: "w-1", userId: "u-1", productId, status: DealWatchlistStatus.WATCHING, targetPrice: "10000000", targetTolerance: null }]);

    await processor.process({ data: { productId } } as any);

    expect(watchlist.save).not.toHaveBeenCalled();
    expect(notifications.enqueue).not.toHaveBeenCalled();
  });

  it("triggers a target_reached alert and marks it TRIGGERED", async () => {
    priceHistory.find.mockResolvedValueOnce([{ price: "9000000", observedAt: new Date() }]);
    alerts.find.mockResolvedValueOnce([{ id: "a-1", userId: "u-2", productId, status: PriceAlertStatus.ACTIVE, alertType: PriceAlertType.TARGET_REACHED, targetPrice: "10000000" }]);

    await processor.process({ data: { productId } } as any);

    expect(alerts.save).toHaveBeenCalledWith(expect.objectContaining({ status: PriceAlertStatus.TRIGGERED }));
    expect(notifications.enqueue).toHaveBeenCalledWith(expect.objectContaining({ userId: "u-2", type: NotificationType.PRICE_ALERT_TRIGGERED }));
  });

  it("triggers a price_drop_amount alert when the drop from the historical high meets the target amount", async () => {
    priceHistory.find.mockResolvedValueOnce([
      { price: "15000000", observedAt: new Date("2026-01-01") },
      { price: "12000000", observedAt: new Date("2026-01-10") },
    ]);
    alerts.find.mockResolvedValueOnce([{ id: "a-1", userId: "u-2", productId, status: PriceAlertStatus.ACTIVE, alertType: PriceAlertType.PRICE_DROP_AMOUNT, targetPrice: "3000000" }]);

    await processor.process({ data: { productId } } as any);

    expect(alerts.save).toHaveBeenCalledWith(expect.objectContaining({ status: PriceAlertStatus.TRIGGERED }));
  });

  it("triggers a price_increase alert when the current price rose versus the immediately-preceding observation", async () => {
    priceHistory.find.mockResolvedValueOnce([
      { price: "10000000", observedAt: new Date("2026-01-01") },
      { price: "10500000", observedAt: new Date("2026-01-10") },
    ]);
    alerts.find.mockResolvedValueOnce([{ id: "a-1", userId: "u-2", productId, status: PriceAlertStatus.ACTIVE, alertType: PriceAlertType.PRICE_INCREASE, targetPrice: null }]);

    await processor.process({ data: { productId } } as any);

    expect(alerts.save).toHaveBeenCalledWith(expect.objectContaining({ status: PriceAlertStatus.TRIGGERED }));
  });

  it("increments the completed metrics counter", () => {
    processor.onCompleted();
    expect(metrics.increment).toHaveBeenCalledWith("price-check", "completed");
  });
});

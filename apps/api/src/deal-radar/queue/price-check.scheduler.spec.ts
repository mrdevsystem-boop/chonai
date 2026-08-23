import { PriceCheckScheduler } from "./price-check.scheduler";
import { DealWatchlistStatus } from "../../database/entities/deal-watchlist-item.entity";
import { PriceAlertStatus } from "../../database/entities/price-alert.entity";

describe("PriceCheckScheduler (Local Product Completion Phase — the missing price-check producer)", () => {
  let queue: any;
  let watchlist: any;
  let alerts: any;
  let config: any;
  let scheduler: PriceCheckScheduler;

  function qb(rows: { productId: string }[]) {
    return { select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getRawMany: jest.fn(async () => rows) };
  }

  beforeEach(() => {
    queue = { add: jest.fn() };
    watchlist = { createQueryBuilder: jest.fn(() => qb([])) };
    alerts = { createQueryBuilder: jest.fn(() => qb([])) };
    config = { get: jest.fn(() => ({ priceCheckIntervalSeconds: 60 })) };
    scheduler = new PriceCheckScheduler(queue, watchlist, alerts, config);
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
  });

  it("enqueues a price-check job for every distinct product with an active (WATCHING) watchlist item", async () => {
    watchlist.createQueryBuilder.mockReturnValueOnce(qb([{ productId: "p-1" }, { productId: "p-2" }]));
    await scheduler.runOnce();
    expect(queue.add).toHaveBeenCalledWith("check", { productId: "p-1" }, expect.objectContaining({ jobId: "price-check-p-1" }));
    expect(queue.add).toHaveBeenCalledWith("check", { productId: "p-2" }, expect.objectContaining({ jobId: "price-check-p-2" }));
    expect(queue.add).toHaveBeenCalledTimes(2);
  });

  it("enqueues a price-check job for every distinct product with an active price alert", async () => {
    alerts.createQueryBuilder.mockReturnValueOnce(qb([{ productId: "p-3" }]));
    await scheduler.runOnce();
    expect(queue.add).toHaveBeenCalledWith("check", { productId: "p-3" }, expect.objectContaining({ jobId: "price-check-p-3" }));
  });

  it("de-duplicates a product that appears in both watchlist and alerts — enqueues it only once", async () => {
    watchlist.createQueryBuilder.mockReturnValueOnce(qb([{ productId: "p-1" }]));
    alerts.createQueryBuilder.mockReturnValueOnce(qb([{ productId: "p-1" }]));
    await scheduler.runOnce();
    expect(queue.add).toHaveBeenCalledTimes(1);
  });

  it("filters by WATCHING/ACTIVE status only, not every row", async () => {
    await scheduler.runOnce();
    const watchlistQb = watchlist.createQueryBuilder.mock.results[0].value;
    expect(watchlistQb.where).toHaveBeenCalledWith(expect.stringContaining("status"), { status: DealWatchlistStatus.WATCHING });
    const alertsQb = alerts.createQueryBuilder.mock.results[0].value;
    expect(alertsQb.where).toHaveBeenCalledWith(expect.stringContaining("status"), { status: PriceAlertStatus.ACTIVE });
  });

  it("enqueues nothing when there are no active watchlist items or alerts", async () => {
    await scheduler.runOnce();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("never throws when the DB query fails — best-effort, must not crash the app or stop future ticks", async () => {
    watchlist.createQueryBuilder.mockImplementationOnce(() => {
      throw new Error("DB_UNAVAILABLE");
    });
    await expect(scheduler.runOnce()).resolves.toBeUndefined();
  });

  it("runs once immediately on module init, without waiting for the first interval tick", () => {
    const spy = jest.spyOn(scheduler, "runOnce").mockResolvedValue();
    scheduler.onModuleInit();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

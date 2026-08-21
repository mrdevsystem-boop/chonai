import { BadRequestException, ConflictException, NotFoundException, NotImplementedException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import { DealRadarService } from "./deal-radar.service";
import { DealWatchlistStatus } from "../database/entities/deal-watchlist-item.entity";
import { PriceAlertChannel, PriceAlertFrequency, PriceAlertType } from "../database/entities/price-alert.entity";
import { SubscriptionPlan } from "../database/entities/user-subscription.entity";
import { RequestContext } from "../common/request-context";

describe("DealRadarService", () => {
  let service: DealRadarService;
  let products: any;
  let watchlist: any;
  let priceHistory: any;
  let alerts: any;
  let subscriptions: any;
  let audit: any;
  let cache: any;

  const userId = "user-1";
  const productId = "product-1";
  const ctx: RequestContext = { userId, requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    products = { exist: jest.fn(async () => true) };
    watchlist = {
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => ({ id: "w-1", userId, productId, status: DealWatchlistStatus.WATCHING })),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "w-1", ...x })),
      count: jest.fn(async () => 0),
    };
    priceHistory = { find: jest.fn(async () => []) };
    alerts = {
      findOne: jest.fn(async () => ({ id: "a-1", userId, productId, status: "active" })),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: "a-1", ...x })),
      delete: jest.fn(),
    };
    subscriptions = { findOne: jest.fn(async () => undefined), create: jest.fn((x) => x), save: jest.fn(async (x) => x) };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn() };
    service = new DealRadarService(products, watchlist, priceHistory, alerts, subscriptions, audit, cache);
  });

  describe("watchlist", () => {
    it("addToWatchlist 404s if the product doesn't exist", async () => {
      products.exist.mockResolvedValueOnce(false);
      await expect(service.addToWatchlist(userId, { productId }, ctx)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("addToWatchlist writes an audit row and invalidates the user's watchlist cache", async () => {
      await service.addToWatchlist(userId, { productId, targetPrice: 1000 }, ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "DEAL_WATCHLIST_ADD" }));
      expect(cache.invalidate).toHaveBeenCalledWith(`deal-radar:watchlist:${userId}`);
    });

    it("addToWatchlist translates a Postgres unique-violation into 409 (already on watchlist)", async () => {
      const err = new QueryFailedError("INSERT", [], { code: "23505", toString: () => "duplicate key value violates unique constraint" } as any);
      watchlist.save.mockRejectedValueOnce(err);
      await expect(service.addToWatchlist(userId, { productId }, ctx)).rejects.toBeInstanceOf(ConflictException);
    });

    it("updateWatchlistItem 404s for another user's item", async () => {
      watchlist.findOne.mockResolvedValueOnce({ id: "w-1", userId: "someone-else", productId });
      await expect(service.updateWatchlistItem(userId, "w-1", { status: DealWatchlistStatus.STOPPED }, ctx)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("listWatchlist filters by status when provided", async () => {
      watchlist.find.mockResolvedValueOnce([
        { id: "w-1", status: DealWatchlistStatus.WATCHING },
        { id: "w-2", status: DealWatchlistStatus.STOPPED },
      ]);
      const result = await service.listWatchlist(userId, DealWatchlistStatus.STOPPED);
      expect(result.items).toEqual([{ id: "w-2", status: DealWatchlistStatus.STOPPED }]);
    });
  });

  describe("price history", () => {
    it("404s if the product doesn't exist", async () => {
      products.exist.mockResolvedValueOnce(false);
      await expect(service.getPriceHistory(productId, "30d")).rejects.toBeInstanceOf(NotFoundException);
    });

    it("rejects an invalid range", async () => {
      await expect(service.getPriceHistory(productId, "3d")).rejects.toBeInstanceOf(BadRequestException);
    });

    it("computes min/max/avg/current from in-range points", async () => {
      const now = new Date();
      const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
      priceHistory.find.mockResolvedValueOnce([
        { price: "100", observedAt: tenDaysAgo },
        { price: "80", observedAt: now },
      ]);
      const result = await service.getPriceHistory(productId, "30d");
      expect(result.stats).toEqual({ min: 80, max: 100, avg: 90, current: 80 });
    });
  });

  describe("price alerts", () => {
    const createDto = { productId, alertType: PriceAlertType.TARGET_REACHED, channels: [PriceAlertChannel.APP], frequency: PriceAlertFrequency.IMMEDIATE };

    it("createPriceAlert 404s if the product doesn't exist", async () => {
      products.exist.mockResolvedValueOnce(false);
      await expect(service.createPriceAlert(userId, createDto, ctx)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("createPriceAlert writes an audit row", async () => {
      await service.createPriceAlert(userId, createDto, ctx);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "PRICE_ALERT_CREATE" }));
    });

    it("updatePriceAlert 404s for another user's alert", async () => {
      alerts.findOne.mockResolvedValueOnce({ id: "a-1", userId: "someone-else" });
      await expect(service.updatePriceAlert(userId, "a-1", {}, ctx)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("deletePriceAlert hard-deletes and writes an audit row", async () => {
      await service.deletePriceAlert(userId, "a-1", ctx);
      expect(alerts.delete).toHaveBeenCalledWith("a-1");
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "PRICE_ALERT_DELETE" }));
    });
  });

  describe("subscription", () => {
    it("lazily creates a free-plan row on first read", async () => {
      const result = await service.getSubscription(userId);
      expect(subscriptions.save).toHaveBeenCalledWith(expect.objectContaining({ plan: SubscriptionPlan.FREE, watchlistLimit: 50 }));
      expect(result).toEqual({ plan: SubscriptionPlan.FREE, watchlistLimit: 50, used: 0 });
    });

    it("reports the existing row without re-creating it", async () => {
      subscriptions.findOne.mockResolvedValueOnce({ userId, plan: SubscriptionPlan.PRO, watchlistLimit: null });
      watchlist.count.mockResolvedValueOnce(12);
      const result = await service.getSubscription(userId);
      expect(subscriptions.save).not.toHaveBeenCalled();
      expect(result).toEqual({ plan: SubscriptionPlan.PRO, watchlistLimit: null, used: 12 });
    });

    it("upgradeSubscription is an explicit unimplemented stub — never a real billing flow", () => {
      expect(() => service.upgradeSubscription()).toThrow(NotImplementedException);
    });
  });
});

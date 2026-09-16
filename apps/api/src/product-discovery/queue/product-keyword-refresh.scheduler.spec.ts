import { ProductKeywordRefreshScheduler } from "./product-keyword-refresh.scheduler";

describe("ProductKeywordRefreshScheduler", () => {
  let queue: any;
  let keywords: any;
  let config: any;
  let scheduler: ProductKeywordRefreshScheduler;

  beforeEach(() => {
    queue = { add: jest.fn() };
    keywords = { find: jest.fn(async () => []) };
    config = { get: jest.fn(() => ({ refreshIntervalSeconds: 18000 })) };
    scheduler = new ProductKeywordRefreshScheduler(queue, keywords, config);
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
  });

  it("enqueues one job per active keyword, with a deterministic jobId", async () => {
    keywords.find.mockResolvedValueOnce([{ id: "kw-1" }, { id: "kw-2" }]);
    await scheduler.runOnce();
    expect(queue.add).toHaveBeenCalledWith("refresh", { keywordId: "kw-1" }, expect.objectContaining({ jobId: "product-keyword-refresh-kw-1" }));
    expect(queue.add).toHaveBeenCalledWith("refresh", { keywordId: "kw-2" }, expect.objectContaining({ jobId: "product-keyword-refresh-kw-2" }));
    expect(queue.add).toHaveBeenCalledTimes(2);
  });

  it("only queries for active keywords", async () => {
    await scheduler.runOnce();
    expect(keywords.find).toHaveBeenCalledWith({ where: { isActive: true } });
  });

  it("enqueues nothing when there are no active keywords", async () => {
    await scheduler.runOnce();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("never throws when the DB query fails — must not crash the app or stop future ticks", async () => {
    keywords.find.mockImplementationOnce(() => {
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

import { TrendingKeywordAggregationScheduler } from "./trending-keyword-aggregation.scheduler";
import { TrendingKeywordCandidateStatus } from "../../database/entities/trending-keyword-candidate.entity";

describe("TrendingKeywordAggregationScheduler", () => {
  let searchQueries: any;
  let trendingCandidates: any;
  let keywords: any;
  let config: any;
  let scheduler: TrendingKeywordAggregationScheduler;

  const CONFIG_VALUES = { trendingAggregationIntervalSeconds: 21600, trendingWindowDays: 7, trendingMinSearchCount: 3, trendingTopN: 20 };

  beforeEach(() => {
    searchQueries = { query: jest.fn(async () => []) };
    trendingCandidates = {
      find: jest.fn(async () => []),
      save: jest.fn(async (x: any) => ({ id: "cand-1", createdAt: new Date(), ...x })),
      create: jest.fn((x: any) => x),
    };
    keywords = { find: jest.fn(async () => []) };
    config = { get: jest.fn(() => CONFIG_VALUES) };
    scheduler = new TrendingKeywordAggregationScheduler(searchQueries, trendingCandidates, keywords, config);
  });

  afterEach(() => {
    scheduler.onModuleDestroy();
  });

  it("queries with the configured rolling window, min-count floor, and top-N cap", async () => {
    await scheduler.runOnce();
    expect(searchQueries.query).toHaveBeenCalledWith(expect.any(String), [expect.any(Date), CONFIG_VALUES.trendingMinSearchCount, CONFIG_VALUES.trendingTopN]);
  });

  it("inserts a new PENDING candidate for a normalized group not already covered by a keyword or another candidate", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "tu lanh thong minh", searchCount: 5, text: "tủ lạnh thông minh" }]);

    await scheduler.runOnce();

    expect(trendingCandidates.create).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "tủ lạnh thông minh",
        normalizedText: "tu lanh thong minh",
        searchCount: 5,
        status: TrendingKeywordCandidateStatus.PENDING,
      })
    );
    expect(trendingCandidates.save).toHaveBeenCalledTimes(1);
  });

  /** Proves a term that's already a real active keyword does NOT get a candidate created (Decision 2 step 2). */
  it("does not create a candidate for a term that already exists as an ai_search_keywords row", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "iphone", searchCount: 10, text: "iphone" }]);
    keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "iPhone", isActive: true }]);

    await scheduler.runOnce();

    expect(trendingCandidates.save).not.toHaveBeenCalled();
  });

  it("does not skip on an INACTIVE ai_search_keywords row either — 'any campaign, active or not' per Decision 2", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "iphone", searchCount: 10, text: "iphone" }]);
    keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "iPhone", isActive: false }]);

    await scheduler.runOnce();

    expect(trendingCandidates.save).not.toHaveBeenCalled();
  });

  /** Proves a term already PENDING doesn't get a duplicate candidate (Decision 2 step 2). */
  it("does not create a duplicate candidate for a term already PENDING", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "tu lanh thong minh", searchCount: 5, text: "tủ lạnh thông minh" }]);
    trendingCandidates.find.mockResolvedValueOnce([{ id: "cand-existing", normalizedText: "tu lanh thong minh", status: TrendingKeywordCandidateStatus.PENDING }]);

    await scheduler.runOnce();

    expect(trendingCandidates.save).not.toHaveBeenCalled();
  });

  it("does not create a duplicate candidate for a term already APPROVED", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "may loc nuoc", searchCount: 5, text: "máy lọc nước" }]);
    trendingCandidates.find.mockResolvedValueOnce([{ id: "cand-existing", normalizedText: "may loc nuoc", status: TrendingKeywordCandidateStatus.APPROVED }]);

    await scheduler.runOnce();

    expect(trendingCandidates.save).not.toHaveBeenCalled();
  });

  it("processes multiple qualifying groups independently, inserting one candidate per new term", async () => {
    searchQueries.query.mockResolvedValueOnce([
      { queryNormalized: "tu lanh thong minh", searchCount: 5, text: "tủ lạnh thông minh" },
      { queryNormalized: "may say toc", searchCount: 4, text: "máy sấy tóc" },
    ]);

    await scheduler.runOnce();

    expect(trendingCandidates.save).toHaveBeenCalledTimes(2);
  });

  it("falls back to the normalized text as the display text when no raw text is returned", async () => {
    searchQueries.query.mockResolvedValueOnce([{ queryNormalized: "tu lanh thong minh", searchCount: 5, text: null }]);

    await scheduler.runOnce();

    expect(trendingCandidates.create).toHaveBeenCalledWith(expect.objectContaining({ text: "tu lanh thong minh" }));
  });

  it("does nothing further when no group crosses the min-count floor (the SQL HAVING clause already filtered it out)", async () => {
    searchQueries.query.mockResolvedValueOnce([]);
    await scheduler.runOnce();
    expect(keywords.find).not.toHaveBeenCalled();
    expect(trendingCandidates.save).not.toHaveBeenCalled();
  });

  it("skips one term on a unique-constraint race (save throws) without crashing the whole tick", async () => {
    searchQueries.query.mockResolvedValueOnce([
      { queryNormalized: "tu lanh thong minh", searchCount: 5, text: "tủ lạnh thông minh" },
      { queryNormalized: "may say toc", searchCount: 4, text: "máy sấy tóc" },
    ]);
    trendingCandidates.save.mockRejectedValueOnce(new Error("duplicate key value violates unique constraint")).mockResolvedValueOnce({ id: "cand-2" });

    await expect(scheduler.runOnce()).resolves.toBeUndefined();
    expect(trendingCandidates.save).toHaveBeenCalledTimes(2);
  });

  it("never throws when the aggregation query itself fails — must not crash the app or stop future ticks", async () => {
    searchQueries.query.mockImplementationOnce(() => {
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

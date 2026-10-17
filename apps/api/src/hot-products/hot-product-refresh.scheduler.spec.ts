import { HotProductRefreshScheduler, affectedCount } from "./hot-product-refresh.scheduler";
import { HOT_CATEGORIES } from "./hot-categories";
import { HotLinkState } from "./hot-link-state";
import { HotProductCandidate } from "./hot-product-source.port";
import { HOT_PRODUCTS_CATEGORIES_CACHE_KEY, hotProductsCategoryCacheKey } from "./hot-products.constants";
import * as accesstrade from "../product-discovery/providers/accesstrade.provider";

jest.mock("../product-discovery/providers/accesstrade.provider", () => ({
  ...jest.requireActual("../product-discovery/providers/accesstrade.provider"),
  isAffiliateLinkHealthy: jest.fn(),
}));

const cand = (id: string, over: Partial<HotProductCandidate> = {}): HotProductCandidate => ({
  externalId: id,
  name: `Product ${id}`,
  brand: null,
  imageUrl: `https://i/${id}.jpg`,
  price: 100,
  listPrice: null,
  discountPercent: null,
  rating: 4.5,
  reviewCount: 3,
  soldCount: 10,
  sellerName: null,
  productUrl: `https://tiki.vn/p-${id}.html`,
  ...over,
});

describe("HotProductRefreshScheduler", () => {
  let source: { sourceName: "tiki"; fetchHot: jest.Mock };
  let cache: { invalidateMany: jest.Mock };
  let linkState: HotLinkState;
  let insertCalls: { values: any[]; overwrite: string[]; conflict: string[] }[];
  let queries: { sql: string; params: any[] }[];
  let transactionShouldFail: (slug: string) => boolean;
  let repo: any;
  let healthy: jest.Mock;

  const makeConfig = (deeplinkBase: string) => ({ get: jest.fn(() => ({ refreshIntervalSeconds: 21600, perCategoryLimit: 20, staleHours: 48, deeplinkBase })) });

  function build(deeplinkBase = "https://go.isclix.com/deep_link/123") {
    return new HotProductRefreshScheduler(repo, source as any, cache as any, linkState, makeConfig(deeplinkBase) as any);
  }

  beforeEach(() => {
    insertCalls = [];
    queries = [];
    transactionShouldFail = () => false;
    source = { sourceName: "tiki", fetchHot: jest.fn(async (cat: any) => [cand(`${cat.slug}-1`), cand(`${cat.slug}-2`)]) };
    cache = { invalidateMany: jest.fn(async () => undefined) };
    linkState = new HotLinkState();
    healthy = accesstrade.isAffiliateLinkHealthy as jest.Mock;
    healthy.mockReset();
    healthy.mockResolvedValue(true);

    const em = {
      createQueryBuilder: () => {
        const rec: any = {};
        const qb: any = {
          insert: () => qb,
          into: () => qb,
          values: (v: any[]) => ((rec.values = v), qb),
          orUpdate: (o: string[], c: string[]) => ((rec.overwrite = o), (rec.conflict = c), qb),
          execute: async () => {
            if (transactionShouldFail(rec.values[0].categorySlug)) throw new Error("db boom");
            insertCalls.push(rec);
          },
        };
        return qb;
      },
      query: jest.fn(async (sql: string, params: any[]) => {
        queries.push({ sql, params });
        return [[{ id: "x" }], 1];
      }),
    };
    repo = {
      manager: { transaction: async (cb: any) => cb(em) },
      query: jest.fn(async (sql: string, params: any[]) => {
        queries.push({ sql, params });
        return [[], 0];
      }),
      findOne: jest.fn(async () => null),
    };
  });

  it("refreshes every category, ranks 1..n by the source's order, and invalidates the public caches", async () => {
    const summary = await build().runOnce();
    expect(summary.categories).toHaveLength(HOT_CATEGORIES.length);
    expect(summary.categories.every((c) => c.status === "ok" && c.fetched === 2)).toBe(true);
    const first = insertCalls[0].values;
    expect(first.map((r) => r.rank)).toEqual([1, 2]);
    expect(first.every((r) => r.source === "tiki" && r.lastSeenAt instanceof Date)).toBe(true);
    expect(cache.invalidateMany).toHaveBeenCalledWith(expect.arrayContaining([HOT_PRODUCTS_CATEGORIES_CACHE_KEY, hotProductsCategoryCacheKey("laptop")]));
  });

  it("upsert conflict target is (source, external_id, category_slug) and the update set NEVER includes Admin-owned columns", async () => {
    await build().runOnce();
    const { overwrite, conflict } = insertCalls[0];
    expect(conflict).toEqual(["source", "external_id", "category_slug"]);
    expect(overwrite).toEqual(expect.arrayContaining(["name", "price", "rank", "last_seen_at", "sold_count"]));
    for (const adminOwned of ["affiliate_url_override", "is_hidden", "is_pinned", "created_at", "id"]) {
      expect(overwrite).not.toContain(adminOwned);
    }
    // and the inserted values themselves don't carry them either
    for (const row of insertCalls[0].values) {
      expect(row).not.toHaveProperty("affiliateUrlOverride");
      expect(row).not.toHaveProperty("isHidden");
      expect(row).not.toHaveProperty("isPinned");
    }
  });

  it("per-category failure isolation: a fetch error in one category leaves the others refreshed and the job alive", async () => {
    source.fetchHot.mockImplementation(async (cat: any) => {
      if (cat.slug === "laptop") throw new Error("Tiki listing HTTP 500");
      return [cand(`${cat.slug}-1`)];
    });
    const summary = await build().runOnce();
    const byslug = Object.fromEntries(summary.categories.map((c) => [c.slug, c]));
    expect(byslug["laptop"]).toMatchObject({ status: "failed", fetched: 0 });
    expect(byslug["laptop"].error).toMatch(/HTTP 500/);
    expect(summary.categories.filter((c) => c.status === "ok")).toHaveLength(HOT_CATEGORIES.length - 1);
    // the failed category was never written to (last-known-good) — no insert and no delete-of-dropped for it
    expect(insertCalls.map((c) => c.values[0].categorySlug)).not.toContain("laptop");
    expect(queries.some((q) => q.params?.[1] === "laptop")).toBe(false);
  });

  it("a DB failure while persisting one category is also isolated (transaction rolled back, others continue)", async () => {
    transactionShouldFail = (slug) => slug === "dien-thoai";
    const summary = await build().runOnce();
    expect(summary.categories.find((c) => c.slug === "dien-thoai")).toMatchObject({ status: "failed" });
    expect(summary.categories.filter((c) => c.status === "ok")).toHaveLength(HOT_CATEGORIES.length - 1);
  });

  it("an empty candidate list is treated as failure (never wipes a category)", async () => {
    source.fetchHot.mockImplementation(async (cat: any) => (cat.slug === "laptop" ? [] : [cand("a")]));
    const summary = await build().runOnce();
    expect(summary.categories.find((c) => c.slug === "laptop")?.status).toBe("failed");
    expect(queries.some((q) => q.params?.[1] === "laptop")).toBe(false);
  });

  it("removes only UNFLAGGED tiki rows that dropped out of the new list (override / pin / hide are preserved)", async () => {
    await build().runOnce();
    const del = queries.find((q) => q.sql.includes("NOT (external_id = ANY"))!;
    expect(del.sql).toContain("is_pinned = false");
    expect(del.sql).toContain("is_hidden = false");
    expect(del.sql).toContain("affiliate_url_override IS NULL");
    expect(del.params[0]).toBe("tiki");
  });

  it("health gate runs ONCE per run (not per category/product) on a wrapped sample link, and stores the result", async () => {
    healthy.mockResolvedValue(true);
    const s = build();
    const summary = await s.runOnce();
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(healthy.mock.calls[0][0]).toBe(`https://go.isclix.com/deep_link/123?url=${encodeURIComponent("https://tiki.vn/p-dien-thoai-1.html")}`);
    expect(summary.affiliate).toEqual({ wrapEnabled: true, healthy: true });
    expect(linkState.isAffiliateHealthy()).toBe(true);
  });

  it("unhealthy wrapped link is recorded so the read path falls back to direct URLs; recovers on the next run", async () => {
    const s = build();
    healthy.mockResolvedValueOnce(false);
    await s.runOnce();
    expect(linkState.isAffiliateHealthy()).toBe(false);
    healthy.mockResolvedValueOnce(true);
    await s.runOnce();
    expect(linkState.isAffiliateHealthy()).toBe(true);
  });

  it("a throwing health check is treated as unhealthy (fail-safe) and does not crash the run", async () => {
    healthy.mockRejectedValueOnce(new Error("dns"));
    const summary = await build().runOnce();
    expect(summary.affiliate.healthy).toBe(false);
    expect(linkState.isAffiliateHealthy()).toBe(false);
  });

  it("empty deeplink base -> no health check at all, wrap disabled", async () => {
    const summary = await build("").runOnce();
    expect(healthy).not.toHaveBeenCalled();
    expect(summary.affiliate).toEqual({ wrapEnabled: false, healthy: null });
  });

  it("the >30-day cleanup spares rows with an override or a pin and only touches tiki rows", async () => {
    await build().runOnce();
    const cleanup = queries.find((q) => q.sql.includes("last_seen_at <"))!;
    expect(cleanup.sql).toContain("source = 'tiki'");
    expect(cleanup.sql).toContain("affiliate_url_override IS NULL");
    expect(cleanup.sql).toContain("is_pinned = false");
    expect(cleanup.params).toEqual(["30"]);
  });

  it("a concurrent runOnce() while one is in flight is skipped, not interleaved", async () => {
    let release!: () => void;
    source.fetchHot.mockImplementationOnce(() => new Promise((r) => (release = () => r([cand("a")]))));
    const s = build();
    const first = s.runOnce();
    const second = await s.runOnce();
    expect(second.skipped).toBe(true);
    release();
    const done = await first;
    expect(done.skipped).toBe(false);
  });

  it("never throws even if the cache invalidation itself fails", async () => {
    cache.invalidateMany.mockRejectedValueOnce(new Error("redis down"));
    await expect(build().runOnce()).resolves.toBeDefined();
  });
});

describe("affectedCount", () => {
  it("handles typeorm's [rows, count] shape and a bare rows array", () => {
    expect(affectedCount([[{ id: 1 }, { id: 2 }], 2])).toBe(2);
    expect(affectedCount([[], 0])).toBe(0);
    expect(affectedCount([{ id: 1 }, { id: 2 }, { id: 3 }])).toBe(3);
    expect(affectedCount(undefined)).toBe(0);
  });
});

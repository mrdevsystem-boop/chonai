import { BadRequestException, NotFoundException } from "@nestjs/common";
import { HotProductsService, isHotProductStale, isHotProductVisible, sortHotItems, sourceLabelFor } from "./hot-products.service";
import { HotLinkState } from "./hot-link-state";
import { HOT_PRODUCTS_CATEGORIES_CACHE_KEY, hotProductsCategoryCacheKey } from "./hot-products.constants";
import { PreviewFetchError, safeFetchHtml } from "./safe-html-fetch";
import { UrlNotAllowedError } from "./ssrf-guard";

jest.mock("./safe-html-fetch", () => ({
  ...jest.requireActual("./safe-html-fetch"),
  safeFetchHtml: jest.fn(),
}));

const BASE = "https://go.isclix.com/deep_link/123";
const NOW = new Date("2026-10-17T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

function row(over: Record<string, unknown> = {}): any {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    source: "tiki",
    externalId: "1",
    categorySlug: "dien-thoai",
    name: "Product",
    brand: null,
    imageUrl: "https://i/1.jpg",
    price: "1000000.00",
    listPrice: null,
    discountPercent: null,
    rating: null,
    reviewCount: 0,
    soldCount: null,
    sellerName: null,
    productUrl: "https://tiki.vn/p-1.html?spid=2",
    affiliateUrlOverride: null,
    isHidden: false,
    isPinned: false,
    rank: 1,
    lastSeenAt: new Date(),
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  };
}

const ctx = { adminUserId: "admin-1", requestId: "req-1", ipAddress: "1.2.3.4", userAgent: "jest" };

describe("pure helpers", () => {
  it("visibility rule: hidden never; tiki stale (> staleHours, not pinned) not; pinned & manual always (unless hidden)", () => {
    const fresh = { source: "tiki" as const, isPinned: false, isHidden: false, lastSeenAt: hoursAgo(1) };
    const stale = { ...fresh, lastSeenAt: hoursAgo(49) };
    const now = NOW.getTime();
    expect(isHotProductVisible(fresh, 48, now)).toBe(true);
    expect(isHotProductVisible(stale, 48, now)).toBe(false);
    expect(isHotProductVisible({ ...stale, isPinned: true }, 48, now)).toBe(true);
    expect(isHotProductVisible({ ...stale, source: "manual" }, 48, now)).toBe(true);
    expect(isHotProductVisible({ ...fresh, isHidden: true }, 48, now)).toBe(false);
    expect(isHotProductVisible({ ...stale, isPinned: true, isHidden: true }, 48, now)).toBe(false);
    expect(isHotProductStale({ ...fresh, lastSeenAt: hoursAgo(48) }, 48, now)).toBe(false); // boundary: exactly staleHours is still fresh
  });

  it("sortHotItems: pinned first, then hot/discount/price; null discount sorts last", () => {
    const mk = (name: string, o: Partial<{ _rank: number; _pinned: boolean; price: number; discountPercent: number | null }>) => ({ name, _rank: 1, _pinned: false, price: 100, discountPercent: null, ...o });
    const items = [mk("a", { _rank: 3, price: 300, discountPercent: 10 }), mk("b", { _rank: 1, price: 100, discountPercent: null }), mk("c", { _rank: 2, price: 200, discountPercent: 50 }), mk("pin", { _rank: 99, _pinned: true, price: 999, discountPercent: 1 })];
    const names = (s: Parameters<typeof sortHotItems>[1]) => sortHotItems(items, s).map((i) => i.name);
    expect(names("hot")).toEqual(["pin", "b", "c", "a"]);
    expect(names("discount")).toEqual(["pin", "c", "a", "b"]);
    expect(names("price_asc")).toEqual(["pin", "b", "c", "a"]);
    expect(names("price_desc")).toEqual(["pin", "a", "c", "b"]);
  });

  it("sourceLabelFor: Tiki, known shops by host, otherwise the bare host", () => {
    expect(sourceLabelFor("tiki", "https://tiki.vn/x")).toBe("Tiki");
    expect(sourceLabelFor("manual", "https://www.shopee.vn/x")).toBe("Shopee");
    expect(sourceLabelFor("manual", "https://m.lazada.vn/x")).toBe("Lazada");
    expect(sourceLabelFor("manual", "https://some-shop.example.com/x")).toBe("some-shop.example.com");
    expect(sourceLabelFor("manual", "https://tiki.vn/x")).toBe("Tiki");
    expect(sourceLabelFor("manual", "not a url")).toBe("Khác");
  });
});

describe("HotProductsService", () => {
  let repo: any;
  let qb: any;
  let qbWhere: { sql: string; params?: any }[];
  let audit: { record: jest.Mock };
  let cache: { getOrSet: jest.Mock; invalidateMany: jest.Mock };
  let linkState: HotLinkState;
  let refresher: { runOnce: jest.Mock };
  let deeplinkBase: string;
  let rawMax: number | null;
  let service: HotProductsService;

  beforeEach(() => {
    deeplinkBase = BASE;
    rawMax = null;
    qbWhere = [];
    qb = {
      _many: [] as any[],
      _raw: [] as any[],
      where(sql: string, params?: any) {
        qbWhere.push({ sql, params });
        return qb;
      },
      andWhere(sql: any, params?: any) {
        qbWhere.push({ sql: typeof sql === "string" ? sql : JSON.stringify(Object.keys(sql)), params });
        return qb;
      },
      select: () => qb,
      addSelect: () => qb,
      groupBy: () => qb,
      orderBy: () => qb,
      addOrderBy: () => qb,
      getMany: async () => qb._many,
      getRawMany: async () => qb._raw,
      getRawOne: async () => ({ max: rawMax }),
    };
    repo = {
      createQueryBuilder: jest.fn(() => qb),
      findOne: jest.fn(async () => null),
      save: jest.fn(async (r: any) => ({ id: r.id ?? "new-id", createdAt: NOW, updatedAt: NOW, ...r })),
      create: jest.fn((r: any) => r),
      delete: jest.fn(async () => undefined),
    };
    audit = { record: jest.fn(async () => undefined) };
    cache = { getOrSet: jest.fn(async (_k: string, loader: () => Promise<any>) => loader()), invalidateMany: jest.fn(async () => undefined) };
    linkState = new HotLinkState();
    linkState.setAffiliateHealthy(true);
    refresher = { runOnce: jest.fn(async () => ({ skipped: false, categories: [{ slug: "laptop", status: "ok" }, { slug: "x", status: "failed" }] })) };
    const config = { get: jest.fn(() => ({ staleHours: 48, deeplinkBase, perCategoryLimit: 20, refreshIntervalSeconds: 21600 })) };
    service = new HotProductsService(repo, audit as any, cache as any, linkState, refresher as any, config as any);
  });

  describe("public reads", () => {
    it("the visibility SQL encodes: not hidden AND (pinned OR manual OR fresher than staleHours) with the configured staleHours", async () => {
      await service.listProducts({ category: "dien-thoai" });
      const sql = qbWhere.map((w) => w.sql).join(" | ");
      expect(sql).toContain("p.isHidden = false");
      expect(sql).toContain("p.isPinned = true OR p.source = 'manual' OR p.lastSeenAt > now()");
      expect(qbWhere.find((w) => w.sql.includes("lastSeenAt"))?.params).toEqual({ staleHours: 48 });
    });

    it("category list: cached under the category key, sorted, limited, internal fields stripped, override never exposed raw", async () => {
      qb._many = [
        row({ id: "a", name: "A", rank: 2, price: "200", affiliateUrlOverride: "https://aff.example.com/a" }),
        row({ id: "b", name: "B", rank: 1, price: "100" }),
        row({ id: "c", name: "C", rank: 3, price: "300", isPinned: true }),
      ];
      const out = await service.listProducts({ category: "dien-thoai", sort: "hot", limit: 2 });
      expect(cache.getOrSet).toHaveBeenCalledWith(hotProductsCategoryCacheKey("dien-thoai"), expect.any(Function));
      expect(out.map((o) => o.id)).toEqual(["c", "b"]); // pinned first, then rank asc; limited to 2
      for (const item of out) {
        expect(item).not.toHaveProperty("_rank");
        expect(item).not.toHaveProperty("_pinned");
        expect(item).not.toHaveProperty("affiliateUrlOverride");
        expect(item).not.toHaveProperty("productUrl");
      }
      const all = await service.listProducts({ category: "dien-thoai", limit: 10 });
      const a = all.find((o) => o.id === "a")!;
      expect(a).toMatchObject({ url: "https://aff.example.com/a", linkType: "affiliate", price: 200, source: "tiki", sourceLabel: "Tiki" });
    });

    it("resolved link: wrapped when base+healthy, direct when unhealthy or no base", async () => {
      qb._many = [row({ id: "a" })];
      let out = await service.listProducts({ category: "dien-thoai" });
      expect(out[0]).toMatchObject({ linkType: "affiliate", url: `${BASE}?url=${encodeURIComponent("https://tiki.vn/p-1.html?spid=2")}` });
      linkState.setAffiliateHealthy(false);
      out = await service.listProducts({ category: "dien-thoai" });
      expect(out[0]).toMatchObject({ linkType: "direct", url: "https://tiki.vn/p-1.html?spid=2" });
    });

    it("numeric columns are converted at the API edge; unknown figures stay null (never 0)", async () => {
      qb._many = [row({ price: "249000.00", listPrice: "299000.00", discountPercent: 17, rating: "4.70", reviewCount: 12, soldCount: null })];
      const [item] = await service.listProducts({ category: "dien-thoai" });
      expect(item).toMatchObject({ price: 249000, listPrice: 299000, discountPercent: 17, rating: 4.7, reviewCount: 12, soldCount: null });
      qb._many = [row({ listPrice: null, rating: null, discountPercent: null })];
      const [bare] = await service.listProducts({ category: "dien-thoai" });
      expect(bare).toMatchObject({ listPrice: null, rating: null, discountPercent: null });
    });

    it("without category or ids -> 400 (Vietnamese)", async () => {
      await expect(service.listProducts({})).rejects.toThrow(BadRequestException);
      await expect(service.listProducts({})).rejects.toThrow(/danh mục/);
    });

    it("?ids= keeps the requested order, dedupes, and silently drops hidden/stale/unknown ids", async () => {
      qb._many = [row({ id: "b" }), row({ id: "a" })];
      const out = await service.listProducts({ ids: ["a", "ghost", "b", "a"] });
      expect(out.map((o) => o.id)).toEqual(["a", "b"]);
      expect(cache.getOrSet).not.toHaveBeenCalled(); // compare links are not cached
    });

    it("categories: only those with >=1 visible product, in the fixed display order, with labels", async () => {
      qb._raw = [
        { slug: "laptop", count: "7" },
        { slug: "dien-thoai", count: 20 },
      ];
      const out = await service.listCategories();
      expect(cache.getOrSet).toHaveBeenCalledWith(HOT_PRODUCTS_CATEGORIES_CACHE_KEY, expect.any(Function));
      expect(out).toEqual([
        { slug: "dien-thoai", label: "Điện thoại - Máy tính bảng", count: 20 },
        { slug: "laptop", label: "Laptop", count: 7 },
      ]);
    });
  });

  describe("admin", () => {
    it("list: audits the view, returns resolved link, stale flag and affiliate status", async () => {
      qb._many = [row({ lastSeenAt: hoursAgo(100) }), row({ id: "p", lastSeenAt: hoursAgo(100), isPinned: true })];
      const res = await service.adminList({}, ctx);
      expect(res.items[0].isStale).toBe(true);
      expect(res.items[1].isStale).toBe(false);
      expect(res.affiliate.wrapEnabled).toBe(true);
      expect(res.items[0]).toHaveProperty("affiliateUrlOverride");
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_HOT_PRODUCTS_LIST_VIEW", actorType: "ADMIN" }));
    });

    it("update on a TIKI row: override/hide/pin allowed (audited, caches invalidated)", async () => {
      repo.findOne.mockResolvedValue(row());
      const out = await service.adminUpdate("id", { affiliateUrlOverride: "https://aff.example.com/x", isHidden: true, isPinned: true }, ctx);
      expect(out).toMatchObject({ affiliateUrlOverride: "https://aff.example.com/x", isHidden: true, isPinned: true, linkType: "affiliate", url: "https://aff.example.com/x" });
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_HOT_PRODUCT_UPDATE", resourceId: "id", metadata: expect.objectContaining({ changedFields: ["affiliateUrlOverride", "isHidden", "isPinned"] }) }));
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain("aff.example.com"); // override value is not written to the audit log
      expect(cache.invalidateMany).toHaveBeenCalled();
    });

    it("update with null clears the override", async () => {
      repo.findOne.mockResolvedValue(row({ affiliateUrlOverride: "https://aff.example.com/x" }));
      const out = await service.adminUpdate("id", { affiliateUrlOverride: null }, ctx);
      expect(out.affiliateUrlOverride).toBeNull();
    });

    it("update of CONTENT fields on a tiki row -> 400 (refresh would overwrite them)", async () => {
      repo.findOne.mockResolvedValue(row());
      await expect(service.adminUpdate("id", { name: "hack" }, ctx)).rejects.toThrow(BadRequestException);
      await expect(service.adminUpdate("id", { price: 1 }, ctx)).rejects.toThrow(/thủ công/);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("update on a MANUAL row: edits content, recomputes discount, bumps last_seen_at", async () => {
      const old = hoursAgo(500);
      repo.findOne.mockResolvedValue(row({ source: "manual", price: "100", lastSeenAt: old }));
      const out = await service.adminUpdate("id", { price: 80, listPrice: 100, name: "Mới" }, ctx);
      expect(out).toMatchObject({ name: "Mới", price: 80, listPrice: 100, discountPercent: 20 });
      expect(repo.save.mock.calls[0][0].lastSeenAt.getTime()).toBeGreaterThan(old.getTime());
    });

    it("update rejects listPrice <= price (and when only price is changed above an existing listPrice)", async () => {
      repo.findOne.mockResolvedValue(row({ source: "manual", price: "100", listPrice: "150" }));
      await expect(service.adminUpdate("id", { price: 200 }, ctx)).rejects.toThrow(/Giá gốc phải lớn hơn giá bán/);
    });

    it("update on unknown id -> 404 Vietnamese", async () => {
      repo.findOne.mockResolvedValue(null);
      await expect(service.adminUpdate("nope", { isHidden: true }, ctx)).rejects.toThrow(NotFoundException);
      await expect(service.adminUpdate("nope", { isHidden: true }, ctx)).rejects.toThrow("Không tìm thấy sản phẩm");
    });

    it("create: source=manual, generated external id, rank 1000+, discount derived from list price, audited", async () => {
      rawMax = null;
      const out = await service.adminCreate({ name: "Tai nghe", imageUrl: "https://i/x.jpg", price: 800000, listPrice: 1000000, categorySlug: "thiet-bi-so", productUrl: "https://shopee.vn/x", affiliateUrlOverride: "https://aff.example.com/s", brand: "Sony" }, ctx);
      const saved = repo.save.mock.calls[0][0];
      expect(saved).toMatchObject({ source: "manual", rank: 1000, discountPercent: 20, isHidden: false, isPinned: false, affiliateUrlOverride: "https://aff.example.com/s" });
      expect(saved.externalId).toMatch(/^[0-9a-f-]{36}$/);
      expect(out).toMatchObject({ source: "manual", sourceLabel: "Shopee", linkType: "affiliate" });
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_HOT_PRODUCT_CREATE" }));
      expect(cache.invalidateMany).toHaveBeenCalledWith(expect.arrayContaining([HOT_PRODUCTS_CATEGORIES_CACHE_KEY]));
    });

    it("create: next manual rank continues after the existing max; no list price -> no discount", async () => {
      rawMax = 1003;
      await service.adminCreate({ name: "X", imageUrl: "https://i/x.jpg", price: 5, categorySlug: "laptop", productUrl: "https://shop.example.com/x" }, ctx);
      expect(repo.save.mock.calls[0][0]).toMatchObject({ rank: 1004, discountPercent: null, listPrice: null, affiliateUrlOverride: null });
    });

    it("create rejects listPrice <= price", async () => {
      await expect(service.adminCreate({ name: "X", imageUrl: "https://i/x.jpg", price: 100, listPrice: 100, categorySlug: "laptop", productUrl: "https://s.example.com/x" }, ctx)).rejects.toThrow(/Giá gốc/);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("delete: allowed for manual only; tiki rows -> 400 with a hint to hide instead", async () => {
      repo.findOne.mockResolvedValue(row({ source: "tiki" }));
      await expect(service.adminDelete("id", ctx)).rejects.toThrow(/Ẩn/);
      expect(repo.delete).not.toHaveBeenCalled();
      repo.findOne.mockResolvedValue(row({ source: "manual" }));
      await service.adminDelete("id", ctx);
      expect(repo.delete).toHaveBeenCalledWith("id");
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_HOT_PRODUCT_DELETE" }));
    });

    it("refresh: delegates to the scheduler's runOnce and audits ok/failed counts", async () => {
      const res = await service.adminRefresh(ctx);
      expect(refresher.runOnce).toHaveBeenCalledTimes(1);
      expect(res.categories).toHaveLength(2);
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_HOT_PRODUCTS_REFRESH", metadata: expect.objectContaining({ ok: 1, failed: 1 }) }));
    });
  });

  describe("previewUrl", () => {
    const fetchMock = safeFetchHtml as jest.Mock;
    beforeEach(() => fetchMock.mockReset());

    it("returns parsed fields + finalUrl; audits host only (never the full URL)", async () => {
      fetchMock.mockResolvedValue({ finalUrl: new URL("https://shop.example.com/p/1"), html: '<meta property="og:title" content="Máy xay"><meta property="og:image" content="/a.jpg"><meta property="product:price:amount" content="990000">' });
      const out = await service.previewUrl({ url: "https://shop.example.com/p/1?token=SECRET" }, ctx);
      expect(out).toMatchObject({ name: "Máy xay", imageUrl: "https://shop.example.com/a.jpg", price: 990000, finalUrl: "https://shop.example.com/p/1", empty: false });
      const auditArg = audit.record.mock.calls[0][0];
      expect(auditArg.metadata).toEqual({ host: "shop.example.com", outcome: "ok" });
      expect(JSON.stringify(auditArg)).not.toContain("SECRET");
    });

    it("a page with nothing usable returns empty:true (manual entry), not an error", async () => {
      fetchMock.mockResolvedValue({ finalUrl: new URL("https://shopee.vn/x"), html: "<html>blocked</html>" });
      const out = await service.previewUrl({ url: "https://shopee.vn/x" }, ctx);
      expect(out.empty).toBe(true);
      expect(out.name).toBeNull();
    });

    it("blocked (SSRF) -> 400 URL_NOT_ALLOWED with the Vietnamese message, and the attempt is audited as 'blocked'", async () => {
      fetchMock.mockRejectedValue(new UrlNotAllowedError("Địa chỉ này không được phép truy cập (địa chỉ nội bộ hoặc không hợp lệ)."));
      const err: any = await service.previewUrl({ url: "http://169.254.169.254/" }, ctx).catch((e) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect(err.getResponse()).toEqual({ code: "URL_NOT_ALLOWED", message: "Địa chỉ này không được phép truy cập (địa chỉ nội bộ hoặc không hợp lệ)." });
      expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ metadata: { host: "169.254.169.254", outcome: "blocked" } }));
    });

    it("fetch failure -> 400 PREVIEW_FETCH_FAILED (Vietnamese); unexpected errors are masked, not leaked", async () => {
      fetchMock.mockRejectedValueOnce(new PreviewFetchError("Không tải được trang trong 5 giây."));
      const e1: any = await service.previewUrl({ url: "https://slow.example.com" }, ctx).catch((e) => e);
      expect(e1.getResponse()).toEqual({ code: "PREVIEW_FETCH_FAILED", message: "Không tải được trang trong 5 giây." });
      fetchMock.mockRejectedValueOnce(new Error("internal stack detail ECONNxyz"));
      const e2: any = await service.previewUrl({ url: "https://x.example.com" }, ctx).catch((e) => e);
      expect(e2.getResponse().code).toBe("PREVIEW_FETCH_FAILED");
      expect(JSON.stringify(e2.getResponse())).not.toContain("ECONNxyz");
    });
  });
});

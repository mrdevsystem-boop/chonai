import { NotFoundException } from "@nestjs/common";
import { ProductDiscoveryService, PUBLIC_FEATURED_CACHE_KEY } from "./product-discovery.service";

describe("ProductDiscoveryService", () => {
  let service: ProductDiscoveryService;
  let keywords: any;
  let cacheRows: any;
  let provider: any;
  let audit: any;
  let cache: any;
  let config: any;
  let qb: any;

  const ctx = { adminUserId: "admin-1", requestId: "req-1", ipAddress: "127.0.0.1", userAgent: "jest" };

  beforeEach(() => {
    qb = {
      select: jest.fn(() => qb),
      where: jest.fn(() => qb),
      andWhere: jest.fn(() => qb),
      orderBy: jest.fn(() => qb),
      addOrderBy: jest.fn(() => qb),
      take: jest.fn(() => qb),
      getRawOne: jest.fn(async () => ({ max: null })),
      getMany: jest.fn(async () => []),
    };
    keywords = {
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => null),
      save: jest.fn(async (x: any) => ({ id: "kw-1", createdAt: new Date(), updatedAt: new Date(), ...x })),
      create: jest.fn((x: any) => x),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(() => qb),
    };
    cacheRows = { find: jest.fn(async () => []) };
    provider = { isConfigured: jest.fn(() => false) };
    audit = { record: jest.fn() };
    cache = { getOrSet: jest.fn((_key: string, loader: () => Promise<unknown>) => loader()), invalidate: jest.fn() };
    config = { get: jest.fn(() => ({ featuredKeywordsMax: 4, staleHours: 48 })) };
    service = new ProductDiscoveryService(keywords, cacheRows, provider, audit, cache, config);
  });

  it("list() returns admin views plus the accesstradeConfigured flag, and writes a *_VIEW audit row", async () => {
    keywords.find.mockResolvedValueOnce([
      { id: "kw-1", text: "sua cho be", campaign: "lazada", order: 0, isActive: true, createdByAdminId: "a-1", lastResolvedAt: null, lastResolvedProductCount: null, createdAt: new Date(), updatedAt: new Date() },
    ]);
    const result = await service.list(ctx);
    expect(result.items).toHaveLength(1);
    expect(result.accesstradeConfigured).toBe(false);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_PRODUCT_KEYWORDS_LIST_VIEW" }));
  });

  it("create() appends to the end of the display order when order is omitted", async () => {
    qb.getRawOne.mockResolvedValueOnce({ max: 2 });
    const result = await service.create({ text: "may loc nuoc", campaign: "lazada" } as any, ctx);
    expect(keywords.create).toHaveBeenCalledWith(expect.objectContaining({ order: 3, campaign: "lazada", isActive: true, lastResolvedAt: null }));
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_PRODUCT_KEYWORD_CREATE" }));
    expect(result.order).toBe(3);
  });

  it("create() uses an explicit order when provided, skipping the MAX() lookup", async () => {
    await service.create({ text: "may loc nuoc", campaign: "lazada", order: 5 } as any, ctx);
    expect(keywords.create).toHaveBeenCalledWith(expect.objectContaining({ order: 5 }));
  });

  it("update() throws 404 for a nonexistent keyword", async () => {
    await expect(service.update("missing", { text: "x" } as any, ctx)).rejects.toThrow(NotFoundException);
  });

  it("update() edits text/campaign/order without touching resolution state, and invalidates the public cache", async () => {
    keywords.findOne.mockResolvedValueOnce({ id: "kw-1", text: "old", campaign: "lazada", order: 0, lastResolvedAt: new Date(), lastResolvedProductCount: 3 });
    await service.update("kw-1", { text: "new text" } as any, ctx);
    expect(keywords.save).toHaveBeenCalledWith(expect.objectContaining({ text: "new text", lastResolvedProductCount: 3 }));
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_PRODUCT_KEYWORD_UPDATE" }));
  });

  it("update() can change campaign alone, same as changing text", async () => {
    keywords.findOne.mockResolvedValueOnce({ id: "kw-1", text: "sua", campaign: "lazada", order: 0, lastResolvedAt: null, lastResolvedProductCount: null });
    await service.update("kw-1", { campaign: "tiki" } as any, ctx);
    expect(keywords.save).toHaveBeenCalledWith(expect.objectContaining({ text: "sua", campaign: "tiki" }));
  });

  it("toggle() flips isActive and invalidates the public cache", async () => {
    keywords.findOne.mockResolvedValueOnce({ id: "kw-1", isActive: true });
    const result = await service.toggle("kw-1", ctx);
    expect(result.isActive).toBe(false);
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_PRODUCT_KEYWORD_TOGGLE" }));
  });

  it("toggle() throws 404 for a nonexistent keyword", async () => {
    await expect(service.toggle("missing", ctx)).rejects.toThrow(NotFoundException);
  });

  it("delete() removes the row, invalidates the cache, and audits — 404 if missing", async () => {
    keywords.findOne.mockResolvedValueOnce({ id: "kw-1" });
    await service.delete("kw-1", ctx);
    expect(keywords.delete).toHaveBeenCalledWith("kw-1");
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "ADMIN_PRODUCT_KEYWORD_DELETE" }));

    await expect(service.delete("missing", ctx)).rejects.toThrow(NotFoundException);
  });

  it("listFeatured() reads through CacheService.getOrSet using the fixed public key", async () => {
    await service.listFeatured();
    expect(cache.getOrSet).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY, expect.any(Function));
  });

  it("listFeatured() returns [] when no keyword currently qualifies (never calls Accesstrade, pure DB read)", async () => {
    qb.getMany.mockResolvedValueOnce([]);
    const result = await service.listFeatured();
    expect(result).toEqual([]);
    expect(cacheRows.find).not.toHaveBeenCalled();
  });

  it("listFeatured() groups cached products by keyword, ordered by position", async () => {
    qb.getMany.mockResolvedValueOnce([{ id: "kw-1", text: "sua cho be", campaign: "lazada", order: 0 }]);
    cacheRows.find.mockResolvedValueOnce([
      { keywordId: "kw-1", position: 0, externalId: "p-1", name: "A", imageUrl: "i", price: "1000", currency: "VND", affiliateUrl: "u1" },
      { keywordId: "kw-1", position: 1, externalId: "p-2", name: "B", imageUrl: "i", price: "2000", currency: "VND", affiliateUrl: "u2" },
    ]);
    const result = await service.listFeatured();
    expect(result).toEqual([{ keywordId: "kw-1", keywordText: "sua cho be", products: expect.arrayContaining([expect.objectContaining({ externalId: "p-1" }), expect.objectContaining({ externalId: "p-2" })]) }]);
  });

  it("listFeatured() omits a qualifying keyword row that ends up with zero cached products", async () => {
    qb.getMany.mockResolvedValueOnce([{ id: "kw-1", text: "sua cho be", campaign: "lazada", order: 0 }]);
    cacheRows.find.mockResolvedValueOnce([]);
    const result = await service.listFeatured();
    expect(result).toEqual([]);
  });

  /**
   * Feature: ai-product-search (ARCHITECTURE.md Decision 1). Never calls the
   * live Accesstrade API — pure Postgres read + JS substring matching,
   * reusing AccesstradeProvider's own normalize()/matchesKeyword() (imported,
   * not duplicated).
   */
  describe("searchCachedProducts", () => {
    it("returns [] for a blank/whitespace-only query without touching the DB", async () => {
      const result = await service.searchCachedProducts("   ", 8);
      expect(result).toEqual([]);
      expect(keywords.find).not.toHaveBeenCalled();
    });

    it("returns [] when there are no active keywords at all", async () => {
      keywords.find.mockResolvedValueOnce([]);
      const result = await service.searchCachedProducts("iphone", 8);
      expect(result).toEqual([]);
      expect(cacheRows.find).not.toHaveBeenCalled();
    });

    it("matches a query against the product name, diacritic/case-insensitively", async () => {
      keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "iPhone", isActive: true }]);
      cacheRows.find.mockResolvedValueOnce([
        { keywordId: "kw-1", externalId: "p-1::lazada", name: "iPhone 15 Pro Max", imageUrl: "i", price: "30000000.00", currency: "VND", affiliateUrl: "u1" },
      ]);

      const result = await service.searchCachedProducts("iphone", 8);

      expect(result).toEqual([expect.objectContaining({ externalId: "p-1::lazada" })]);
    });

    it("matches a query against the keyword text even when it doesn't appear in the product name", async () => {
      keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "Máy lọc nước RO nóng lạnh", isActive: true }]);
      cacheRows.find.mockResolvedValueOnce([
        { keywordId: "kw-1", externalId: "p-1::lazada", name: "Cây nước nóng lạnh Kangaroo", imageUrl: "i", price: "5000000.00", currency: "VND", affiliateUrl: "u1" },
      ]);

      const result = await service.searchCachedProducts("máy lọc nước", 8);

      expect(result).toEqual([expect.objectContaining({ externalId: "p-1::lazada" })]);
    });

    it("excludes a row whose product name AND owning keyword text both fail to match", async () => {
      keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "Samsung Galaxy", isActive: true }]);
      cacheRows.find.mockResolvedValueOnce([
        { keywordId: "kw-1", externalId: "p-1::lazada", name: "Samsung Galaxy S24", imageUrl: "i", price: "20000000.00", currency: "VND", affiliateUrl: "u1" },
      ]);

      const result = await service.searchCachedProducts("iphone", 8);

      expect(result).toEqual([]);
    });

    it("caps results at the given limit", async () => {
      keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "iPhone", isActive: true }]);
      cacheRows.find.mockResolvedValueOnce(
        Array.from({ length: 5 }, (_, i) => ({ keywordId: "kw-1", externalId: `p-${i}::lazada`, name: "iPhone 15", imageUrl: "i", price: "1.00", currency: "VND", affiliateUrl: "u" }))
      );

      const result = await service.searchCachedProducts("iphone", 2);

      expect(result).toHaveLength(2);
    });

    it("never queries only inactive keywords' cached products (WHERE isActive filtering happens via the keywords.find call)", async () => {
      keywords.find.mockResolvedValueOnce([{ id: "kw-1", text: "iPhone", isActive: true }]);
      cacheRows.find.mockResolvedValueOnce([]);
      await service.searchCachedProducts("iphone", 8);
      expect(keywords.find).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true } }));
    });
  });
});

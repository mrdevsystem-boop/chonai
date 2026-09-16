import { ProductKeywordRefreshProcessor } from "./product-keyword-refresh.processor";
import { DiscoveredProductCache } from "../../database/entities/discovered-product-cache.entity";
import { AiSearchKeyword } from "../../database/entities/ai-search-keyword.entity";
import { FakeProductDiscoveryProvider, fakeProduct } from "../testing/fake-product-discovery.provider";
import { PUBLIC_FEATURED_CACHE_KEY } from "../product-discovery.service";

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §K1). Proves the success
 * path (upsert into cache, cache invalidation), the "genuine zero matches"
 * path (UC-09), the "not configured" no-op path (UC-08), and the
 * last-known-good/failure-isolation guarantee (UC-10) — all using
 * `FakeProductDiscoveryProvider`, a test-only double that is NEVER wired
 * into the real `PRODUCT_DISCOVERY_DRIVER` runtime option. No real
 * Accesstrade call is ever made by this suite.
 */
describe("ProductKeywordRefreshProcessor", () => {
  let keywords: any;
  let dataSource: any;
  let provider: FakeProductDiscoveryProvider;
  let cache: any;
  let config: any;
  let trx: any;
  let processor: ProductKeywordRefreshProcessor;

  const keywordId = "kw-1";
  const activeKeyword = { id: keywordId, text: "sua cho be", campaign: "lazada", isActive: true };

  beforeEach(() => {
    keywords = { findOne: jest.fn(async () => activeKeyword) };
    trx = { delete: jest.fn(), insert: jest.fn(), update: jest.fn() };
    dataSource = { transaction: jest.fn(async (cb: any) => cb(trx)) };
    provider = new FakeProductDiscoveryProvider();
    cache = { invalidate: jest.fn() };
    config = { get: jest.fn(() => ({ productsPerKeyword: 4 })) };
    processor = new ProductKeywordRefreshProcessor(keywords, dataSource, provider, cache, config);
  });

  it("does nothing when the keyword no longer exists (deleted after enqueue)", async () => {
    keywords.findOne.mockResolvedValueOnce(null);
    await processor.process({ data: { keywordId } } as any);
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(cache.invalidate).not.toHaveBeenCalled();
  });

  it("does nothing when the keyword was deactivated after enqueue (UC-03/AC2)", async () => {
    keywords.findOne.mockResolvedValueOnce({ ...activeKeyword, isActive: false });
    await processor.process({ data: { keywordId } } as any);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it("UC-08: not configured -> no-op, zero DB writes, zero cache invalidation, never calls searchProducts", async () => {
    provider.setConfigured(false);
    const searchSpy = jest.spyOn(provider, "searchProducts");
    await processor.process({ data: { keywordId } } as any);
    expect(searchSpy).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(cache.invalidate).not.toHaveBeenCalled();
  });

  it("success path: upserts capped products into the cache table, updates the summary, and invalidates the public cache", async () => {
    const products = [fakeProduct({ externalId: "p-1" }), fakeProduct({ externalId: "p-2" })];
    provider.setNextResult(products);
    const searchSpy = jest.spyOn(provider, "searchProducts");

    await processor.process({ data: { keywordId } } as any);

    expect(searchSpy).toHaveBeenCalledWith("sua cho be", "lazada");
    expect(trx.delete).toHaveBeenCalledWith(DiscoveredProductCache, { keywordId });
    expect(trx.insert).toHaveBeenCalledWith(
      DiscoveredProductCache,
      expect.arrayContaining([
        expect.objectContaining({ keywordId, position: 0, externalId: "p-1" }),
        expect.objectContaining({ keywordId, position: 1, externalId: "p-2" }),
      ])
    );
    expect(trx.update).toHaveBeenCalledWith(AiSearchKeyword, { id: keywordId }, expect.objectContaining({ lastResolvedProductCount: 2 }));
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
  });

  it("caps inserted products to productsPerKeyword", async () => {
    config.get.mockReturnValue({ productsPerKeyword: 1 });
    processor = new ProductKeywordRefreshProcessor(keywords, dataSource, provider, cache, config);
    provider.setNextResult([fakeProduct({ externalId: "p-1" }), fakeProduct({ externalId: "p-2" })]);

    await processor.process({ data: { keywordId } } as any);

    expect(trx.insert).toHaveBeenCalledWith(DiscoveredProductCache, [expect.objectContaining({ externalId: "p-1", position: 0 })]);
  });

  it("UC-09: genuine zero matches -> writes lastResolvedProductCount 0 (distinguishable from never-resolved), still invalidates cache", async () => {
    provider.setNextResult([]);

    await processor.process({ data: { keywordId } } as any);

    expect(trx.delete).toHaveBeenCalledWith(DiscoveredProductCache, { keywordId });
    expect(trx.insert).not.toHaveBeenCalled(); // nothing to insert for zero results
    expect(trx.update).toHaveBeenCalledWith(AiSearchKeyword, { id: keywordId }, expect.objectContaining({ lastResolvedProductCount: 0 }));
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
  });

  it("UC-10: vendor throws -> leaves the cache/summary untouched (last-known-good), never crashes the job", async () => {
    provider.setNextResult(new Error("Accesstrade timeout"));

    await expect(processor.process({ data: { keywordId } } as any)).resolves.toBeUndefined();

    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(cache.invalidate).not.toHaveBeenCalled();
  });

  it("UC-10/AC1: one keyword's failure does not affect another keyword's job (no shared state across process() calls)", async () => {
    provider.setNextResult(new Error("Accesstrade timeout"));
    await processor.process({ data: { keywordId: "kw-1" } } as any);

    provider.setNextResult([fakeProduct()]);
    keywords.findOne.mockResolvedValueOnce({ id: "kw-2", text: "may loc nuoc", campaign: "tiki", isActive: true });
    await processor.process({ data: { keywordId: "kw-2" } } as any);

    expect(trx.update).toHaveBeenCalledTimes(1);
    expect(trx.update).toHaveBeenCalledWith(AiSearchKeyword, { id: "kw-2" }, expect.objectContaining({ lastResolvedProductCount: 1 }));
  });
});

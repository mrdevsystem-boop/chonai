import { ProductKeywordRefreshProcessor, filterToDistinctProducts } from "./product-keyword-refresh.processor";
import { DiscoveredProductCache } from "../../database/entities/discovered-product-cache.entity";
import { AiSearchKeyword } from "../../database/entities/ai-search-keyword.entity";
import { FakeProductDiscoveryProvider, fakeProduct } from "../testing/fake-product-discovery.provider";
import { PUBLIC_FEATURED_CACHE_KEY } from "../product-discovery.service";
import * as accesstradeProvider from "../providers/accesstrade.provider";

/**
 * `isAffiliateLinkHealthy` does a real network `fetch` in production — mocked
 * here (default: healthy) so this suite never makes a real HTTP call.
 * `normalize`/`matchesKeyword` are left as the real implementation
 * (`jest.requireActual`) since `filterToDistinctProducts`'s own tests below
 * depend on real Vietnamese-diacritic normalization behavior.
 */
jest.mock("../providers/accesstrade.provider", () => ({
  ...jest.requireActual("../providers/accesstrade.provider"),
  isAffiliateLinkHealthy: jest.fn(async () => true),
}));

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
    (accesstradeProvider.isAffiliateLinkHealthy as jest.Mock).mockClear().mockResolvedValue(true);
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
    const products = [fakeProduct({ externalId: "p-1", imageUrl: "https://example.com/image-1.jpg" }), fakeProduct({ externalId: "p-2", imageUrl: "https://example.com/image-2.jpg" })];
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

  it("Owner finding 2026-09-17: drops trade-in/buyback listings and de-duplicates by image before capping", async () => {
    config.get.mockReturnValue({ productsPerKeyword: 4 });
    processor = new ProductKeywordRefreshProcessor(keywords, dataSource, provider, cache, config);
    provider.setNextResult([
      fakeProduct({ externalId: "buyback-1", name: "S-Buyback iPhone 17 Pro Max cam kết giá thu 15 tháng", imageUrl: "https://cdn/banner_1.png" }),
      fakeProduct({ externalId: "buyback-2", name: "S-Buyback iPhone 17 Pro Max cam kết giá thu 15 tháng", imageUrl: "https://cdn/banner_2.png" }),
      fakeProduct({ externalId: "dup-1", name: "iPhone 15 128GB chính hãng VN/A", imageUrl: "https://cdn/same-image.png" }),
      fakeProduct({ externalId: "dup-2", name: "iPhone 15 256GB chính hãng VN/A", imageUrl: "https://cdn/same-image.png" }),
      fakeProduct({ externalId: "real-1", name: "iPhone 15 Pro Max 512GB chính hãng VN/A", imageUrl: "https://cdn/iphone-15-pro-max.png" }),
    ]);

    await processor.process({ data: { keywordId } } as any);

    // Both "buyback" rows dropped (not a product for sale); "dup-2" dropped
    // (shares an image with "dup-1", kept as the first occurrence); only
    // "dup-1" and "real-1" survive.
    expect(trx.insert).toHaveBeenCalledWith(
      DiscoveredProductCache,
      [expect.objectContaining({ externalId: "dup-1" }), expect.objectContaining({ externalId: "real-1" })]
    );
  });

  it("Owner instruction 2026-09-29: an unhealthy affiliate link clears the cache instead of serving dead links, still checks in every cycle", async () => {
    provider.setNextResult([fakeProduct({ externalId: "dead-1" }), fakeProduct({ externalId: "dead-2", imageUrl: "https://cdn/other.png" })]);
    (accesstradeProvider.isAffiliateLinkHealthy as jest.Mock).mockResolvedValueOnce(false);

    await processor.process({ data: { keywordId } } as any);

    expect(accesstradeProvider.isAffiliateLinkHealthy).toHaveBeenCalledWith(expect.stringContaining("go.isclix.com"));
    expect(trx.insert).not.toHaveBeenCalled();
    expect(trx.update).toHaveBeenCalledWith(AiSearchKeyword, { id: keywordId }, expect.objectContaining({ lastResolvedProductCount: 0 }));
    expect(cache.invalidate).toHaveBeenCalledWith(PUBLIC_FEATURED_CACHE_KEY);
  });

  it("only checks link health once per refresh (first candidate is representative of the whole campaign)", async () => {
    provider.setNextResult([
      fakeProduct({ externalId: "p-1", imageUrl: "https://cdn/1.png" }),
      fakeProduct({ externalId: "p-2", imageUrl: "https://cdn/2.png" }),
      fakeProduct({ externalId: "p-3", imageUrl: "https://cdn/3.png" }),
    ]);

    await processor.process({ data: { keywordId } } as any);

    expect(accesstradeProvider.isAffiliateLinkHealthy).toHaveBeenCalledTimes(1);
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

describe("filterToDistinctProducts", () => {
  it("drops rows matching a trade-in/buyback deny-list term, case- and diacritic-insensitive", () => {
    const result = filterToDistinctProducts([
      fakeProduct({ externalId: "a", name: "Máy thu mua điện thoại cũ giá cao" }),
      fakeProduct({ externalId: "b", name: "THU CŨ ĐỔI MỚI - iPhone 15" }),
      fakeProduct({ externalId: "c", name: "iPhone 15 128GB chính hãng" }),
    ]);
    expect(result.map((p) => p.externalId)).toEqual(["c"]);
  });

  it("keeps only the first occurrence of each distinct imageUrl", () => {
    const result = filterToDistinctProducts([
      fakeProduct({ externalId: "a", imageUrl: "https://cdn/x.png" }),
      fakeProduct({ externalId: "b", imageUrl: "https://cdn/x.png" }),
      fakeProduct({ externalId: "c", imageUrl: "https://cdn/y.png" }),
    ]);
    expect(result.map((p) => p.externalId)).toEqual(["a", "c"]);
  });

  it("passes through an already-distinct, non-buyback list unchanged", () => {
    const input = [fakeProduct({ externalId: "a", imageUrl: "https://cdn/x.png" }), fakeProduct({ externalId: "b", imageUrl: "https://cdn/y.png" })];
    expect(filterToDistinctProducts(input)).toEqual(input);
  });
});

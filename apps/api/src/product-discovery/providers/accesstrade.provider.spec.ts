import { AccesstradeProvider } from "./accesstrade.provider";

function configWith(accesstradeApiKey: string): any {
  return {
    get: jest.fn(() => ({
      accesstradeApiUrl: "https://api.accesstrade.vn",
      accesstradeApiKey,
      maxPagesScanned: 5,
      pageSize: 200,
      productsPerKeyword: 4,
    })),
  };
}

function rowFixture(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    aff_link: "https://go.isclix.com/deep_link/xyz",
    campaign: "lazada",
    discount: 150000,
    discount_amount: 0,
    discount_rate: 0,
    domain: "lazada.vn",
    image: "https://product.hstatic.net/img.jpg",
    name: "Sữa bột trẻ em 900g",
    price: 150000,
    product_id: "1083_1016576030",
    status_discount: 0,
    update_time: "2026-09-01T00:00:00Z",
    url: "https://lazada.vn/raw-product-url",
    ...overrides,
  };
}

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §C1/§K1). Proves the
 * not-configured path is genuinely deterministic and network-free
 * (UC-08/AC1), and that the request construction / pagination / field
 * mapping logic behaves per §C2/§C3 against a mocked `fetch` — no real
 * network call in this suite (the real live call is exercised separately,
 * once, by hand against the real API per the task's verification step).
 */
describe("AccesstradeProvider", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("isConfigured() is false when ACCESSTRADE_API_KEY is blank", () => {
    expect(new AccesstradeProvider(configWith("")).isConfigured()).toBe(false);
  });

  it("isConfigured() is true when ACCESSTRADE_API_KEY is present", () => {
    expect(new AccesstradeProvider(configWith("real-key")).isConfigured()).toBe(true);
  });

  it("searchProducts() resolves [] with ZERO network calls attempted when not configured (UC-08/AC1)", async () => {
    const fetchSpy = jest.fn();
    global.fetch = fetchSpy as any;
    const provider = new AccesstradeProvider(configWith(""));

    const result = await provider.searchProducts("sua cho be", "lazada");

    expect(result).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("never throws when not configured, even under repeated calls", async () => {
    global.fetch = jest.fn() as any;
    const provider = new AccesstradeProvider(configWith(""));
    await expect(provider.searchProducts("a", "lazada")).resolves.toEqual([]);
    await expect(provider.searchProducts("b", "lazada")).resolves.toEqual([]);
  });

  it("requests /v1/datafeeds with campaign/limit/page query params and the Token auth header", async () => {
    const fetchSpy = jest.fn(() => Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [], total: 0 }) }));
    global.fetch = fetchSpy as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    await provider.searchProducts("sua", "lazada");

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.accesstrade.vn/v1/datafeeds?campaign=lazada&limit=200&page=1",
      { headers: { Authorization: "Token real-key" } }
    );
  });

  it("when configured, a network failure THROWS (never returns fabricated/partial data)", async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error("ECONNREFUSED"))) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    await expect(provider.searchProducts("sua cho be", "lazada")).rejects.toThrow(/Accesstrade datafeeds request failed/);
  });

  it("when configured, a non-2xx HTTP response THROWS", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, text: async () => JSON.stringify({}) })) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    await expect(provider.searchProducts("sua cho be", "lazada")).rejects.toThrow(/Accesstrade datafeeds 500/);
  });

  it("maps a matching row into DiscoveredProduct[] with composite externalId and aff_link (never url)", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture()], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(result).toEqual([
      {
        externalId: "1083_1016576030::lazada",
        name: "Sữa bột trẻ em 900g",
        imageUrl: "https://product.hstatic.net/img.jpg",
        price: "150000.00",
        currency: "VND",
        affiliateUrl: "https://go.isclix.com/deep_link/xyz",
      },
    ]);
  });

  it("case-insensitive and Vietnamese-diacritic-insensitive matching: 'sua' matches 'Sữa'", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture({ name: "Sữa bột trẻ em" })], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sua", "lazada");

    expect(result).toHaveLength(1);
  });

  it("excludes a non-matching row", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture({ name: "Máy lọc nước" })], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sua", "lazada");

    expect(result).toEqual([]);
  });

  it("price rule: uses discount when 0 < discount < price", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture({ price: 200000, discount: 150000 })], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(result[0].price).toBe("150000.00");
  });

  it("price rule: falls back to price when discount equals price (no real promotion)", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture({ price: 150000, discount: 150000 })], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(result[0].price).toBe("150000.00");
  });

  it("price rule: falls back to price when discount is 0", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture({ price: 150000, discount: 0 })], total: 1 }) })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(result[0].price).toBe("150000.00");
  });

  it("stops paginating once a page returns fewer rows than the page size (end of feed)", async () => {
    const fetchSpy = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: [rowFixture()], total: 1 }) })
    );
    global.fetch = fetchSpy as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    await provider.searchProducts("sữa", "lazada");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("stops paginating early once enough candidates are collected (overfetch ceiling)", async () => {
    const fullPage = Array.from({ length: 200 }, (_, i) => rowFixture({ product_id: `p-${i}` }));
    const fetchSpy = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: fullPage, total: 1000 }) })
    );
    global.fetch = fetchSpy as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    // productsPerKeyword=4 -> overfetch ceiling 12; a full 200-row matching
    // page on page 1 alone already exceeds it, so no page 2 request is made.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.length).toBeGreaterThanOrEqual(12);
  });

  it("tolerates a bare NaN in the response body (confirmed live for shopee/tgdd, 2026-09-17) instead of throwing SyntaxError", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        text: async () => `{"data":[${JSON.stringify(rowFixture())}],"total":1,"desc":NaN}`,
      })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(result).toHaveLength(1);
  });

  it("still throws on genuinely invalid JSON (not just the known NaN pattern)", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => "{not json at all" })
    ) as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    await expect(provider.searchProducts("sữa", "lazada")).rejects.toThrow(/Accesstrade datafeeds returned invalid JSON/);
  });

  it("never scans more than maxPagesScanned pages", async () => {
    const fullPageNoMatch = Array.from({ length: 200 }, (_, i) => rowFixture({ product_id: `p-${i}`, name: "khong khop" }));
    const fetchSpy = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ data: fullPageNoMatch, total: 1000000 }) })
    );
    global.fetch = fetchSpy as any;
    const provider = new AccesstradeProvider(configWith("real-key"));

    const result = await provider.searchProducts("sữa", "lazada");

    expect(fetchSpy).toHaveBeenCalledTimes(5);
    expect(result).toEqual([]);
  });
});

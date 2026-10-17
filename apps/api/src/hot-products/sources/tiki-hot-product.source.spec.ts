import { mapTikiItem, rankCandidates, TikiHotProductSource, TikiListingItem } from "./tiki-hot-product.source";
import { HotProductCandidate } from "../hot-product-source.port";
import { findHotCategory } from "../hot-categories";

const base = (over: Partial<TikiListingItem> = {}): TikiListingItem => ({
  id: 1,
  name: "Apple iPhone 17 Pro Max",
  brand_name: "Apple",
  price: 33350000,
  list_price: 0,
  original_price: 33350000,
  discount_rate: 0,
  rating_average: 5,
  review_count: 73,
  quantity_sold: { value: 6201 },
  thumbnail_url: "https://salt.tikicdn.com/cache/280x280/ts/product/a.jpg",
  url_path: "apple-iphone-17-pro-max-p1.html?spid=2",
  seller: null,
  inventory_status: "",
  availability: 1,
  ...over,
});

const cand = (over: Partial<HotProductCandidate>): HotProductCandidate => ({
  externalId: "x",
  name: "n",
  brand: null,
  imageUrl: "https://i/x.jpg",
  price: 100,
  listPrice: null,
  discountPercent: null,
  rating: null,
  reviewCount: 0,
  soldCount: null,
  sellerName: null,
  productUrl: "https://tiki.vn/x.html",
  ...over,
});

describe("mapTikiItem", () => {
  it("maps a normal item and builds the canonical (non-affiliate) tiki.vn URL", () => {
    const c = mapTikiItem(base());
    expect(c).toMatchObject({
      externalId: "1",
      name: "Apple iPhone 17 Pro Max",
      brand: "Apple",
      price: 33350000,
      soldCount: 6201,
      rating: 5,
      reviewCount: 73,
      productUrl: "https://tiki.vn/apple-iphone-17-pro-max-p1.html?spid=2",
    });
  });

  it("treats list_price 0 and original_price == price as 'unknown' -> listPrice null (never a fabricated price)", () => {
    expect(mapTikiItem(base({ list_price: 0, original_price: 33350000 }))?.listPrice).toBeNull();
    expect(mapTikiItem(base({ list_price: 0, original_price: 0 }))?.listPrice).toBeNull();
  });

  it("falls back to original_price when list_price is 0 but the item is really discounted; keeps Tiki's own discount_rate", () => {
    const c = mapTikiItem(base({ price: 1080000, list_price: 0, original_price: 2489000, discount_rate: 57 }));
    expect(c?.listPrice).toBe(2489000);
    expect(c?.discountPercent).toBe(57);
  });

  it("uses list_price when it is a real, higher price", () => {
    expect(mapTikiItem(base({ price: 100, list_price: 150, original_price: 0 }))?.listPrice).toBe(150);
  });

  it("missing / null quantity_sold -> soldCount null (not 0)", () => {
    expect(mapTikiItem(base({ quantity_sold: null }))?.soldCount).toBeNull();
    expect(mapTikiItem(base({ quantity_sold: {} }))?.soldCount).toBeNull();
    expect(mapTikiItem(base({ quantity_sold: { value: null } }))?.soldCount).toBeNull();
    const noKey = base();
    delete noKey.quantity_sold;
    expect(mapTikiItem(noKey)?.soldCount).toBeNull();
  });

  it("rating 0 (no reviews) -> null; discount_rate 0 -> null", () => {
    const c = mapTikiItem(base({ rating_average: 0, review_count: 0, discount_rate: 0 }));
    expect(c?.rating).toBeNull();
    expect(c?.discountPercent).toBeNull();
    expect(c?.reviewCount).toBe(0);
  });

  it("seller null -> sellerName null (never invented)", () => {
    expect(mapTikiItem(base({ seller: null }))?.sellerName).toBeNull();
    expect(mapTikiItem(base({ seller: { name: " Shop A " } }))?.sellerName).toBe("Shop A");
  });

  it("drops items that are not purchasable or lack the data to be shown truthfully", () => {
    expect(mapTikiItem(base({ availability: 0 }))).toBeNull();
    expect(mapTikiItem(base({ inventory_status: "out_of_stock" }))).toBeNull();
    expect(mapTikiItem(base({ price: 0 }))).toBeNull();
    expect(mapTikiItem(base({ thumbnail_url: "" }))).toBeNull();
    expect(mapTikiItem(base({ thumbnail_url: "javascript:alert(1)" }))).toBeNull();
    expect(mapTikiItem(base({ url_path: undefined }))).toBeNull();
    expect(mapTikiItem(base({ name: "" }))).toBeNull();
    expect(mapTikiItem(base({ id: undefined }))).toBeNull();
  });
});

describe("rankCandidates", () => {
  it("ranks by sold desc, null counts as 0", () => {
    const ranked = rankCandidates([cand({ externalId: "a", soldCount: null }), cand({ externalId: "b", soldCount: 50 }), cand({ externalId: "c", soldCount: 5 }), cand({ externalId: "d", soldCount: 0 })]);
    expect(ranked.map((r) => r.externalId).slice(0, 2)).toEqual(["b", "c"]);
  });

  it("tie-breaks on rating x review_count desc, then price asc", () => {
    const ranked = rankCandidates([
      cand({ externalId: "low", soldCount: 10, rating: 4, reviewCount: 2 }),
      cand({ externalId: "high", soldCount: 10, rating: 5, reviewCount: 100 }),
      cand({ externalId: "cheap", soldCount: 10, rating: 4, reviewCount: 2, price: 50 }),
    ]);
    expect(ranked.map((r) => r.externalId)).toEqual(["high", "cheap", "low"]);
  });

  it("does not mutate its input", () => {
    const input = [cand({ externalId: "a", soldCount: 1 }), cand({ externalId: "b", soldCount: 2 })];
    rankCandidates(input);
    expect(input.map((i) => i.externalId)).toEqual(["a", "b"]);
  });
});

describe("TikiHotProductSource.fetchHot", () => {
  const category = findHotCategory("dien-thoai")!;
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  function mockFetch(pages: unknown[] | ((url: string) => Response)) {
    const calls: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      calls.push(String(url));
      if (typeof pages === "function") return pages(String(url));
      const page = Number(new URL(String(url)).searchParams.get("page"));
      return new Response(JSON.stringify({ data: pages[page - 1] ?? [] }), { status: 200 });
    }) as unknown as typeof fetch;
    return calls;
  }

  it("requests sort=default (NOT top_seller), 2 pages of 40, with the category's Tiki id", async () => {
    const calls = mockFetch([[base({ id: 1 })], [base({ id: 2, thumbnail_url: "https://x/2.jpg" })]]);
    await new TikiHotProductSource().fetchHot(category, 20);
    expect(calls).toHaveLength(2);
    for (const c of calls) {
      expect(c).toContain("sort=default");
      expect(c).not.toContain("top_seller");
      expect(c).toContain("limit=40");
      expect(c).toContain("category=1789");
    }
  });

  it("drops off-topic items per the category's excludeNamePattern (desk phones under Điện thoại, monitors/Mac mini under Laptop)", async () => {
    mockFetch([[base({ id: 1, name: "Điện thoại bàn Panasonic KX-TS500", quantity_sold: { value: 900 }, thumbnail_url: "https://x/1.jpg" }), base({ id: 2, name: "Điện thoại Oppo A5x", quantity_sold: { value: 5 }, thumbnail_url: "https://x/2.jpg" }), base({ id: 3, name: "Máy tính bảng iPad Gen 11", quantity_sold: { value: 4 }, thumbnail_url: "https://x/3.jpg" })]]);
    const phones = await new TikiHotProductSource().fetchHot(category, 20);
    expect(phones.map((p) => p.externalId)).toEqual(["2", "3"]);

    mockFetch([[base({ id: 1, name: "Màn hình LG 32MP60G-B", thumbnail_url: "https://x/1.jpg" }), base({ id: 2, name: "Mac Mini 2024 M4", thumbnail_url: "https://x/2.jpg" }), base({ id: 3, name: "Laptop HP ProBook 440", thumbnail_url: "https://x/3.jpg" })]]);
    const laptops = await new TikiHotProductSource().fetchHot(findHotCategory("laptop")!, 20);
    expect(laptops.map((p) => p.externalId)).toEqual(["3"]);
  });

  it("ranks across pages by sold, dedupes by image, and caps to the limit", async () => {
    mockFetch([
      [base({ id: 1, quantity_sold: { value: 10 }, thumbnail_url: "https://x/1.jpg?v=1" }), base({ id: 2, quantity_sold: { value: 500 }, thumbnail_url: "https://x/2.jpg" })],
      [base({ id: 3, quantity_sold: { value: 20 }, thumbnail_url: "https://x/1.jpg?v=2" }), base({ id: 4, quantity_sold: null, thumbnail_url: "https://x/4.jpg" })],
    ]);
    const out = await new TikiHotProductSource().fetchHot(category, 2);
    expect(out.map((o) => o.externalId)).toEqual(["2", "3"]); // id 1 deduped (same image as 3, 3 sells more); capped at 2
  });

  it("throws on an HTTP error (caller keeps last-known-good)", async () => {
    mockFetch(() => new Response("nope", { status: 500 }));
    await expect(new TikiHotProductSource().fetchHot(category, 20)).rejects.toThrow(/HTTP 500/);
  });

  it("throws on invalid JSON / missing data[]", async () => {
    mockFetch(() => new Response("<html>", { status: 200 }));
    await expect(new TikiHotProductSource().fetchHot(category, 20)).rejects.toThrow(/invalid JSON/);
    mockFetch(() => new Response(JSON.stringify({ nope: 1 }), { status: 200 }));
    await expect(new TikiHotProductSource().fetchHot(category, 20)).rejects.toThrow(/no data/);
  });

  it("throws (rather than returning []) when nothing usable survives filtering", async () => {
    mockFetch([[base({ availability: 0 })], []]);
    await expect(new TikiHotProductSource().fetchHot(category, 20)).rejects.toThrow(/no usable products/);
  });

  it("propagates a network failure", async () => {
    global.fetch = jest.fn(async () => {
      throw new Error("ECONNRESET");
    }) as unknown as typeof fetch;
    await expect(new TikiHotProductSource().fetchHot(category, 20)).rejects.toThrow("ECONNRESET");
  });
});

describe("mapTikiItem — HTML entities in Tiki text", () => {
  it("decodes literal entities in name and brand (Tiki returns e.g. 'Lock&amp;Lock')", () => {
    const out = mapTikiItem(base({ name: "Hộp Lock&amp;Lock 500ml", brand_name: "Lock&amp;Lock" }));
    expect(out?.name).toBe("Hộp Lock&Lock 500ml");
    expect(out?.brand).toBe("Lock&Lock");
  });
});

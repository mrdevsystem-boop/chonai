import { cleanStoreTitle, decodeHtmlEntities, parsePrice, parseProductPage } from "./product-page-parser";

describe("parsePrice", () => {
  it.each([
    ["1299000", 1299000],
    ["1299000.00", 1299000],
    ["1.299.000", 1299000],
    ["1,299,000", 1299000],
    ["1.299.000,50", 1299000.5],
    ["1,299,000.50", 1299000.5],
    ["12.50", 12.5],
    ["1.299", 1299],
    ["₫ 249.000", 249000],
    [249000, 249000],
  ])("%j -> %j", (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });
  it.each([["abc"], [""], ["0"], [0], [-5], [null], [undefined], [NaN]])("%j -> null", (input) => {
    expect(parsePrice(input)).toBeNull();
  });
});

describe("decodeHtmlEntities", () => {
  it("decodes named, decimal and hex entities", () => {
    expect(decodeHtmlEntities("A &amp; B &quot;c&quot; &#39;d&#39; &#x1F600; &unknown;")).toBe(`A & B "c" 'd' \u{1F600} &unknown;`);
  });
});

describe("parseProductPage", () => {
  it("reads OpenGraph + product meta tags and resolves a relative og:image", () => {
    const html = `<html><head>
      <title>Fallback title</title>
      <meta property="og:title" content="Tai nghe Sony &amp; hộp">
      <meta property="og:image" content="/img/a.jpg">
      <meta property="product:price:amount" content="1.299.000">
      <meta property="product:price:currency" content="VND">
      <meta property="og:site_name" content="Shopee">
      <meta property="product:brand" content="Sony">
    </head></html>`;
    expect(parseProductPage(html, "https://shopee.vn/p/1")).toEqual({
      name: "Tai nghe Sony & hộp",
      imageUrl: "https://shopee.vn/img/a.jpg",
      price: 1299000,
      currency: "VND",
      brand: "Sony",
      siteName: "Shopee",
    });
  });

  it("falls back to og:price:amount, then JSON-LD Product (incl. @graph and offers[])", () => {
    const html = `<head><script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[{"@type":"WebSite"},{"@type":["Product"],"name":"Nồi chiên","image":["https://c.example.com/n.jpg"],"brand":{"@type":"Brand","name":"Lock&Lock"},"offers":[{"@type":"Offer","price":"2490000","priceCurrency":"VND"}]}]}
    </script></head>`;
    const r = parseProductPage(html, "https://example.com/x");
    expect(r).toMatchObject({ name: "Nồi chiên", imageUrl: "https://c.example.com/n.jpg", price: 2490000, currency: "VND", brand: "Lock&Lock" });
    expect(parseProductPage('<meta property="og:price:amount" content="500000">', "https://e.com/").price).toBe(500000);
  });

  it("uses <title> when nothing else names the product", () => {
    expect(parseProductPage("<html><head><title> Chỉ có title </title></head></html>", "https://e.com/").name).toBe("Chỉ có title");
  });

  it("a sparse / bot-blocked page yields all nulls (every field optional), never throws", () => {
    expect(parseProductPage("<html><body>Access denied</body></html>", "https://e.com/")).toEqual({ name: null, imageUrl: null, price: null, currency: null, brand: null, siteName: null });
    expect(parseProductPage("", "https://e.com/").name).toBeNull();
  });

  it("ignores malformed JSON-LD and non-http image schemes", () => {
    const html = `<script type="application/ld+json">{not json</script><meta property="og:image" content="javascript:alert(1)"><meta property="og:title" content="T">`;
    const r = parseProductPage(html, "https://e.com/");
    expect(r.name).toBe("T");
    expect(r.imageUrl).toBeNull();
  });

  it("matches meta attributes in any order and quote style", () => {
    const r = parseProductPage(`<meta content='Giày' property='og:title'><meta content=https://e.com/i.png property=og:image>`, "https://e.com/");
    expect(r).toMatchObject({ name: "Giày", imageUrl: "https://e.com/i.png" });
  });
});

describe("cleanStoreTitle", () => {
  it("strips Tiki's 'Mua … tại Tiki Trading' boilerplate", () => {
    expect(cleanStoreTitle("Mua Apple iPhone 17 Pro Max - Cam Vũ Trụ - 256GB tại Tiki Trading")).toBe("Apple iPhone 17 Pro Max - Cam Vũ Trụ - 256GB");
    expect(cleanStoreTitle("Mua Sách IELTS tại Tiki")).toBe("Sách IELTS");
  });
  it("leaves a name that only starts with 'Mua' (or only ends with the suffix) untouched", () => {
    expect(cleanStoreTitle("Mua Bán Nhà Đất Hà Nội")).toBe("Mua Bán Nhà Đất Hà Nội");
    expect(cleanStoreTitle("Áo thun tại Tiki")).toBe("Áo thun tại Tiki");
  });
});

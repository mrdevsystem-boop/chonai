import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { HotProductListQueryDto } from "./hot-product-list-query.dto";
import { AdminHotProductListQueryDto } from "./admin-hot-product-list-query.dto";
import { CreateHotProductDto } from "./create-hot-product.dto";
import { UpdateHotProductDto } from "./update-hot-product.dto";
import { PreviewUrlDto } from "./preview-url.dto";

async function check<T extends object>(cls: new () => T, plain: Record<string, unknown>) {
  const inst = plainToInstance(cls, plain);
  const errors = await validate(inst as object, { whitelist: true });
  return { inst, messages: errors.flatMap((e) => Object.values(e.constraints ?? {})), ok: errors.length === 0 };
}

const validCreate = { name: "Tai nghe", imageUrl: "https://i.example.com/a.jpg", price: 100000, categorySlug: "thiet-bi-so", productUrl: "https://shop.example.com/a" };

describe("HotProductListQueryDto (public)", () => {
  it("accepts a valid category/sort/limit", async () => {
    const r = await check(HotProductListQueryDto, { category: "dien-thoai", sort: "discount", limit: "30" });
    expect(r.ok).toBe(true);
    expect(r.inst.limit).toBe(30); // string -> number
  });
  it("unknown category -> Vietnamese error (controller turns it into 400)", async () => {
    const r = await check(HotProductListQueryDto, { category: "xe-hoi" });
    expect(r.ok).toBe(false);
    expect(r.messages).toContain("Danh mục không hợp lệ");
  });
  it("rejects bad sort and out-of-range / non-integer limit", async () => {
    expect((await check(HotProductListQueryDto, { category: "laptop", sort: "random" })).ok).toBe(false);
    expect((await check(HotProductListQueryDto, { category: "laptop", limit: "61" })).ok).toBe(false);
    expect((await check(HotProductListQueryDto, { category: "laptop", limit: "0" })).ok).toBe(false);
    expect((await check(HotProductListQueryDto, { category: "laptop", limit: "abc" })).ok).toBe(false);
  });
  it("ids: comma-separated uuids, max 4, each a uuid", async () => {
    const u = (n: number) => `11111111-1111-4111-8111-11111111111${n}`;
    const ok = await check(HotProductListQueryDto, { ids: `${u(1)},${u(2)}, ${u(3)}` });
    expect(ok.ok).toBe(true);
    expect(ok.inst.ids).toEqual([u(1), u(2), u(3)]);
    expect((await check(HotProductListQueryDto, { ids: [1, 2, 3, 4, 5].map(u).join(",") })).messages).toContain("Chỉ so sánh tối đa 4 sản phẩm");
    expect((await check(HotProductListQueryDto, { ids: "not-a-uuid" })).messages).toContain("Mã sản phẩm không hợp lệ");
  });
});

describe("AdminHotProductListQueryDto", () => {
  it("parses includeHidden=true/false strings and validates category", async () => {
    expect((await check(AdminHotProductListQueryDto, { includeHidden: "true", category: "laptop" })).inst.includeHidden).toBe(true);
    expect((await check(AdminHotProductListQueryDto, { includeHidden: "false" })).inst.includeHidden).toBe(false);
    expect((await check(AdminHotProductListQueryDto, { includeHidden: "yes" })).ok).toBe(false);
    expect((await check(AdminHotProductListQueryDto, { category: "nope" })).ok).toBe(false);
  });
});

describe("affiliate override / URL fields are http(s) only (XSS + SSRF-adjacent gate)", () => {
  it.each(["javascript:alert(1)", "data:text/html,<script>1</script>", "file:///etc/passwd", "ftp://x.example.com/a", "//evil.example.com", "not a url", "https://"])("PATCH rejects override %j", async (bad) => {
    const r = await check(UpdateHotProductDto, { affiliateUrlOverride: bad });
    expect(r.ok).toBe(false);
    expect(r.messages).toContain("Link affiliate phải là đường dẫn http(s) hợp lệ");
  });
  it("PATCH accepts https/http override, and null or empty string clears it", async () => {
    expect((await check(UpdateHotProductDto, { affiliateUrlOverride: "https://go.isclix.com/deep_link/1?url=https%3A%2F%2Ftiki.vn%2Fx" })).ok).toBe(true);
    expect((await check(UpdateHotProductDto, { affiliateUrlOverride: "http://aff.example.com/x" })).ok).toBe(true);
    const cleared = await check(UpdateHotProductDto, { affiliateUrlOverride: null });
    expect(cleared.ok).toBe(true);
    expect(cleared.inst.affiliateUrlOverride).toBeNull();
    const empty = await check(UpdateHotProductDto, { affiliateUrlOverride: "   " });
    expect(empty.ok).toBe(true);
    expect(empty.inst.affiliateUrlOverride).toBeNull();
  });
  it("PATCH accepts a flags-only body and rejects non-boolean flags", async () => {
    expect((await check(UpdateHotProductDto, { isHidden: true, isPinned: false })).ok).toBe(true);
    expect((await check(UpdateHotProductDto, { isHidden: "true" })).ok).toBe(false);
  });
  it("overlong override rejected", async () => {
    expect((await check(UpdateHotProductDto, { affiliateUrlOverride: `https://a.example.com/${"x".repeat(2100)}` })).ok).toBe(false);
  });
});

describe("CreateHotProductDto", () => {
  it("accepts the minimal valid payload and the full payload", async () => {
    expect((await check(CreateHotProductDto, validCreate)).ok).toBe(true);
    expect(
      (await check(CreateHotProductDto, { ...validCreate, listPrice: 150000, brand: "Sony", sellerName: "Shop A", rating: 4.5, reviewCount: 10, soldCount: 99, affiliateUrlOverride: "https://aff.example.com/x" })).ok
    ).toBe(true);
  });
  it("rejects unknown category, bad urls, non-positive price, bad rating, negative counts — all with Vietnamese messages", async () => {
    const r = await check(CreateHotProductDto, { name: "", imageUrl: "javascript:1", price: 0, categorySlug: "xe-hoi", productUrl: "ftp://x.example.com", rating: 6, reviewCount: -1, soldCount: 1.5 });
    expect(r.ok).toBe(false);
    for (const m of r.messages) expect(m).toMatch(/phải|không|tối|từ|quá|lớn|nguyên/i); // Vietnamese (no raw English default messages)
    expect(r.messages).toEqual(
      expect.arrayContaining(["Tên sản phẩm không được để trống", "Link ảnh phải là đường dẫn http(s) hợp lệ", "Giá bán phải lớn hơn 0", "Danh mục không hợp lệ", "Link sản phẩm phải là đường dẫn http(s) hợp lệ", "Điểm đánh giá từ 0 đến 5", "Số đánh giá không được âm", "Số lượt bán phải là số nguyên"])
    );
  });
  it("empty-string optional fields become null", async () => {
    const r = await check(CreateHotProductDto, { ...validCreate, brand: "", sellerName: " ", affiliateUrlOverride: "" });
    expect(r.ok).toBe(true);
    expect(r.inst.brand).toBeNull();
    expect(r.inst.sellerName).toBeNull();
    expect(r.inst.affiliateUrlOverride).toBeNull();
  });
});

describe("PreviewUrlDto", () => {
  it("requires a non-empty string (SSRF validation happens in assertSafeHttpUrl, not here)", async () => {
    expect((await check(PreviewUrlDto, { url: "http://127.0.0.1" })).ok).toBe(true);
    expect((await check(PreviewUrlDto, { url: "   " })).messages).toContain("Vui lòng nhập đường dẫn sản phẩm");
    expect((await check(PreviewUrlDto, {})).ok).toBe(false);
  });
});

describe("UpdateHotProductDto explicit null (Tester finding)", () => {
  it.each(["name", "imageUrl", "productUrl", "categorySlug", "price", "reviewCount", "isHidden", "isPinned"])("rejects null for non-nullable %s (400, not a DB NOT NULL 500)", async (field) => {
    const r = await check(UpdateHotProductDto, { [field]: null });
    expect(r.ok).toBe(false);
  });
  it("still allows omitting fields and clearing nullable ones", async () => {
    expect((await check(UpdateHotProductDto, {})).ok).toBe(true);
    expect((await check(UpdateHotProductDto, { affiliateUrlOverride: null, brand: null, listPrice: null })).ok).toBe(true);
  });
});

import { resolveHotLink, wrapDeepLink } from "./hot-link.util";

const BASE = "https://go.isclix.com/deep_link/123";
const tiki = { source: "tiki" as const, productUrl: "https://tiki.vn/a-p1.html?spid=2", affiliateUrlOverride: null };

describe("resolveHotLink (effective link, computed at read time)", () => {
  it("override wins over everything, even when the wrapped link is unhealthy and no base is configured", () => {
    const row = { ...tiki, affiliateUrlOverride: "https://aff.example.com/x" };
    expect(resolveHotLink(row, { deeplinkBase: BASE, affiliateHealthy: true })).toEqual({ url: "https://aff.example.com/x", linkType: "affiliate" });
    expect(resolveHotLink(row, { deeplinkBase: BASE, affiliateHealthy: false })).toEqual({ url: "https://aff.example.com/x", linkType: "affiliate" });
    expect(resolveHotLink(row, { deeplinkBase: "", affiliateHealthy: false })).toEqual({ url: "https://aff.example.com/x", linkType: "affiliate" });
  });

  it("wraps a tiki URL with the encoded product URL when the base is set and healthy", () => {
    const r = resolveHotLink(tiki, { deeplinkBase: BASE, affiliateHealthy: true });
    expect(r.linkType).toBe("affiliate");
    expect(r.url).toBe(`${BASE}?url=${encodeURIComponent(tiki.productUrl)}`);
    expect(r.url).toBe(wrapDeepLink(BASE, tiki.productUrl));
  });

  it("empty base -> direct product URL", () => {
    expect(resolveHotLink(tiki, { deeplinkBase: "", affiliateHealthy: true })).toEqual({ url: tiki.productUrl, linkType: "direct" });
  });

  it("unhealthy wrapped link -> falls back to the direct URL (never ship a dead aff link)", () => {
    expect(resolveHotLink(tiki, { deeplinkBase: BASE, affiliateHealthy: false })).toEqual({ url: tiki.productUrl, linkType: "direct" });
  });

  it("manual rows are never auto-wrapped (non-Tiki merchants are not covered by our campaign)", () => {
    const manual = { source: "manual" as const, productUrl: "https://shopee.vn/p", affiliateUrlOverride: null };
    expect(resolveHotLink(manual, { deeplinkBase: BASE, affiliateHealthy: true })).toEqual({ url: manual.productUrl, linkType: "direct" });
  });

  it("an empty-string override is treated as no override", () => {
    expect(resolveHotLink({ ...tiki, affiliateUrlOverride: "" }, { deeplinkBase: "", affiliateHealthy: true }).linkType).toBe("direct");
  });
});

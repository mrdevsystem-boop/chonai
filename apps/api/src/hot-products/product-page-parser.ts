/**
 * Feature: hot-products (ARCHITECTURE.md "preview-url"). Best-effort
 * OpenGraph / JSON-LD extraction from an already-fetched HTML string. Pure
 * (no I/O) so it is fully unit-testable. EVERY field is optional — a
 * bot-blocked or sparse page simply yields little/nothing and the Admin
 * form falls back to manual entry (expected, not a bug).
 *
 * Deliberately regex-based, not a full HTML parser: we only need <meta>,
 * <title> and <script type="application/ld+json"> from the document head,
 * and adding an HTML-parser dependency for that is not warranted.
 */

export interface ProductPagePreview {
  name: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  brand: string | null;
  siteName: string | null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/**
 * Tiki page titles are "Mua <product> tại Tiki Trading" — storefront
 * boilerplate, not the product name. Stripped only when BOTH the leading
 * "Mua " and the trailing "tại Tiki[ Trading]" are present, so a legitimate
 * name that merely starts with "Mua" is left alone.
 */
export function cleanStoreTitle(title: string): string {
  const m = /^Mua\s+(.+?)\s+tại\s+Tiki(?:\s+Trading)?\s*$/i.exec(title.trim());
  return m ? m[1].trim() : title;
}

export function decodeHtmlEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === "#") {
      const code = body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return m;
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    return ENTITIES[body.toLowerCase()] ?? m;
  });
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag)) !== null) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function collectMeta(html: string): Map<string, string> {
  const meta = new Map<string, string>();
  const re = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const a = parseAttributes(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop ?? "").toLowerCase();
    const content = a.content;
    if (key && content && !meta.has(key)) meta.set(key, content.trim());
  }
  return meta;
}

/** Vietnamese/EN price strings -> number. "1299000", "1299000.00", "1.299.000", "1,299,000", "1.299.000,50". Null if not clearly a number. */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  if (typeof raw !== "string") return null;
  let s = raw.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    // the later separator is the decimal one
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? "." : ",";
    const parts = s.split(sep);
    // "1.299.000" / "1,299" with 3-digit groups = thousands separators; otherwise a decimal point
    const groupedThousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && parts[0] !== "0");
    s = groupedThousands ? parts.join("") : parts.join(".");
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function stringOf(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return stringOf(o.name) ?? stringOf(o.url) ?? stringOf(o["@id"]);
  }
  return null;
}

/** Flatten JSON-LD: arrays, {"@graph": [...]} wrappers. */
function flattenJsonLd(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) {
    node.forEach((n) => flattenJsonLd(n, out));
  } else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    out.push(o);
    if (o["@graph"]) flattenJsonLd(o["@graph"], out);
  }
  return out;
}

function findJsonLdProduct(html: string): Record<string, unknown> | null {
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      const nodes = flattenJsonLd(JSON.parse(m[1].trim()));
      const product = nodes.find((n) => asArray(n["@type"] as string | string[] | undefined).some((t) => String(t).toLowerCase() === "product"));
      if (product) return product;
    } catch {
      // malformed JSON-LD block — ignore, try the next one
    }
  }
  return null;
}

function absoluteHttpUrl(raw: string | null, base: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseProductPage(html: string, pageUrl: string): ProductPagePreview {
  const meta = collectMeta(html);
  const product = findJsonLdProduct(html);

  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawName = meta.get("og:title") ?? meta.get("twitter:title") ?? (product ? stringOf(product.name) : null) ?? (titleTag ? decodeHtmlEntities(titleTag[1]).trim() : null) ?? null;
  const name = rawName ? cleanStoreTitle(rawName) : null;

  const ldImage = product ? stringOf(asArray(product.image as unknown)[0]) : null;
  const imageUrl = absoluteHttpUrl(meta.get("og:image") ?? meta.get("og:image:url") ?? meta.get("twitter:image") ?? ldImage, pageUrl);

  const offers = product ? asArray(product.offers as unknown)[0] : undefined;
  const offerObj = offers && typeof offers === "object" ? (offers as Record<string, unknown>) : undefined;
  const price =
    parsePrice(meta.get("product:price:amount")) ??
    parsePrice(meta.get("og:price:amount")) ??
    parsePrice(offerObj?.price) ??
    parsePrice(offerObj?.lowPrice) ??
    null;
  const currency = meta.get("product:price:currency") ?? meta.get("og:price:currency") ?? (offerObj ? stringOf(offerObj.priceCurrency) : null) ?? null;

  const brand = meta.get("product:brand") ?? (product ? stringOf(product.brand) : null) ?? null;
  const siteName = meta.get("og:site_name") ?? null;

  const clip = (s: string | null, max: number) => (s ? s.slice(0, max) : null);
  return {
    name: clip(name, 300),
    imageUrl,
    price,
    currency: clip(currency, 8),
    brand: clip(brand, 120),
    siteName: clip(siteName, 120),
  };
}

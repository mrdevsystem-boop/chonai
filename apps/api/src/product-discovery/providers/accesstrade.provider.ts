import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppConfig } from "../../config/configuration";
import { DiscoveredProduct, ProductDiscoveryPort } from "../product-discovery.port";

/** `GET /v1/datafeeds` response row — confirmed live shape (ARCHITECTURE.md §C1/§C3). */
interface AccesstradeRow {
  aff_link: string;
  campaign: string;
  discount: number;
  discount_amount: number;
  discount_rate: number;
  domain: string;
  image: string;
  name: string;
  price: number;
  product_id: string;
  status_discount: number;
  update_time: string;
  url: string;
  // + cate, desc, merchant, promotion, shop_id, shop_name, sku (present, unused)
}

interface AccesstradeDatafeedsResponse {
  data: AccesstradeRow[];
  total: number;
}

/**
 * Vietnamese-diacritic-insensitive, case-insensitive substring match
 * (ARCHITECTURE.md §C2) — e.g. "sua" should still match "sữa". Exported
 * (feature: ai-product-search, ARCHITECTURE.md Decision 1) so
 * `ProductDiscoveryService.searchCachedProducts` reuses this exact matcher
 * instead of a second implementation.
 */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function matchesKeyword(name: string, keyword: string): boolean {
  return normalize(name).includes(normalize(keyword));
}

/**
 * Owner finding, 2026-09-29 (live-reproduced): a whole Accesstrade campaign's
 * `aff_link` can go dead at Accesstrade's OWN redirect layer
 * (`go.isclix.com`) while the real merchant page it points to is perfectly
 * fine — confirmed live: every `cellphones_cps` product's link 500'd at the
 * very first hop, while `dmx`/`shopee`/`tikivn` links all returned a normal
 * 302 there. Deliberately checks ONLY that first hop, with
 * `redirect: "manual"` — following redirects through to the real merchant
 * page was tried first and rejected: merchant sites (confirmed live for
 * dienmayxanh.com) return their own bot-detection error codes to a
 * server-side fetch even for a genuinely healthy link, which would make
 * this check produce false positives and hide perfectly good products.
 * Checking only Accesstrade's own first response avoids that entirely — a
 * 3xx there means Accesstrade itself is passing the click through
 * correctly, which is the only thing actually within this vendor
 * relationship's control to detect.
 *
 * Owner's explicit instruction: "nếu thấy lỗi nhà cung cấp thì bỏ ra,
 * không theo nhà cung cấp đó nữa" (if you see a vendor error, drop it,
 * don't keep using that vendor) — this check re-runs on every refresh
 * cycle, so a campaign that recovers on Accesstrade's side is picked back
 * up automatically on the next cycle; nothing is permanently blacklisted.
 */
export async function isAffiliateLinkHealthy(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36" },
    });
    return res.status >= 300 && res.status < 400;
  } catch {
    // Network/timeout failure on the health check itself is treated as
    // unhealthy — same fail-safe direction as every other vendor-failure
    // path in this provider (never assume good on an inconclusive check).
    return false;
  }
}

/**
 * Some Accesstrade merchants (confirmed live for "shopee"/"tgdd", 2026-09-17)
 * emit a bare `NaN` as a numeric field's value (e.g. `"desc": NaN`) — valid
 * JS, invalid JSON, so `Response.json()` throws `SyntaxError` and the whole
 * page's real, otherwise-usable rows are lost. Read as text and normalize
 * only that exact malformed pattern (a `NaN`/`Infinity`/`-Infinity` token
 * immediately after a colon) to `null` before parsing — never touches
 * legitimate numbers or string content that merely contains the substring
 * "NaN". If the body is malformed for some other reason, the original
 * SyntaxError still surfaces (re-thrown with page/campaign context), per
 * this provider's own never-swallow-a-failure contract.
 */
function parseDatafeedsResponse(text: string, campaign: string, page: number): AccesstradeDatafeedsResponse {
  try {
    return JSON.parse(text) as AccesstradeDatafeedsResponse;
  } catch (err) {
    try {
      return JSON.parse(text.replace(/:(\s*)(-?Infinity|NaN)(\s*[,}\]])/g, ":$1null$3")) as AccesstradeDatafeedsResponse;
    } catch {
      throw new Error(
        `Accesstrade datafeeds returned invalid JSON (campaign=${campaign}, page=${page}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}

/**
 * Price rule (ARCHITECTURE.md §C3): `discount` if it is non-zero and less
 * than `price`, else `price` — self-verifying from the two numbers already in
 * hand, degrades safely if `status_discount` is unreliable for some merchant.
 */
function mapRow(row: AccesstradeRow, campaign: string): DiscoveredProduct {
  const displayPrice = row.discount > 0 && row.discount < row.price ? row.discount : row.price;
  return {
    externalId: `${row.product_id}::${campaign}`,
    name: row.name,
    imageUrl: row.image,
    price: displayPrice.toFixed(2),
    currency: "VND",
    // NEVER row.url — see ARCHITECTURE.md §C3/§J: `url` is the raw,
    // non-attributed merchant link; `aff_link` is Accesstrade's own
    // trackable redirect (the single most consequential field-mapping rule
    // in this design).
    affiliateUrl: row.aff_link,
  };
}

/**
 * Feature: ai-product-keywords (ARCHITECTURE.md §C1). The real
 * `ProductDiscoveryPort` implementation for Accesstrade Pub2
 * (https://api.accesstrade.vn), selected via `PRODUCT_DISCOVERY_DRIVER`
 * (default "accesstrade") in `ProductDiscoveryModule`'s `useFactory`
 * provider. "accesstrade selected, credentials absent" must NEVER throw or
 * prevent the app from booting/serving — that is this feature's expected,
 * long-lived normal starting state (UC-08), entirely `isConfigured()`'s own
 * concern.
 *
 * Request shape confirmed live this session (ARCHITECTURE.md §C1): base URL
 * https://api.accesstrade.vn (NOT pub2.accesstrade.vn — that host is only
 * the publisher dashboard SPA), `Authorization: Token <key>` header, `GET
 * /v1/datafeeds`. Accesstrade has NO server-side free-text search — `name`/
 * `keyword`/`q`/`search`/`product_name` were each tested live and all five
 * were silently ignored — so this provider performs a bounded, best-effort
 * local scan: fetch up to `maxPagesScanned` pages of `pageSize` products for
 * the given `campaign`, client-side case-insensitive + diacritic-insensitive
 * substring-matching each row's `name` against `keyword`, stopping early once
 * enough candidates are collected or the campaign's feed is exhausted
 * (ARCHITECTURE.md §C2). This is a disclosed limitation, not a defect — a
 * real matching product outside the scanned window will not be found.
 */
@Injectable()
export class AccesstradeProvider implements ProductDiscoveryPort {
  private readonly logger = new Logger(AccesstradeProvider.name);
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly maxPagesScanned: number;
  private readonly pageSize: number;
  private readonly overfetchCeiling: number;

  constructor(config: ConfigService<AppConfig, true>) {
    const cfg = config.get("productDiscovery", { infer: true });
    this.apiUrl = cfg.accesstradeApiUrl;
    this.apiKey = cfg.accesstradeApiKey;
    this.maxPagesScanned = cfg.maxPagesScanned;
    this.pageSize = cfg.pageSize;
    // 4 x 3 = 12 candidates (ARCHITECTURE.md §C2's
    // PRODUCTS_PER_KEYWORD_OVERFETCH_CEILING) — gives the caller's
    // capping/selection logic something to choose the "best" 4 from rather
    // than just the first 4 encountered.
    this.overfetchCeiling = cfg.productsPerKeyword * 3;
  }

  /** Pure string-length check on ACCESSTRADE_API_KEY, read once at construction — deterministic, synchronous, zero network access. */
  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async searchProducts(keyword: string, campaign: string): Promise<DiscoveredProduct[]> {
    if (!this.isConfigured()) {
      // Expected, long-lived normal state — debug only, never warn/error, never throws.
      this.logger.debug(`Accesstrade not configured — skipping search for "${keyword}"/"${campaign}"`);
      return [];
    }

    const matches: DiscoveredProduct[] = [];
    for (let page = 1; page <= this.maxPagesScanned; page++) {
      let response: Response;
      try {
        response = await fetch(
          `${this.apiUrl}/v1/datafeeds?campaign=${encodeURIComponent(campaign)}&limit=${this.pageSize}&page=${page}`,
          { headers: { Authorization: `Token ${this.apiKey}` } }
        );
      } catch (err) {
        // Network/timeout failure — THROW, never swallow. The caller
        // (ProductKeywordRefreshProcessor) treats this as UC-10's transient
        // vendor failure and preserves last-known-good cache.
        throw new Error(`Accesstrade datafeeds request failed (campaign=${campaign}, page=${page}): ${err instanceof Error ? err.message : String(err)}`);
      }
      if (!response.ok) {
        throw new Error(`Accesstrade datafeeds ${response.status} (campaign=${campaign}, page=${page})`);
      }
      const body = parseDatafeedsResponse(await response.text(), campaign, page);
      for (const row of body.data) {
        if (matchesKeyword(row.name, keyword)) matches.push(mapRow(row, campaign));
      }
      if (body.data.length < this.pageSize) break; // last page reached — fewer than a full page returned
      if (matches.length >= this.overfetchCeiling) break; // enough candidates found, stop early
    }
    // Any non-2xx / network / timeout THROWS above — never returns a
    // fabricated or partial-and-silent result.
    return matches;
  }
}

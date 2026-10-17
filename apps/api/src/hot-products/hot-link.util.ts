import { HotProductSourceName } from "../database/entities/hot-product.entity";

export type HotLinkType = "affiliate" | "direct";

export interface ResolvedHotLink {
  url: string;
  linkType: HotLinkType;
}

export interface HotLinkContext {
  /** `ACCESSTRADE_DEEPLINK_BASE`; empty = no wrapping. */
  deeplinkBase: string;
  /** Result of the once-per-refresh first-hop health gate of a wrapped link. false/unknown = serve direct. */
  affiliateHealthy: boolean;
}

/** Sources whose product URLs Accesstrade's deep-link can wrap (merchant-independent format, but only Tiki's campaign is approved for us). */
const WRAPPABLE_SOURCES: ReadonlySet<HotProductSourceName> = new Set(["tiki"]);

export function wrapDeepLink(deeplinkBase: string, productUrl: string): string {
  return `${deeplinkBase}?url=${encodeURIComponent(productUrl)}`;
}

/**
 * Effective link (ARCHITECTURE.md "Effective link"), computed at READ time,
 * never stored:
 *   1. Admin override (wins over everything; http(s)-checked on write, NOT
 *      health-gated — it is the Admin's responsibility),
 *   2. else Accesstrade deep-link wrap when a base is configured AND the
 *      source is wrappable AND the wrapped link passed the health gate,
 *   3. else the direct product URL.
 */
export function resolveHotLink(
  row: { source: HotProductSourceName; productUrl: string; affiliateUrlOverride: string | null },
  ctx: HotLinkContext
): ResolvedHotLink {
  if (row.affiliateUrlOverride) {
    return { url: row.affiliateUrlOverride, linkType: "affiliate" };
  }
  if (ctx.deeplinkBase && ctx.affiliateHealthy && WRAPPABLE_SOURCES.has(row.source)) {
    return { url: wrapDeepLink(ctx.deeplinkBase, row.productUrl), linkType: "affiliate" };
  }
  return { url: row.productUrl, linkType: "direct" };
}

/**
 * Security review finding (2026-09-16, `apps/web/app/home/page.tsx`):
 * `affiliateUrl` comes from a third-party API response (Accesstrade), not
 * something CHỌNAI generates — rendered/opened directly without this check,
 * a malformed or compromised upstream value (e.g. a `javascript:` scheme)
 * would execute in the visitor's session. Only http(s) links are ever
 * rendered/opened.
 *
 * Extracted to a shared module (feature: ai-product-search,
 * ARCHITECTURE.md) so `apps/web/app/ai/page.tsx`'s new `search_products`
 * product rendering reuses the EXACT SAME guard rather than a second,
 * possibly-weaker reimplementation — the original inline version stays in
 * `home/page.tsx` only as a re-export for callers that already imported it
 * from there.
 */
export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

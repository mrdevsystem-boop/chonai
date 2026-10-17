# hot-products — Architecture (SA decision, 2026-10-17)

## Origin & Owner decisions

Owner (2026-10-17): wants a "Sản phẩm Hot" experience that works as an
**introduction + product-comparison page** for visitors, **prioritising hot
products from outside Accesstrade** (Accesstrade's feeds proved unreliable:
`cellphones_cps` links dead, 32/50 curated keywords empty, `top_products`
endpoint empty for our account). Decisions taken (AskUserQuestion, both
"Khuyến nghị" options):

1. **Source:** Tiki first (public listing API, free, real data) + **Admin can
   paste a product URL / enter a product manually** for sources we can't
   fetch (Shopee/Lazada are bot-blocked — verified live, see below), each
   with an **editable affiliate-link field** ("cấu hình edit link nếu sau này
   có link aff, cấu hình trong admin").
2. **Page:** public **`/hot`** on Web — category tabs, hot grid, select 2–4
   products → comparison table. Home keeps its keyword-driven "Sản phẩm Hot"
   block but per Owner's earlier choice shows **12 groups + "Xem thêm"**, and
   links into `/hot`.

This **deliberately deviates from canonical** (`FINAL_AI_CODING_HANDOFF.md`
§10: "User Web Shopping (dedicated product browse/detail) is DEFERRED / NOT
MVP — Web product discovery goes through AI + Deal Radar cards only"). It is
an Owner-requested change; record it in `workthrough.md` as an explicit
Owner decision, do not silently treat it as conformance.

## Verified source facts (live, 2026-10-17 — do not re-derive, but re-check if something fails)

- **Tiki** public JSON works from a server with a normal browser UA, no key:
  `GET https://tiki.vn/api/personalish/v1/blocks/listings?limit=40&category=<id>&sort=default&page=<n>`
  Response `data[]` fields used: `id, name, brand_name, price, list_price,
  discount_rate, rating_average, review_count, quantity_sold.value (may be
  null), thumbnail_url, url_path (relative, e.g. `slug-p123.html?spid=456`),
  seller.name / seller_id, inventory_status/availability`. ~8 sequential
  calls ≈ 1s, no throttling seen.
- **GOTCHA:** `sort=top_seller` ("Bán chạy") is NOT real sales order — top
  results were new listings with `quantity_sold` null. **`sort=default`
  ("Phổ biến") returns genuinely hot items** (iPhone 17 Pro Max sold 6201,
  Oppo 8521). Use `sort=default` and **rank ourselves by `quantity_sold`
  desc** (null → 0), tie-break by `rating_average × review_count`.
- Verified Tiki category IDs: 1789 Điện thoại–Máy tính bảng, 1846 Laptop–Máy
  vi tính–Linh kiện, 1815 Thiết bị số–Phụ kiện số, 1882 Điện gia dụng, 4221
  Điện tử–Điện lạnh, 1883 Nhà cửa–Đời sống, 1520 Làm đẹp–Sức khỏe, 931 Thời
  trang nữ, 1801 Máy ảnh–Máy quay phim, 6000 Balo và Vali.
- **Shopee** search API → HTTP 403; **Lazada** → anti-bot "punish" page.
  Server-side fetch of these is not viable → covered by the Admin
  manual/URL path only.
- **Affiliate without Accesstrade datafeed:** Accesstrade deep-link format is
  `https://go.isclix.com/deep_link/<ACCOUNT_ID>?url=<urlencoded product URL>`
  (every `aff_link` in Accesstrade's feeds uses the same `<ACCOUNT_ID>`,
  merchant-independent; verified in a real browser that wrapping a Tiki URL
  lands on the right Tiki page; `tikivn` campaign is `approval: successful`
  for our account). So Tiki products can still carry an aff link when
  configured. **Do not hardcode the account ID in code** — config key
  `ACCESSTRADE_DEEPLINK_BASE` (e.g.
  `https://go.isclix.com/deep_link/4840762565554250296`); empty → direct
  links. Add to `.env.example`; put the real value in the local `.env`
  (value is in any Accesstrade `aff_link`; not a secret, but still config).
- `isAffiliateLinkHealthy()` (accesstrade.provider.ts, first-hop-only GET
  with `redirect:"manual"`) already exists — reuse it: if the wrapped link's
  first hop isn't 3xx, **fall back to the direct product URL** (never ship a
  dead aff link — Owner's standing rule "lỗi nhà cung cấp thì bỏ ra").

## Backend

### Port + Tiki source
`HotProductSource` interface (new, `apps/api/src/hot-products/`):
`fetchHot(category: HotCategory, limit: number): Promise<HotProductCandidate[]>`
+ `TikiHotProductSource` (the only implementation now; pluggable so a future
paid/other source slots in without redesign — same pattern as
`ProductDiscoveryPort`). Per category: fetch up to 2 pages × 40 (`sort=default`),
drop items not purchasable (`inventory_status`/`availability` not available),
dedupe by image, rank as above, keep top `perCategoryLimit` (default 20).
Any network/HTTP/parse failure → throw; caller keeps last-known-good.

### Categories
Static code constants (slug, Vietnamese label, Tiki category id) — start with
8: `dien-thoai`(1789) `laptop`(1846) `thiet-bi-so`(1815) `dien-gia-dung`(1882)
`dien-tu-dien-lanh`(4221) `nha-cua-doi-song`(1883) `lam-dep-suc-khoe`(1520)
`thoi-trang-nu`(931). Manual products pick one of these slugs.

### Table `hot_products` (new migration, single table for tiki + manual)
```
id uuid pk
source varchar(20)            -- 'tiki' | 'manual'
external_id varchar(160)      -- tiki product id; manual: generated uuid string
category_slug varchar(40)
name varchar(300), brand varchar(120) null
image_url text
price numeric(14,2), list_price numeric(14,2) null   -- list_price null when unknown/0
discount_percent int null, rating numeric(3,2) null, review_count int default 0
sold_count int null, seller_name varchar(160) null
product_url text              -- canonical, non-affiliate (https://tiki.vn/<url_path>)
affiliate_url_override text null   -- Admin-set; wins over everything
is_hidden boolean default false, is_pinned boolean default false
rank int                      -- position within (category) from last refresh; manual rows: 1000+
last_seen_at timestamptz      -- refresh stamp; manual rows: now() on create/edit
created_at, updated_at
unique (source, external_id, category_slug)
index (category_slug, is_hidden, rank)
```
Never invent a discount/rating/sold figure (same byte-traceable rule as
`discovered_product_cache`); null renders as "not shown".

### Refresh (inline scheduler, mirror `TrendingKeywordAggregationScheduler`)
`HotProductRefreshScheduler`: `OnModuleInit` + `setInterval`, one run at boot,
public `runOnce()` (also called by the admin "refresh now" endpoint).
Config under `productDiscovery` or a new `hotProducts` block in
`configuration.ts` (match the file's existing conventions): interval seconds
(default 21600), `perCategoryLimit` (20), `staleHours` (48),
`deeplinkBase` (`ACCESSTRADE_DEEPLINK_BASE`, default empty).
Per category, **isolated try/catch** (one category failing never affects the
others, never crashes the job). Success → **upsert** by
(source,external_id,category) updating only fetched fields + `rank` +
`last_seen_at`, **never touching** `affiliate_url_override`/`is_hidden`/
`is_pinned`. Failure → leave that category untouched (last-known-good).
Cleanup: delete `source='tiki'` rows with `last_seen_at` older than 30 days
and no override/pin. Manual rows are never auto-deleted.

### Effective link (computed at READ time, not stored)
`affiliate_url_override` → else (`deeplinkBase` set AND source supports it,
i.e. tiki) → `${deeplinkBase}?url=${encodeURIComponent(product_url)}` →
else `product_url`. Return `{ url, linkType: "affiliate" | "direct" }`.
Health-gate the wrapped Tiki link **once per refresh run** (one sample via
`isAffiliateLinkHealthy`): store the result in memory/cache for read-time
(`affiliateHealthy` flag); unhealthy → serve direct URLs for wrapped links
until the next refresh re-checks. Override links are Admin's responsibility
(not health-gated), but must pass the http(s)-only scheme check on write.

### Public API (NO auth — Owner: public showcase; no PII)
- `GET /hot/categories` → `[{ slug, label, count }]` (count of visible
  products; only categories with ≥1).
- `GET /hot/products?category=<slug>&sort=hot|discount|price_asc|price_desc&limit=<n≤60>`
  and `GET /hot/products?ids=<uuid,uuid,...≤4>` (for shareable compare links).
  Items: `{ id, name, brand, imageUrl, price, listPrice, discountPercent,
  rating, reviewCount, soldCount, sellerName, source, sourceLabel, categorySlug,
  url, linkType }`. Visible = `!is_hidden` AND (`is_pinned` OR
  `source='manual'` OR `last_seen_at > now() - staleHours`). Pinned first,
  then by requested sort (`hot` = rank asc). Cache through `CacheService`
  with a short TTL + invalidate on admin writes/refresh (same convention as
  `PUBLIC_FEATURED_CACHE_KEY`). Validate query params (class-validator),
  unknown category → 400; never expose `affiliate_url_override` raw (only the
  resolved `url`).
- Rate-limit: reuse the existing public-endpoint approach if one exists in
  `common/` (check `RateLimitService`/guards); if none fits, note it as an
  open item rather than inventing one.

### Admin API (`admin/hot-products`, `AdminAuthGuard`; read=PLATFORM_VIEWER, write=PLATFORM_ADMIN — same split as `admin-product-keywords.controller.ts`)
- `GET /admin/hot-products?category=&includeHidden=true` (full rows incl. override, hidden, pinned, lastSeenAt)
- `PATCH /admin/hot-products/:id` `{ affiliateUrlOverride?: string|null, isHidden?, isPinned? }` (override: http(s) only or null to clear)
- `POST /admin/hot-products` manual create `{ name, imageUrl, price, listPrice?, categorySlug, productUrl, affiliateUrlOverride?, brand?, sellerName?, rating?, reviewCount?, soldCount? }` (source='manual'); `PATCH` also edits manual rows' content fields; `DELETE /admin/hot-products/:id` only for `source='manual'` (tiki rows: hide instead → 400/409 otherwise).
- `POST /admin/hot-products/preview-url` `{ url }` → best-effort OpenGraph/JSON-LD parse (`og:title`, `og:image`, `product:price:amount`/`og:price:amount`, `og:site_name`) returning whatever it found (every field optional). **SSRF hardening is mandatory** (admin-supplied URL fetched by the server): http(s) only, resolve DNS and reject loopback/private/link-local/metadata ranges (also after each redirect, max 3), 5s timeout, cap response body (~1 MB), no cookies/auth forwarded, return a clear Vietnamese error on failure/blocked. Bot-blocked sites (Shopee/Lazada) will simply return little/nothing — the form then relies on manual entry; that is expected, not a bug.
- `POST /admin/hot-products/refresh` → `runOnce()`, returns per-category result summary.
- All admin mutations write audit rows the same way existing admin keyword mutations do (reuse that mechanism, don't invent one).

## Web (`apps/web`)

- **New public route `/hot`** (no `useCurrentFamily`, no auth call, nothing that
  can trigger the 401-redirect interceptor — the 401 `replace()` fix is already
  in; this page must simply never call an authed endpoint). Content:
  title "Sản phẩm Hot"; subtitle one line explaining it's the most-bought
  items by category; **category chips** (from `/hot/categories`); **sort
  select** (Hot / Giảm giá nhiều / Giá thấp→cao / Giá cao→thấp); responsive
  grid of cards. Card = existing `ProductCard` (extend with the *optional*
  canonical props it already accepts: `discountPercent`, `rating`, plus show
  sold count + source label as small text; use `href` so it's a real
  `<a rel="noopener noreferrer nofollow sponsored" target="_blank">`; run
  `isSafeHttpUrl` on `url` before rendering — same as Home). Each card gets a
  "So sánh" checkbox (max 4; 5th click shows a one-line hint, not an error
  modal). **Sticky compare bar** appears at ≥1 selected ("So sánh (n)", clear
  button); ≥2 enables "Xem so sánh" → renders **`ComparisonTable`** (existing
  component; read its props first) with one column per product, rows: Giá,
  Giá gốc, Giảm, Đánh giá, Lượt bán, Người bán, Nguồn, "Xem sản phẩm" link;
  `highlightColumn` = lowest price. Compare state mirrored into the URL
  (`/hot?compare=id1,id2`) so it's shareable and survives reload (load those
  via `?ids=`). Empty/error states use existing `EmptyState`/`ErrorState`.
  All copy Vietnamese. Responsive (375px: grid 1–2 cols, compare table in an
  `overflow-x:auto` wrapper — recurring bug class in this codebase).
- **Nav:** add a public "Sản phẩm hot" item to Web `NavShell` (guest-visible,
  top group next to Deal). Pick an icon consistent with the existing set.
- **Home (`app/home/page.tsx`):** (a) per Owner's chosen option 1, the
  keyword-driven "Sản phẩm Hot" block shows the first **12** groups with a
  "Xem thêm" button revealing the rest (raise
  `PRODUCT_DISCOVERY_FEATURED_KEYWORDS_MAX` default to 50 so the API returns
  all and the client collapses to 12 — currently 4); (b) add a clear link
  "Xem tất cả sản phẩm hot →" to `/hot` in that block's header.

## Admin (`apps/admin`)
New page `/hot-products` + NavShell item "Sản phẩm hot" (Vietnamese; this app
had a full VI/EN pass — introduce **no English UI strings**): table (image
thumb, name, category, source, price, sold, link type, hidden/pinned toggles,
inline affiliate-override input + Lưu), category filter, **"Làm mới ngay"**
button (calls refresh, shows per-category result), and a **"Thêm thủ công"**
form: URL field with "Lấy thông tin" (calls preview-url, prefills what it
finds) + manual fields + affiliate-link field (labelled as optional, "điền
sau khi có link affiliate"). Follow `apps/admin/app/product-keywords/page.tsx`
and `tasks/page.tsx` for the established list-screen/overflow-wrapper/confirm
conventions.

## Out of scope (state explicitly, do not build)
Mobile app; Shopee/Lazada automated fetching; Google Trends; price-history
charts / cross-merchant price matching ("same product on 2 shops"); user
accounts/personalisation on `/hot`; automatic aff-link generation for
non-Tiki sources.

## Known risks to document in code comments + workthrough.md
Tiki's endpoint is the website's own, unofficial → may change without notice
(mitigations: port abstraction, per-category isolation, last-known-good,
stale hiding, low request volume). Tiki data quirks: `list_price` is 0 for
many items (treat 0 as null), `quantity_sold` often null.

## Verification (per CLAUDE.md — real stack, not mocks)
Backend: unit tests (ranking, null-handling, effective-link resolution incl.
override/health-fallback/empty-base, SSRF guard cases: localhost, 127.x,
10.x, 192.168.x, 169.254.x, non-http scheme, redirect-to-private), controller
validation, and a real run against live Tiki + local Postgres (counts per
category, top item has real sold count, links resolve, override survives a
second refresh). Web/Admin: real browser at desktop **and 375px**, guest
session (no token) for `/hot`, compare flow incl. URL reload, Admin override
→ reflected on public API/UI, manual product create → appears on `/hot`.
Clean up every fixture and prove zero rows remain.

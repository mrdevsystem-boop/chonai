# USE_CASES.md — `ai-product-keywords`

**Feature slug:** `ai-product-keywords`. BA pass only — per `docs/AGENTIC_PROCESS.md`,
documentation only, zero code touched, `docs/design.md` and everything under
`docs/CHONAI_CODING_PACK/` not opened/modified. Not proceeding to UI/UX/SA/Backend/
Frontend/Tester; that is the orchestrating session's/Owner's call.

**Read before writing this doc (per `chonai-ba.md` standing responsibility):**
`docs/AGENTIC_PROCESS.md`; `workthrough.md` in full (all prior BA/SA/Backend/
Frontend/Tester entries, most relevantly `home-guest-content`, `accept-invitation`,
`admin-ai-prompts` build+revert, `avatar-upload`'s `StorageProvider` pattern, and the
`public-view-access-model` review); every existing `docs/features/*` folder; the
canonical `FINAL_AI_CODING_HANDOFF.md` and `MASTER_PRODUCT_GAP_AUDIT.md`; `docs/
DECISIONS.md` (D9-D11 technical-default framing, D11's AI Gateway/LLMProvider
decision); and, as ground truth, the actual current source under `apps/api/src/
shopping-catalog/`, `apps/api/src/storage/`, `apps/api/src/deal-radar/queue/`, and
`apps/web/app/home/page.tsx`.

---

## 0. Feature summary

Admin curates a short list of market-trending search **keywords** (e.g. "sữa cho
bé", "máy lọc nước", "đồ chơi trẻ em" — not full sentences, not literal chips to
display as-is). A background process resolves each active keyword into a small set
of **real products** — real name, real image, real price — sourced from the **Shopee
Affiliate Open Platform** (a GraphQL product-search/feed API that also mints
trackable affiliate deep-links), caches the result, and Home renders those product
cards for every visitor, logged in or not. Clicking a card opens the real product on
Shopee through CHỌNAI's affiliate link, so a resulting purchase earns CHỌNAI a
commission. This directly targets the Owner's "the app must never feel empty for a
new/guest visitor, like a news site" principle (already established for
`home-guest-content`), but replaces that feature's static pillar cards with real,
continuously-refreshed commerce content — while still degrading honestly (empty,
never fabricated) until the Owner has actually registered a Shopee affiliate account
and supplied real credentials.

This feature explicitly supersedes and is **not** a revival of `admin-ai-prompts`
(re-confirmed via a fresh grep this pass: zero matches for `AiSuggestedPrompt`/
`ai_suggested_prompts`/`ai-prompts` anywhere under `apps/`, and `apps/web/app/home/
page.tsx` at its current, post-revert state has no curated-prompt-chip code left —
only the guest `EmptyState`+login-CTA, the four static `home-guest-content` pillar
cards, the authenticated tasks/events/AI-suggestions block, and the
`accept-invitation` pending-invitation banner). The two features are similar only in
that both are "Admin curates something public-facing that appears on Home" — but
`admin-ai-prompts` displayed the Admin's literal authored text as clickable prompt
chips (a UI-copy feature), while this feature uses the Admin's keyword only as a
**search input**; what actually renders is real product data the Admin never typed
and does not control the content of.

---

## 1. Investigation findings (ground truth, re-verified this pass)

### 1.1 `PriceIngestionPort` — extend it, or build something new? **Build something new, adjacent.**

`apps/api/src/shopping-catalog/price-ingestion.port.ts` defines exactly one method:

```ts
fetchLatestPrices(productId: string): Promise<MerchantPriceQuote[]>
```

This port answers **"for a product that already exists as a row in our own
`products` table, what does each merchant currently charge for it?"** — a
price-lookup fan-out keyed by an internal product ID that the caller already has.
Its only real caller, `ShoppingCatalogService.getMerchantPrices()`, calls
`getById(id)` first specifically to 404 if the product doesn't already exist
locally, then asks the port for prices at merchants CHỌNAI already knows about
(`Merchant` entity rows, looked up by `merchantId`). The stub implementation,
`SeededPriceIngestionPort`, reads only pre-seeded `product_merchant_prices` rows —
it does not search, does not discover new products, and has no concept of a
free-text query.

This feature needs the opposite shape: **"given a short free-text keyword the
product does not yet exist for locally, discover real products (name, image, price,
a trackable link) that match it."** There is no existing product row to look up,
no internal `productId`, and no merchant fan-out — one vendor (Shopee) is both the
product catalog and the price source simultaneously. Force-fitting this into
`PriceIngestionPort` would mean either (a) changing its signature to accept a
keyword instead of a productId, breaking its one real caller and its documented
contract ("the ONLY seam through which product/merchant price data may enter the
system" for the *existing* Shopping/Deal Radar domain — `price-ingestion.port.ts`'s
own header comment), or (b) awkwardly minting synthetic local `Product`/`Merchant`
rows for every Shopee search hit just to satisfy the existing method shape, which
would conflate this feature's ephemeral, refresh-on-a-timer discovery data with the
Shopping pillar's own product-identity/compare/watchlist domain (`Product.dealScore`,
`compare()`, `DealWatchlistItem`, `PriceAlert` — none of which apply to a Home
teaser card).

**Recommendation:** a **new port**, e.g. `ProductDiscoveryPort` (exact name is SA's
call), living in this feature's own module — analogous in spirit to
`PriceIngestionPort` (a named external-integration seam, stub-swappable, never
fabricates data) but with a keyword-search shape:

```ts
searchProducts(keyword: string): Promise<DiscoveredProduct[]>
// DiscoveredProduct: { name, imageUrl, price, currency, affiliateUrl, sourceProductId }
```

This keeps `PriceIngestionPort`/`ShoppingCatalogService`/`DealRadarService`
completely untouched (zero risk to the already-shipped, already-tested Shopping/Deal
Radar pillars) and gives this feature its own seam to swap a real
`ShopeeAffiliateProvider` into later, exactly mirroring the `StorageProvider`
precedent below. **This is a proposal for SA to confirm, not a locked architecture
decision** — flagged per the standing "stop and ask on decision gaps" rule so SA
can override if a stronger reason to unify is found, but nothing in the current code
supports force-fitting this into the existing port.

### 1.2 The `StorageProvider` "local-now, real-later via config toggle" precedent — mirrored, with one deliberate deviation

`apps/api/src/storage/storage.port.ts` + `storage.module.ts` (built for
`avatar-upload`) is the exact precedent the Owner asked to be mirrored: a small
port interface (`StorageProvider`), one real implementation (`LocalDiskStorageProvider`)
bound today, a documented-but-unbuilt second implementation (S3) as a seam, and a
`STORAGE_DRIVER` env var read via `ConfigService` in a `useFactory` provider — not a
hardcoded `useClass`, specifically because this case (unlike `PriceIngestionPort`/
`LeadRoutingPort`, which the module's own comment notes are *not* actually
config-switched, since neither has ever had a second real implementation to switch
to) genuinely needs a runtime driver switch.

This feature needs the identical mechanism — a `SHOPEE_APP_ID`/`SHOPEE_SECRET_KEY`
(or a single `SHOPEE_AFFILIATE_ENABLED` derived flag) env-driven factory choosing
between a real `ShopeeAffiliateProvider` (not built until credentials exist) and a
"not configured" stand-in.

**One deliberate, necessary deviation from the `StorageModule` pattern, flagged
explicitly:** `StorageModule`'s factory `throw`s at boot for an unsupported driver
(`storage.module.ts:33`) — appropriate there because storage is a hard dependency
every request needs. Product discovery must **never** throw or prevent the app from
booting/serving when Shopee isn't configured — "no credentials yet" is this
feature's expected, long-lived, normal starting state (per the Owner's explicit
"works correctly TODAY with zero real credentials" requirement), not a
misconfiguration. The "not configured" branch must be a real, silent, always-valid
implementation of the port (e.g. a `NullProductDiscoveryProvider` whose
`searchProducts()` always resolves to `[]`) — never an exception. This is the one
place this feature's config-toggle pattern must diverge from the `StorageModule`
precedent it otherwise mirrors exactly, and SA should carry this distinction into
`ARCHITECTURE.md` explicitly so it isn't silently "fixed" to match `StorageModule`'s
throw behavior later.

### 1.3 `admin-ai-prompts` — confirmed fully reverted

Fresh grep this pass, `apps/` tree: zero matches for `AiSuggestedPrompt`,
`ai_suggested_prompts`, or `ai-prompts` anywhere in `apps/api`, `apps/web`,
`apps/admin`, or `apps/mobile`. `apps/web/app/home/page.tsx` (read in full, current
state) confirms no curated-prompt-chip block remains — the file matches exactly
what `workthrough.md`'s own `home-guest-content` Frontend entry describes as the
pre-`admin-ai-prompts` baseline (guest `EmptyState` + login link, the four static
pillar cards below it, the authenticated tasks/events/`/ai/suggestions` block, and
the `accept-invitation` pending-invitation banner). `docs/features/admin-ai-prompts/`
still exists as historical documentation (USE_CASES.md/ARCHITECTURE.md) — left in
place as a record of what was built and reverted, not evidence of live code. This
confirms the task brief's framing and closes the "re-confirm, don't just trust
memory" instruction.

### 1.4 G9 (`MASTER_PRODUCT_GAP_AUDIT.md`) — this feature closes it, narrowly

`MASTER_PRODUCT_GAP_AUDIT.md` G9: *"Merchant/price-data ingestion source unnamed...
P1 High (for Shopping/Deal Radar to ever be real)... Stubbed, swappable... Vendor
decision... Not engineering-actionable."* The `public-view-access-model/REVIEW.md`
(this session, 2026-09-15) independently classified `/deal` as **BLOCKED on G9** for
exactly this reason. The Owner's Shopee Affiliate decision closes G9 — but **only
for Shopee's own catalog**, and only for this feature's keyword-driven discovery
flow. It does **not** retroactively make `PriceIngestionPort`'s stub real, does not
change `ShoppingCatalogService`/`DealRadarService`/`SeededPriceIngestionPort`
(still seeded/stub, still G9-blocked for their own purposes), and does not imply a
generic multi-merchant price source now exists. If the Owner later wants Shopee to
also back the existing Shopping/Deal Radar pillars, that is a separate, later
decision — noted here so it isn't silently assumed as already covered.

### 1.5 Public-endpoint precedent already exists and is directly reusable

`admin-ai-prompts`'s `PublicAiPromptsController` (`@Controller("ai")`, `GET
suggested-prompts`, **zero guards**) was, per its own `ARCHITECTURE.md` §D2, "the
first genuinely unauthenticated read endpoint in the API." Even though that
feature's code was reverted, the *pattern* it proved — a small, guard-free
controller returning only pre-sanitized, admin-curated, non-personal fields, sitting
behind `CacheService` — is exactly the shape this feature's public read endpoint
needs, and is a stronger precedent to reuse than `ShoppingCatalogController`
(confirmed, fresh read: class-level `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)`
— the existing Shopping pillar's product endpoints are **not** public today and
must not be relaxed for this feature; a new, separate public controller is needed,
not a guard change on the existing one).

---

## 2. Actors

- **Admin** — an `AdminRole` account (Admin Web, not the consumer Family app).
  Manages the keyword list (add/edit/reorder/activate/deactivate/remove) and can see
  each keyword's resolution status. Reuses the existing three-tier `AdminRole`
  hierarchy (`PLATFORM_VIEWER < PLATFORM_SUPPORT < PLATFORM_ADMIN`) already
  established and verified (`AdminAuthGuard.canActivate`'s minimum-tier check,
  confirmed live for `admin-ai-prompts`) — no new role invented.
- **Any visitor (guest or authenticated user)** — views the resulting product
  content on Home. Deliberately not split into "guest" vs "member" for this
  feature: per the Owner's "hiển thị mặc định, không cần đăng nhập" intent and the
  existing `home-guest-content`/`public-view-access-model` precedent, this content
  has no personal/family scoping at all, so it renders identically regardless of
  auth state — the only actor distinction that matters elsewhere on Home
  (guest vs. member) is irrelevant to this feature's own rendering logic.
- **System (background job)** — not a human actor, but load-bearing enough to
  warrant its own use case (UC-05): the periodic process that actually calls Shopee
  and populates the cache visitors read from. No visitor request is ever allowed to
  trigger a live Shopee call itself (see NFR-3).

---

## 3. Use cases

### UC-AIPRODKW-01 — Admin adds a keyword

**Actor:** Admin (`PLATFORM_ADMIN`, per §7 below).
**Preconditions:** Admin is authenticated in Admin Web with `PLATFORM_ADMIN` role.
**Main flow:**
1. Admin opens the keyword-management screen (Admin Web).
2. Admin enters a short keyword (e.g. "sữa cho bé") and submits.
3. System validates (non-empty, reasonable max length — technical default, SA's
   call, matching `admin-ai-prompts`'s precedent of a labeled `MaxLength` on similar
   free-text Admin input), persists the keyword as **active** by default, appended
   to the end of the display order.
4. The new keyword has no resolved products yet (`resolvedAt: null`,
   `productCount: 0`) until the next background refresh cycle (UC-05) picks it up —
   it does not block on a live Shopee call during this request.
5. Admin sees the new keyword in the list with a "Chưa có sản phẩm — đang chờ cập
   nhật" (not yet resolved — awaiting refresh) status.

**Exception flows:**
- Empty/over-length keyword → `400`, Vietnamese validation message, row not created.
- Duplicate keyword text → SA's call whether to reject or silently allow (a
  reasonable technical default either way; flagged, not decided here).

**Postconditions:** A new keyword row exists, active, unresolved, at the end of the
display order.

**Acceptance criteria:**
- AC1: Submitting a valid keyword returns 201 and the keyword appears in the Admin
  list immediately.
- AC2: The new keyword does **not** trigger a synchronous, request-blocking Shopee
  call — the request returns before any product resolution happens.
- AC3: Empty text is rejected with a clear Vietnamese message, no row created.

---

### UC-AIPRODKW-02 — Admin edits a keyword's text or display order

**Actor:** Admin.
**Preconditions:** Keyword exists.
**Main flow:** Admin edits the keyword's text and/or display-order value; system
persists the change and marks previously-cached resolved products for that keyword
as stale (they are not deleted outright — see UC-10's "last-known-good" behavior —
but the next background cycle re-resolves against the new text).

**Exception flows:** Same validation as UC-01. Editing a nonexistent (already
deleted) keyword → `404`.

**Postconditions:** Keyword text/order updated; resolved-products cache for that
keyword is due for refresh, not immediately re-fetched synchronously.

**Acceptance criteria:**
- AC1: Edited keyword text is reflected in the Admin list immediately.
- AC2: Editing text does not itself make a live Shopee call (same non-blocking
  principle as UC-01/AC2) — the change is picked up by the next scheduled refresh.

---

### UC-AIPRODKW-03 — Admin activates/deactivates a keyword

**Actor:** Admin.
**Main flow:** Admin toggles a keyword's active state (mirrors `admin-ai-prompts`'s
dedicated toggle-route pattern rather than folding it into a generic update, for the
same reason that doc gave: visibility changes are a materially different,
separately-worth-auditing effect from a text edit). An inactive keyword:
(a) is excluded from the next background refresh cycle (no Shopee quota spent on
it), and (b) its previously-cached products, if any, stop being served to visitors
immediately — not just "no longer refreshed."

**Postconditions:** Keyword's active flag flipped; Home content for that keyword
appears/disappears accordingly.

**Acceptance criteria:**
- AC1: Deactivating a keyword removes its product section from Home on next load
  (within normal cache-serving latency, not requiring a full refresh cycle).
- AC2: Deactivating a keyword stops it from being included in the next background
  refresh's Shopee-call batch.

---

### UC-AIPRODKW-04 — Admin removes a keyword

**Actor:** Admin.
**Main flow:** Admin deletes a keyword (hard delete, matching `admin-ai-prompts`'s
precedent and reasoning — no soft-delete pattern is used for admin-authored content
elsewhere in this codebase; history is preserved via the audit log, not the row).
Cached resolved products for that keyword are discarded.

**Postconditions:** Keyword and its cached products are gone; no orphaned cache
entries remain past the next refresh cycle at the latest.

**Acceptance criteria:**
- AC1: Deleted keyword no longer appears in the Admin list or on Home.
- AC2: `DELETE` on a nonexistent keyword returns `404`.

---

### UC-AIPRODKW-05 — Background job resolves an active keyword into real products

**Actor:** System (scheduled background process — no human actor).
**Preconditions:** At least one active keyword exists.
**Main flow:**
1. On an interval (technical default, e.g. every few hours — see §6 Caching/
   Rate-Limit below), the scheduler enqueues one refresh job per **active** keyword
   that is due for refresh (mirrors `PriceCheckScheduler`'s existing pattern:
   interval-based, deterministic per-item job IDs so overlapping ticks
   de-duplicate, a `runOnce()` method any future cloud scheduler can call directly).
2. For each job, the system checks whether the Shopee Affiliate provider is
   configured (§1.2). If not configured, the job is a documented no-op (see UC-08)
   — it does not fail, does not retry, does not log an error, just records "not
   configured" and exits cleanly.
3. If configured: the system optionally uses the existing AI Gateway/LLM provider
   (Slice 04, `LLMProvider` abstraction, `docs/DECISIONS.md` D11) to expand the raw
   keyword into a better search query (e.g. "sữa cho bé" → a query naming likely
   product categories/brands) — **this AI-assist step is an enhancement, not a
   hard dependency**; the system must also work correctly by passing the Admin's
   keyword text to Shopee directly with zero AI involvement (see Owner decision
   item 5, §8).
4. The system calls the Shopee Affiliate GraphQL API to search products for the
   (possibly AI-expanded) query, receives real product data (name, image, price,
   a Shopee product identifier), and requests/derives a trackable affiliate link
   for each result.
5. The system caches the resolved product list against the keyword, timestamped,
   capped to a small count per keyword (see Owner decision item 2, §8).

**Exception flows:** See UC-09 (zero matches) and UC-10 (API failure/timeout/rate
limit) below — both are normal, expected outcomes of this use case, not failures of
the use case itself.

**Postconditions:** The keyword's cached product list is either refreshed with new
real data, left at its last-known-good state (on a transient failure), or recorded
as legitimately empty (zero real matches) — never fabricated.

**Acceptance criteria:**
- AC1: With no Shopee credentials configured, running this job for any keyword
  produces zero API calls and zero fabricated products — testable today, with zero
  real credentials, per the Owner's explicit "must work correctly today" requirement.
- AC2: With real credentials configured (testable only once the Owner has them —
  acceptance criterion stated now so Tester has it ready), running this job for a
  keyword with real matching inventory populates the cache with real product data
  (name/image/price all trace back to an actual Shopee response, not seeded/mock
  rows).
- AC3: This job never runs once per site visitor — it runs on its own schedule,
  independent of traffic (see NFR-3).

---

### UC-AIPRODKW-06 — Any visitor sees keyword-driven product cards on Home

**Actor:** Any visitor (guest or authenticated), no auth required.
**Preconditions:** At least one active keyword has a non-empty cached product list.
**Main flow:**
1. Visitor loads Home.
2. Home calls a new **public** read endpoint (no `JwtAuthGuard`, per §1.5) that
   returns the currently-cached resolved products, grouped by keyword, for up to N
   active keywords (Owner decision item 3, §8).
3. Home renders a product-card section per keyword: real image, real name, real
   price — visually consistent with this app's existing `Card` composite (no new
   component needed, matching every prior BA doc's "reuse existing tokens/
   components" discipline).
4. A keyword with zero currently-cached products (never resolved yet, or resolved
   to zero — UC-09) simply does not render a section for itself; it never renders
   an empty/placeholder card.

**Exception flows:** See UC-08 (nothing configured at all) and UC-10 (serving
stale-but-real cached data during a live Shopee outage).

**Postconditions:** None (read-only).

**Acceptance criteria:**
- AC1: A guest with `localStorage` fully cleared sees the product sections — this
  content requires no `/families` call and must never trigger the existing
  401→login-redirect interceptor (same non-negotiable already proven for
  `home-guest-content`'s pillar cards and reconfirmed by `public-view-access-model`).
- AC2: Every rendered price/name/image is byte-traceable to a real cached Shopee
  API response — never a literal string the Admin typed (the hard distinction from
  the reverted `admin-ai-prompts` pattern).
- AC3: This endpoint call does not itself call Shopee — it only ever reads the
  cache UC-05 populated (see NFR-3/§6).

---

### UC-AIPRODKW-07 — Visitor clicks through to Shopee via the affiliate link

**Actor:** Any visitor.
**Main flow:** Visitor clicks a product card; the app opens the product's
Shopee-affiliate-tracked URL (new tab, per this app's existing external-link
convention — e.g. how `/settings/business`'s lead-capture or any existing outbound
link already behaves, SA to confirm exact convention). If the resulting purchase
happens on Shopee, CHỌNAI earns commission through Shopee's own attribution — no
CHỌNAI-side purchase/checkout/payment flow is ever involved (this app never touches
money here; it only sends the visitor to Shopee's own tracked link).

**Postconditions:** None on CHỌNAI's side — the entire transaction, if any, happens
on Shopee.

**Acceptance criteria:**
- AC1: The link opened is the real affiliate-tracked URL cached at resolution time
  (UC-05), never a plain/untracked product URL.
- AC2: No CHỌNAI endpoint records a "click" today unless the Owner asks for
  click-analytics as a separate, later feature (flagged, not built here — see §8).

---

### UC-AIPRODKW-08 (exception) — Shopee not configured

**Trigger:** No `SHOPEE_APP_ID`/`SHOPEE_SECRET_KEY` (or equivalent) set in the
backend runtime config — the exact state of this app **today**.
**Behavior:**
- The background job (UC-05) no-ops per keyword, cleanly, no error logged as a
  failure (it is not one).
- The public read endpoint (UC-06) returns an empty result — Home renders **no**
  keyword-product section at all, not an error, not a "chưa cấu hình" message to
  the visitor (a visitor has no reason to know or care that a vendor integration
  isn't wired up yet — this must look like "there's simply nothing here yet," the
  same honest-absence principle already used elsewhere in this session, e.g.
  `/deal`'s current blocked-on-G9 state).
- The Admin keyword-management screen (Admin Web) **may** show a visible
  "chưa cấu hình nguồn dữ liệu sản phẩm (Shopee)" diagnostic — this is reasonable
  and useful for the Admin specifically (who needs to know why keywords aren't
  resolving), distinct from what an ordinary visitor sees. Whether to build this
  Admin-facing diagnostic now or defer it is non-blocking (§8).

**Acceptance criteria:**
- AC1: With zero Shopee credentials configured, the app boots, Home renders
  correctly (identical to today's `home-guest-content` state, no new broken
  section), and no code path throws or 500s because of the missing config —
  testable today, on this exact codebase, with zero credentials.
- AC2: Adding real credentials later requires an env/config change only — no code
  change, no redeploy of a different build (mirrors `StorageProvider`'s "S3 seam"
  precedent, minus its throw-on-unsupported behavior — see §1.2's deviation).

---

### UC-AIPRODKW-09 (exception) — A keyword resolves to zero real matches

**Trigger:** Shopee is configured and reachable, but a genuine search for a given
keyword returns no results (e.g. an oddly-specific or mistyped Admin keyword).
**Behavior:** That keyword's cache is set to an explicit "resolved, zero results"
state (distinct from "never yet resolved," so Admin can tell the difference) and
contributes nothing to Home. Other active keywords are entirely unaffected — this
is not treated as an error anywhere in the system.

**Acceptance criteria:**
- AC1: One keyword returning zero matches does not prevent any other keyword's
  products from rendering.
- AC2: Admin's keyword list visibly distinguishes "chưa cập nhật" (not yet
  resolved) from "không có sản phẩm phù hợp" (resolved, zero matches) — both are
  non-error, informational states (see UC-11).

---

### UC-AIPRODKW-10 (exception) — Shopee API failure, timeout, or rate-limit during refresh

**Trigger:** The background job (UC-05) calls Shopee and gets an error, a timeout,
or a rate-limit/quota response.
**Behavior:**
- The job logs this as a transient failure (same `logger.warn`, "must never crash
  the app" pattern already established for `PriceCheckScheduler.runOnce()`'s own
  try/catch) and leaves that keyword's existing cached products untouched — visitors
  keep seeing the last successfully-resolved ("last-known-good") data rather than
  the section disappearing.
- If a keyword has **never** successfully resolved and this attempt also fails, it
  simply stays in the "chưa có sản phẩm" state (same as UC-08/UC-09's absence
  behavior) — never a fabricated fallback.
- A configurable staleness ceiling (technical default, e.g. 24-48h — SA's call)
  governs how long "last-known-good" data keeps serving before the system prefers
  showing nothing over showing data that's plausibly no longer accurate (a real
  price could have changed); exact number is non-blocking (§8).
- The public read endpoint (UC-06) itself never calls Shopee and therefore can
  never fail *because of* Shopee — a live vendor outage cannot make Home itself slow
  or error for a visitor, only cap how fresh the shown data is.

**Acceptance criteria:**
- AC1: A simulated/observed Shopee failure during a refresh cycle does not remove
  already-cached products for that keyword, and does not affect any other
  keyword's data.
- AC2: Home never surfaces a raw error state to a visitor because of this vendor's
  failure — worst case is a keyword section simply not appearing (same as if it
  had never resolved).

---

### UC-AIPRODKW-11 — Admin reviews keyword resolution status

**Actor:** Admin.
**Main flow:** Admin's keyword-management screen shows, per keyword: active/
inactive, last successful resolution time, current cached product count, and one
of three states — "chưa cập nhật" (never resolved), "không có sản phẩm phù hợp"
(resolved, zero matches — UC-09), or "N sản phẩm, cập nhật lúc HH:mm dd/MM" (resolved
with results). This is the Admin's only way to know whether a keyword is actually
doing anything, since keyword management itself (UC-01-04) is deliberately
non-blocking/asynchronous from the actual Shopee search.

**Acceptance criteria:**
- AC1: An Admin can tell, without touching Home or any API tool, whether a given
  keyword currently has zero credentials configured (UC-08), is legitimately
  returning zero matches (UC-09), or has real cached products — three visibly
  distinct states, none of which look like a generic error.

---

## 4. Why Home only, this round (not `/shopping` or `/deal`)

The task brief leaves this to BA's judgment. Investigated and recommended
**Home-only this round**, for reasons specific to this codebase's current state
(not a generic preference):

- **`/shopping`** (Web) is, per `public-view-access-model/REVIEW.md`'s own
  fresh-code finding, **the Family Shopping List** — "100% family-private... there
  is no separate catalog/browse screen on Web at all." There is no existing public
  "browse products" screen to add keyword sections to; building one would be a new
  screen/route, a materially larger scope than "add a section to an existing public
  page," and was never asked for.
- **`/deal`** is, per the same review, the user's own personal watchlist — also
  inherently private, also with no existing browse mode. That review classified
  `/deal` as **BLOCKED on G9** for exactly the "no real product/price data" reason
  this feature's Shopee integration solves — but only for a hypothetical future
  "browse deals" screen that does not exist today. Retrofitting keyword-driven
  Shopee content onto the existing private watchlist page would conflate two
  unrelated concepts (a user's own tracked items vs. Admin-curated public teaser
  content) on one screen.
- **Home** already has the exact precedent this feature needs — a guest-visible,
  no-auth section (`home-guest-content`'s pillar cards) sitting directly alongside
  authenticated content, on the one page in this app already proven to render
  correctly for a guest with zero backend calls beyond what's explicitly
  guest-safe.

If the Owner wants a dedicated public "browse products by keyword" screen later
(effectively the public catalog `/shopping`/`/deal` currently lack), that is a
natural, larger follow-up feature — flagged, not built here.

---

## 5. Non-functional requirements

- **NFR-1 (Public, no auth, no family-scoping):** every visitor-facing endpoint
  this feature adds must be genuinely public — no `JwtAuthGuard`, no
  `useCurrentFamily()` call, no family/user scoping of any kind (matches the
  Owner's "hiển thị mặc định, không cần đăng nhập" intent and this session's
  already-locked "Public-First" decision, `MASTER_PRODUCT_GAP_AUDIT.md` §3). This
  is pure content display — confirmed **not** a data-authorization change: no
  existing protected endpoint's guard is relaxed, and nothing personal/family-scoped
  is exposed (consistent with `public-view-access-model/REVIEW.md` §4's hard
  constraint, cited and reconfirmed here).
- **NFR-2 (Vietnamese-only UI copy):** every visitor- and Admin-facing string this
  feature adds (status labels, empty-section behavior, Admin diagnostic message)
  is Vietnamese, per the project's closed VI/EN Gate. No English fallback strings.
- **NFR-3 (No live per-visitor vendor calls):** Shopee's API must never be called
  synchronously inside a visitor's page-load request. The only caller of the Shopee
  integration is the scheduled background job (UC-05); every visitor-facing read
  (UC-06) only ever reads a cache. This is a hard requirement, not a performance
  nicety — affiliate/search APIs like Shopee's typically enforce call-volume quotas,
  and this app has no traffic-shaping mechanism that could otherwise prevent a
  traffic spike from exhausting a shared quota.
- **NFR-4 (Caching):** see §6.
- **NFR-5 (Graceful degradation, never fabricate):** already covered exhaustively
  by UC-08/09/10 — restated here as a standing constraint that spans all of them:
  under no combination of "not configured," "zero matches," or "vendor failure"
  does any code path invent placeholder/demo/mock product data. This directly
  reverses the earlier "use demo catalog" interim decision the Owner explicitly
  walked back once affiliate monetization entered the picture — worth restating
  explicitly since it is the single most load-bearing constraint in this entire
  feature.
- **NFR-6 (Admin RBAC tier):** keyword-management write endpoints require
  `PLATFORM_ADMIN` (see §7). The public read endpoint requires nothing.
- **NFR-7 (Audit logging):** every Admin mutation (add/edit/toggle/delete keyword)
  writes an `AuditService` row, matching every other Admin-mutation feature this
  session (`admin-ai-prompts`'s own precedent, still valid even though that
  feature's code was reverted — the *pattern* is sound and is expected by
  `chonai-sa.md`'s own standing rules). The background refresh job and the public
  read endpoint do not write audit rows (no human actor, no anonymous-actor audit
  shape — same reasoning `admin-ai-prompts`'s ARCHITECTURE.md §G already gave for
  its own public endpoint).

---

## 6. Caching and rate-limit design (proposed, SA to confirm exact numbers)

Two distinct caching layers are needed, matching two distinct problems:

1. **The expensive, quota-limited layer (Shopee itself):** governed by UC-05's
   background scheduler, not by request traffic at all. Proposed default: an
   interval-based scheduler mirroring `PriceCheckScheduler`'s exact existing
   pattern (`setInterval`, boot-time immediate first run, a public `runOnce()` any
   future cloud-cron trigger or manual Admin "làm mới ngay" action could call
   directly) — enqueuing one BullMQ job per active, due-for-refresh keyword onto a
   new queue (e.g. `keyword-product-refresh`), processed by a dedicated worker that
   calls the `ProductDiscoveryPort`. Proposed refresh interval: **every 4-6 hours**
   per keyword (technical default — with only a handful of active keywords and a
   cap of a few products each, this stays comfortably inside any affiliate API's
   typical daily quota even in the low thousands of calls/day range, while keeping
   Home's content from ever being more than a few hours stale). This queue/
   scheduler pairing directly matches the brief's own suggested mechanism and this
   project's existing BullMQ infrastructure — no new infra concept introduced.
2. **The cheap, per-request layer (the public read endpoint):** the resolved
   product cache itself sits in front of every visitor read via this project's
   existing `CacheService.getOrSet` convention. Since the underlying data already
   only changes once per refresh cycle (hours), a short TTL here (the existing
   default **30s**, `cacheTtlSeconds`, D10) is more than sufficient purely to
   absorb concurrent-visitor read bursts without doing unnecessary Redis
   round-trips on every single Home load — it is not doing the real freshness
   work, layer 1 is. No new cache-config knob is strictly required; a slightly
   longer TTL (e.g. matching the refresh interval) would also be defensible and is
   SA's call.

This two-layer design directly satisfies the brief's two explicit constraints:
Shopee is never called once per visitor (only ever by the scheduled job), and the
existing `CacheService` convention is reused rather than inventing a new caching
mechanism.

---

## 7. Admin RBAC tier

Proposed: **`PLATFORM_ADMIN`**, matching `admin-ai-prompts`'s own precedent for
"Admin curates public-facing content" (a materially similar responsibility —
content that every visitor sees, changeable by one role tier). `PLATFORM_VIEWER`/
`PLATFORM_SUPPORT` would get read-only visibility into the keyword list and its
resolution status (matching the existing project-wide convention that `VIEWER` is
the blanket minimum for read routes) but not write access. This is a proposal for
the Owner/SA to confirm (§8 item 4), not force-fit without confirmation, since no
canonical doc names this feature's RBAC tier.

---

## 8. Owner decisions still needed

Kept deliberately minimal — most of this feature's shape is already determined by
the Owner's own multi-round clarification and this codebase's existing precedents.
Genuine open items:

1. **Web-only or also Mobile?** Recommended: **Web-only this round**, consistent
   with this session's own established precedent (`home-guest-content` and
   `admin-ai-prompts` were both explicitly Web-only, with Mobile parity deferred as
   its own separate future feature request each time). Nothing in this feature's
   design is Mobile-hostile — the public read endpoint is platform-agnostic — so
   Mobile parity remains a trivial, low-risk follow-up whenever wanted.
2. **How many products per keyword?** Recommended: **4**, matching this app's
   already-established display-cap convention in this exact spot
   (`home-guest-content`'s 4-pillar grid, `admin-ai-prompts`'s proposed 4-chip cap
   — both independently converged on 4 as "enough to feel substantial, not
   overwhelming" for a Home teaser section).
3. **How many keywords actively featured on Home at once?** Recommended: **3-4**,
   for the same "don't overwhelm the page" reasoning — Home already carries guest
   pillar cards (or the authenticated tasks/events/AI-suggestions/Deal/Business
   content) above/below this new section; a hard visitor-facing cap (independent of
   how many keywords Admin has configured as active — Admin may curate more than
   are shown, with the extra ones simply waiting in rotation) keeps the page
   readable. Exact number and whether "extra active keywords" rotate or are simply
   unused until an Admin deactivates one of the featured ones is SA's call to spec
   concretely.
4. **Admin RBAC tier** — proposed `PLATFORM_ADMIN` (§7); needs explicit Owner
   confirmation only because no canonical doc names it, not because there's a
   real ambiguity in the reasoning.
5. **Is AI-assisted keyword expansion (UC-05 step 3) required for this round, or
   is direct pass-through of the Admin's own keyword text as the literal Shopee
   search query acceptable to start?** This is the one place the feature name
   ("AI/search-driven") could mean two different build sizes: (a) minimal — treat
   the Admin's keyword text as the search query verbatim, zero LLM involvement,
   fully buildable with existing infra beyond the new Shopee port; or (b) richer —
   route each keyword through the existing Slice 04 `LLMProvider` first to expand/
   interpret it into a better query, which pulls in the existing AI cost-control
   rules (`aiRateLimit`, `OPENAI_API_KEY`/`LLM_MODEL` config, D11) as a dependency
   of a background job rather than a user-initiated action. Recommended: **start
   with (a)** — it satisfies "real products, not literal text" (the Owner's core
   correction versus the reverted `admin-ai-prompts` shape) without adding an LLM
   dependency to a scheduled job that isn't user-facing; add AI-query-expansion as
   a follow-up enhancement if plain keyword-to-Shopee-search-query mapping proves
   insufficient in practice. Flagged rather than assumed since the Owner's own
   framing explicitly mentions AI-assisted search.
6. **Click-through analytics** (does CHỌNAI want to record its own click count per
   product/keyword, separate from whatever Shopee's own affiliate dashboard
   already tracks)? Not requested, not built here (UC-07/AC2) — flagged as a
   natural, small follow-up only if the Owner wants CHỌNAI-side reporting
   independent of Shopee's own numbers.

None of the above block a READY-FOR-SA handoff — they're all either technical
defaults with a stated, justified recommendation (1-4, 6) or one genuine
scope-size fork (5) that changes how big Wave 1 is, not whether the feature is
buildable at all.

---

## 9. Explicit out-of-scope (this round)

- Reviving any part of the reverted `admin-ai-prompts` mechanism (literal-text
  chips) — this feature is a full behavioral replacement of that idea, not a
  variant of it.
- Making `PriceIngestionPort`/`ShoppingCatalogService`/`DealRadarService` real —
  G9 stays open for those (§1.4); only Shopee-catalog-backed keyword discovery is
  in scope.
- A dedicated public "browse products" screen on `/shopping` or `/deal` (§4) —
  Home only.
- Any CHỌNAI-side checkout/payment flow — purchases happen entirely on Shopee.
- Click-through analytics beyond what Shopee's own affiliate dashboard provides
  (§8 item 6).
- Mobile parity (§8 item 1).

---

**Status:** Documentation only, zero code changed, `docs/design.md` and
`docs/CHONAI_CODING_PACK/` not opened/touched. Per this task's explicit
instruction, not proceeding to or coordinating with UI/UX/SA/Backend/Frontend/
Tester — that remains the orchestrating session's/Owner's call.

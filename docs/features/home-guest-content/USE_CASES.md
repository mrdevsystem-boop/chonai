# Feature: Nội dung mặc định trên Home cho khách chưa đăng nhập (Default Home Content for Unauthenticated Guests)

**Feature slug:** `home-guest-content`
**Author:** `chonai-ba` subagent
**Date:** 2026-09-13 (last updated same day, draft 2 — Owner decisions locked)
**Status:** Proposal, scope locked — documentation only, no code changed by this agent.

**Revision history:**
- 2026-09-13 (draft 1): initial analysis, 3 candidate interpretations, 4 open questions
  raised to the Owner.
- 2026-09-13 (draft 2, this revision): Owner resolved the two genuine product-decision
  questions same-day: (1) proceed with **Interpretation A**, Interpretation C explicitly
  deferred/out-of-scope, not a blocker; (2) keep the existing `EmptyState` + "Đăng nhập →"
  CTA exactly as-is, new pillar cards go **below** it, not replacing or repositioning it.
  Items 3 (pillar copy/selection) and 4 (Mobile parity) were not genuine product-decision
  blockers, so the Owner asked this agent to make a reasonable call on both — done below,
  stated explicitly as this agent's own default, not a silent assumption. No remaining
  blocking ambiguity after this revision.

## Sources read before writing this doc

- `docs/AGENTIC_PROCESS.md`, `workthrough.md` (full history, including the `accept-invitation`
  feature's BA/SA entries, for terminology/format consistency).
- `docs/features/accept-invitation/USE_CASES.md` (structure/conventions reused: numbered
  sections, "Confirmed facts from code," Owner-decision framing, explicit out-of-scope list,
  stop-and-ask handling of open questions).
- `docs/CHONAI_CODING_PACK/01_DESIGN/User Web.dc.html` — the `home` entry's `purpose_vi`/
  `purpose_en`/`components`/`states` fields (full text quoted below).
- `docs/CHONAI_CODING_PACK/04_ENGINEERING/FINAL_AI_CODING_HANDOFF.md` — §"Known conflict,
  flagged not resolved" (Shopping/Deal Radar/Business/AI Memory pillar approval status).
- `docs/DECISIONS.md` (D1–D11, for the "technical default vs. genuine product decision"
  distinction this doc also applies).
- `MASTER_PRODUCT_GAP_AUDIT.md` — the "Public-first Web" locked decision row and its
  evidence trail.
- Code read directly: `apps/web/app/home/page.tsx` (current guest rendering, in full),
  `apps/web/lib/useCurrentFamily.ts` (the `allowGuest` mechanism and its own documented
  history — Phase 7B, Owner decision 2026-08-30), `apps/web/components/ui.tsx` (`Card`,
  `EmptyState`, `ErrorState` — exact exports), `apps/web/components/SearchInput.tsx`,
  `apps/api/src/shopping-catalog/shopping-catalog.controller.ts` and
  `.service.ts` (the only real "search" implementation found anywhere in the product),
  `apps/web/app/ai/page.tsx` (confirms it calls `useCurrentFamily()` **without**
  `allowGuest`).
- Full-repo grep for `từ khóa`, `trending`, `phổ biến`, `top search`, `default content`
  across every `.md` file in the project: **zero matches.**
- **Not read/touched:** `docs/design.md` (stale/unapproved draft for a different feature —
  not an input to this document, per the standing rule), anything under `apps/` was only
  read, never modified.

---

## Confirmed facts (not assumptions)

1. **Current guest behavior on Home**, `apps/web/app/home/page.tsx` lines 73–90: when
   `!isAuthenticated`, Home renders exactly three things — the "Trang chủ" `<h1>`, an
   `EmptyState` with the message `"Đăng nhập để xem việc, sự kiện và gợi ý dành riêng cho
   gia đình bạn."`, and a single `"Đăng nhập →"` link to `/auth/login`. The Deal Radar /
   Doanh nghiệp teaser cards (lines 135–165) only render inside `{family && (...)}` — i.e.
   only for an authenticated user who also has a family. Nothing else is shown to a guest
   today.
2. **No canonical design source describes any guest-facing content for Home.** The `home`
   entry in `User Web.dc.html` (line 619) reads in full: *"Trang chủ CHỌNAI — tổng quan
   việc/sự kiện hôm nay, gợi ý AI, Deal dành cho bạn, và nhắc nhở Doanh nghiệp. Cross-pillar,
   không còn là dashboard riêng của Family."* Every noun in that sentence (today's
   tasks/events, an AI suggestion, "Deal dành cho bạn," a "Doanh nghiệp" reminder) is
   defined only in terms of an authenticated user's own family/account data. There is no
   `guest`/`empty`/`public` state listed in the entry's `states` array, and no mention of
   trending content, keyword rankings, or marketing copy anywhere in the design pack.
3. **A full-repo grep of every `.md` file for "từ khóa" / "trending" / "phổ biến" / "top
   search" / "default content" returns zero matches.** The Owner's "top các từ khóa mọi
   người tìm" request was never previously logged as a canonical requirement, use case, or
   open issue anywhere in this project's documentation. This feature has no prior BA/SA
   record to build on — this is a first draft, not a continuation.
4. **"Public-first Web" is a locked, evidenced Owner decision** (`MASTER_PRODUCT_GAP_AUDIT.md`,
   decisions table): *Web is public-first — `/home` renders a public guest shell + login CTA
   — live-verified.* This is reinforced by `useCurrentFamily.ts`'s own code comment (Phase
   7B, Owner decision 2026-08-30): *"Web/App mặc định KHÔNG cần đăng nhập. Chỉ yêu cầu đăng
   nhập khi người dùng đi vào tính năng cần tài khoản, đặc biệt Family Management."* — and
   the concrete consequence that `allowGuest: true` is passed **only** by Home; every other
   screen (`/tasks`, `/deal`, `/settings/business`, `/ai`, `/family`, `/calendar`, etc.) calls
   `useCurrentFamily()` without it, so those screens still call `/families` unconditionally
   and a guest hitting them gets a real `401` → the existing `apiFetch` interceptor appends
   `?returnTo=<path>` and redirects to `/auth/login`. **This means a guest clicking through
   from a Home teaser card into any of those deeper feature pages will still be bounced to
   login — that is the correct, existing, intended behavior app-wide, not a bug this feature
   needs to avoid.** The only hard requirement this feature must satisfy is that **Home
   itself**, and whatever new guest content it adds, never triggers that 401/redirect cycle
   on Home's own load.
5. **No search feature — of any kind — exists anywhere that could back a literal "top
   searched keywords" teaser.** Full search of `apps/web`, `apps/admin`, `apps/api`,
   `apps/mobile` for search-related code found:
   - `apps/web/components/SearchInput.tsx` / `apps/admin/components/SearchInput.tsx` — a
     generic, purely client-side filter-input component (`role="searchbox"`, controlled
     `value`/`onChange`/`onClear` props only). It is reused across `/tasks`, `/shopping`,
     `/calendar`, `/checklists`, `/audit-logs`, `/ai` (Admin) to filter an already-loaded
     list in memory or via a query param sent straight to a CRUD list endpoint. **It stores
     no query history and computes no popularity/frequency ranking anywhere.**
   - `apps/api/src/shopping-catalog/{controller,service}.ts` (`GET /shopping/products?q=`)
     — the CHỌNAI Shopping pillar's product-catalog search (name `ILIKE` + category/brand/
     price filters, sort by `newest` or `dealScore`). This is the only endpoint in the
     entire codebase that resembles "search" in a product sense. Two disqualifying facts:
     (a) **the whole controller is behind `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)`
     — a guest cannot call it at all**, would get a `401` immediately; (b) it has no
     query-logging/analytics table anywhere in its schema or service code — there is no
     mechanism, existing or partial, that could answer "what are people searching for," only
     a per-call product filter.
   - `FINAL_AI_CODING_HANDOFF.md`'s own "Known conflict, flagged not resolved" section
     states explicitly: *"Shopping (product/deal), Deal Radar, Business, and AI Memory have
     no approved API/DB spec — only design-level intent... marked PROPOSED, not APPROVED.
     The coding agent must not treat a PROPOSED contract as approved."* Even though the
     Shopping Catalog module above was subsequently built (per the "Local Product Completion
     Phase" note in `home/page.tsx`'s own header comment, Slice 06/07), its origin as a
     PROPOSED-not-APPROVED pillar means **any further expansion of it — e.g., making it
     guest-accessible, or adding trending/popularity tracking on top of it — is new,
     unapproved pillar-level scope**, not a small extension of an already-locked contract.
6. **Conclusion from facts 3–5:** the literal reading of "top các từ khóa mọi người tìm"
   (a dynamic ranking of real search-query frequency) has **no existing data source
   anywhere in CHỌNAI** — Web, Admin, or Mobile. Building it for real would require, at
   minimum: (a) a new query-logging/analytics table and write path on every search-capable
   endpoint, (b) an aggregation/ranking job or query, (c) a **new guest-accessible** read
   endpoint (since every current search-adjacent endpoint is auth-gated), and (d) since the
   only genuine "search" in the product today is the Shopping Catalog pillar, which is
   itself PROPOSED-not-APPROVED — a decision about which pillar(s) this trending signal would
   even be computed from. None of this is a documentation-only or small-code interpretation;
   it is new, unapproved product/data-architecture scope. Per this project's standing
   "stop-and-ask on decision gaps" rule, this is **not decided here** — see Open Questions.

---

## Actors

- **Guest / Unauthenticated Visitor** (new actor name for this feature; not previously
  named in any other feature doc, since `accept-invitation` and prior features assumed an
  authenticated actor). Defined as: a Web visitor with `isAuthenticated === false` per
  `useCurrentFamily({ allowGuest: true })` — i.e., no access token present. This is
  explicitly the actor Home's Public-First decision (Confirmed Fact 4) exists to serve, and
  this feature must keep serving without requiring login at any point on Home itself.
- No other actor is introduced. Family Owner/Member/Admin behavior on Home
  (`isAuthenticated === true`, with or without a family) is **unchanged** by this feature —
  out of scope, not re-specified here.

---

## Candidate interpretations of "default content"

The Owner's own phrasing ("hiển thị nội dung mặc định giống như top các từ khóa mọi người
tìm") names a specific example (trending search keywords) but the underlying ask is broader
("default/informational content for a guest"). Three candidate interpretations, from
lowest-risk/buildable-now to the literal reading:

### Interpretation A — Static curated pillar-highlight cards (SELECTED, Owner decision, 2026-09-13)

A small set of static, hand-authored cards introducing CHỌNAI's existing pillars — e.g.
"Khám phá AI," "Deal Radar," "Gia đình," "Doanh nghiệp" — using copy CHỌNAI already has
(the same pillar names/descriptions already used in the authenticated Deal/Doanh nghiệp
teaser cards on this same page, plus the AI and Family pillars). No new data source, no new
API call, no new backend endpoint. Content is authored directly in the Vietnamese Web
codebase (a constant array of `{title, description, href}`), not fetched.

- **What it requires technically:** a static array in `apps/web/app/home/page.tsx` (or a
  small sibling constants file), rendered with the existing `Card` component in the existing
  guest branch, each card linking to the corresponding pillar page (`/ai`, `/deal`,
  `/settings/business`) or to `/auth/login` for a pillar that has no public page. Zero new
  components, zero new design tokens, zero new backend work.
- **Already in-scope/buildable without any new Owner decision:** yes, entirely. It reuses
  content, components, and pillar names that already exist and are already shown to
  authenticated users on this exact page.
- **What would require a new Owner decision:** only the exact wording/selection of which
  pillars to feature and their exact copy (a content/UI-UX detail, not a product-scope
  question) — see UI/UX's Step 2 job, not this document's. **Resolved this revision:** the
  Owner asked this agent to make a reasonable default call rather than leave it open — see
  "Owner decisions locked, draft 2" below.
- **Owner decision, 2026-09-13 (locked):** Interpretation A is **selected** as this
  feature's scope. Not a recommendation anymore — build against this.

### Interpretation B — Dynamic "popular/trending Shopping products" teaser

A teaser reusing the Shopping Catalog's existing `sort=newest` or `sort=deal_score` query
(Confirmed Fact 5) to show a small "sản phẩm nổi bật" (featured products) strip on Home for
guests, approximating "what's popular" without literal search-frequency analytics.

- **What it requires technically:** a **new, guest-accessible** read endpoint or a
  guest-safe carve-out of the existing `GET /shopping/products` route (today gated by
  `JwtAuthGuard` — Confirmed Fact 5), plus a decision on what "popular" means here (`newest`?
  `dealScore`? some other ranking?) since no actual popularity/click/purchase-count field
  exists on the `Product` entity today.
- **Already in-scope/buildable without a new Owner decision:** **no.** Removing/relaxing
  `JwtAuthGuard` from a live, shipped endpoint is a security-surface change to an existing
  contract and, per Fact 5, an expansion of a pillar (Shopping) that was itself never
  API/DB-approved in the first place — this is new scope requiring an explicit Owner call,
  not a UI-only change.
- **Verdict:** plausible as a *future* direction if the Owner wants Home to feel more
  "product-forward" for guests, but **not buildable this round** without a new decision on
  (a) whether Shopping Catalog data may be exposed to unauthenticated visitors at all, and
  (b) what "popular" is computed from. Not recommended as this round's default.

### Interpretation C — Literal "top từ khóa tìm kiếm" (DEFERRED, Owner decision, 2026-09-13 — explicitly out-of-scope, not a blocker to this feature)

Exactly what the Owner's example wording describes: a ranked list of the most frequently
searched terms across the product, refreshed dynamically, shown to guests as social proof /
discovery aid.

- **What it requires technically:** per Confirmed Facts 5–6 — a wholly new
  query-logging/analytics subsystem (write path on every search interaction, an aggregation
  job, storage, a new guest-accessible read endpoint), and a decision on which pillar's
  searches would even be tracked, since the only real search in the product (Shopping
  Catalog) is itself an unapproved-at-the-database-contract-level pillar.
- **Already in-scope/buildable without a new Owner decision:** **no, not even close.** This
  is a brand-new, currently-nonexistent data source and analytics capability — not a small
  extension of anything that exists. Building it would mean inventing a whole new
  product/data-architecture decision (what counts as a "search," what gets logged, privacy/
  retention of query logs, which pillar backs it) entirely on this agent's own authority,
  which is explicitly outside a BA subagent's mandate (per `chonai-ba.md`: "Do NOT invent an
  answer to a genuine product/vendor/API/DB decision — list it here and stop").
- **Verdict:** **not buildable this round under any interpretation of existing scope.**
- **Owner decision, 2026-09-13 (locked):** explicitly **deferred, out-of-scope** for this
  feature — not chosen, and confirmed **not a blocker** to shipping Interpretation A. If the
  Owner wants this later, it must be raised as its own separate feature request with its own
  product/data-architecture decision (what to track, privacy/retention, which pillar); this
  document does not carry it forward as an open item.

---

## Use cases (Interpretation A — locked, Owner-selected scope)

The Owner confirmed Interpretation A on 2026-09-13 (see "Owner decisions locked, draft 2"
below). UI/UX (Step 2) and SA (Step 3) may proceed directly against the use cases below.

### UC-HOMEGUEST-01 — Guest sees default pillar-highlight content on Home

- **Actor:** Guest / Unauthenticated Visitor.
- **Preconditions:** Visitor has no valid access token (`hasAccessToken()` returns false);
  visitor navigates to `/home` (or `/`, which redirects to `/home` per existing routing).
- **Main flow:**
  1. Visitor loads `/home` with no session.
  2. `useCurrentFamily({ allowGuest: true })` resolves `isAuthenticated = false` without
     calling `/families` (existing behavior, unchanged).
  3. Home renders, in order (Owner-locked ordering, draft 2): the "Trang chủ" title
     (unchanged), the existing `EmptyState` message + `"Đăng nhập →"` CTA **exactly as-is,
     in its current position** (not replaced, not repositioned), and **below it**, a new
     section of static pillar-highlight `Card`s for the same four pillars already shown
     lower on this page to authenticated users — **"Khám phá AI," "Deal Radar," "Gia
     đình," "Doanh nghiệp"** (locked selection, see "Owner decisions locked, draft 2") —
     each with a one-line Vietnamese description consistent with the copy already used for
     the authenticated Deal/Doanh nghiệp cards on this same page, and a `→` link.
  4. No API call is made for this new content — it renders immediately, with no
     loading/skeleton state needed.
- **Alternate/exception flows:** None. Because the content is static and client-authored,
  there is no error/offline/empty state to design for this section specifically (unlike the
  authenticated tasks/events data above it, which retains its own existing error handling,
  untouched).
- **Postconditions:** Guest sees informative, on-brand content instead of a near-empty page;
  zero additional network requests were made; the existing `EmptyState`/login-CTA content is
  unchanged and still appears above the new section (Owner-locked, draft 2 — not
  consolidated, not repositioned).
- **Acceptance criteria:**
  - AC1: For `isAuthenticated === false`, Home renders the new pillar-highlight cards
    section without making any additional `apiFetch` call beyond what guest Home already
    makes today (i.e., none — Confirmed Fact 1/4).
  - AC2: No 401 is ever triggered by this new content, on any load, verified by inspecting
    network calls made from a logged-out session.
  - AC3: All new copy is Vietnamese-only, consistent with the project's closed VI/EN Gate.
  - AC4: The section uses only the existing `Card` component and existing design tokens
    (`var(--color-*)`, `var(--spacing-*)`, `var(--font-*)`) — no new component, no new token.
  - AC5: Content renders correctly at 1440px, 768px, and 375px viewport widths, reusing the
    existing `repeat(auto-fit, minmax(...,1fr))` responsive grid pattern already used
    elsewhere on this same page (lines 101–110 of `home/page.tsx`) rather than a new
    hardcoded breakpoint.
  - AC6: This section is never shown to an authenticated visitor (`isAuthenticated ===
    true`) — it is guest-only content, not a general marketing section.
  - AC7 (new, draft 2): the existing `EmptyState` + `"Đăng nhập →"` CTA renders unchanged,
    in its current position, **above** the new pillar-cards section — never removed, never
    replaced, never reordered below the new content.
  - AC8 (new, draft 2): the pillar-cards section shows exactly the four pillars "Khám phá
    AI," "Deal Radar," "Gia đình," "Doanh nghiệp" (locked selection), with copy consistent
    in tone/length with the existing authenticated Deal/Doanh nghiệp cards on this same
    page.

### UC-HOMEGUEST-02 — Guest follows a pillar-highlight card into a protected feature

- **Actor:** Guest / Unauthenticated Visitor.
- **Preconditions:** UC-HOMEGUEST-01 has rendered; guest clicks a card whose target page
  (`/ai`, `/deal`, `/settings/business`, or similar) is **not** itself guest-accessible
  (Confirmed Fact 4 — every page besides Home calls `useCurrentFamily()` without
  `allowGuest`).
- **Main flow:**
  1. Guest clicks a pillar card, e.g. "Khám phá AI."
  2. Browser navigates to `/ai`.
  3. `/ai`'s own `useCurrentFamily()` call (no `allowGuest`) fires `/families`
     unauthenticated, receives `401`, and the existing `apiFetch` interceptor redirects to
     `/auth/login?returnTo=%2Fai` (existing, unchanged mechanism, per Confirmed Fact 4).
  4. Guest logs in or registers, then lands back on `/ai` per the existing `returnTo`
     mechanism.
- **Alternate/exception flows:** None new — this flow is identical to how any other
  existing internal link already behaves for a guest today; this feature does not change
  it.
- **Postconditions:** Guest reaches the intended feature after authenticating; no new
  redirect logic was written for this feature.
- **Acceptance criteria:**
  - AC1: Clicking a pillar-highlight card never itself throws an unhandled error or blank
    page for a guest — it either lands on a genuinely public page (if the design later adds
    one) or correctly triggers the existing login-redirect-with-`returnTo` flow.
  - AC2: This feature introduces **no new** auth/redirect code — AC1 is satisfied purely by
    relying on the existing, already-tested `apiFetch` 401 interceptor and `returnTo`
    mechanism (same pattern documented and reused in `accept-invitation`'s own analysis of
    this mechanism).

---

## Non-functional requirements

- **Public-First / zero-login access (hard requirement):** consistent with the locked
  Public-First decision (Confirmed Fact 4), this new content must render for a guest with
  **zero** authentication and **zero** additional network calls beyond what guest Home
  already makes. It must never be the cause of a 401→login redirect on Home's own load —
  that would directly regress the very decision this feature is extending.
  `useCurrentFamily({ allowGuest: true })`'s existing pattern (skip the call entirely for a
  guest, rather than call-and-catch-the-401) is the standing precedent to follow for any
  future data-backed version of this content; a static-content version (Interpretation A)
  satisfies this trivially by making no call at all.
- **Vietnamese-only copy:** all new strings must be Vietnamese, per the project's closed
  VI/EN Gate (no exceptions found or granted for this feature).
- **Responsive:** must render correctly at 1440px (desktop), 768px (tablet), and 375px
  (mobile) viewport widths, reusing Home's existing `auto-fit`/`minmax` grid convention
  rather than introducing a new hardcoded breakpoint (mirrors the existing responsive
  comment already in `home/page.tsx`, lines 92–100).
- **Component/token reuse:** must reuse existing components (`Card`, the existing
  action-primary link pattern already used for `"Đăng nhập →"` and `"Xem tất cả nhiệm vụ
  →"`) and existing design tokens only. No new component, no new color, no new spacing
  token — matching the precedent set by `accept-invitation`'s own UI/UX step ("Zero new
  components. Zero new design tokens.").
- **No new backend dependency:** Interpretation A requires zero new API endpoints, zero
  schema changes, zero new vendor. (This NFR does not apply if the Owner instead selects
  Interpretation B or C — both would introduce new backend scope, explicitly flagged above.)
- **Guest/authenticated content isolation:** the new section must be guest-only (per
  UC-HOMEGUEST-01 AC6) — it is not a general-purpose marketing section shown to everyone,
  to avoid cluttering the authenticated Home experience that already has its own
  tasks/events/AI/Deal/Business content.

---

## Explicit out-of-scope (this round, Owner-confirmed final, draft 2)

1. **Any dynamic, data-backed "trending" or "popular" signal of any kind** (Shopping
   products, search terms, or otherwise) — Interpretation B, and Interpretation C
   (literal "top từ khóa tìm kiếm") most directly. **Owner-locked, draft 2: Interpretation
   C is explicitly deferred, not built, not a blocker to this feature** — see
   Interpretation C's updated verdict above. If wanted later, it is its own separate
   feature request with its own product/data decision.
2. **Any change to the Shopping Catalog module's authorization** (`JwtAuthGuard` on
   `ShoppingCatalogController`) — untouched by Interpretation A.
3. **Any new backend endpoint, table, or migration** — Interpretation A is Web-only, static
   content.
4. **Repositioning, replacing, or consolidating the existing guest `EmptyState`/"Đăng nhập
   →" CTA.** **Owner-locked, draft 2:** it stays exactly as-is, in its current position; the
   new pillar-cards section is purely additive, rendered below it (§ UC-HOMEGUEST-01 AC7).
5. **Any Mobile (Flutter) implementation.** **Owner-locked, draft 2 (this agent's own
   reasonable default call, per the Owner's explicit request to resolve this rather than
   leave it open — not a silent assumption):** this feature is **Web-only this round**.
   Mobile's `TrangChuScreen` (confirmed to already implement its own guest state per
   `MASTER_PRODUCT_GAP_AUDIT.md`'s "Public-first Mobile" row) is explicitly **not** touched
   or given equivalent static pillar content in this pass. A Mobile-parity pass, if wanted,
   would be its own follow-up feature request through this same pipeline.

---

## Owner decisions locked, draft 2 (2026-09-13) — resolves all 4 items draft 1 raised

1. **Interpretation selected: A (static curated pillar-highlight cards).** Interpretation C
   (literal dynamic trending-search-keyword analytics) is **explicitly deferred /
   out-of-scope**, confirmed **not a blocker** to this feature — see Interpretation C's
   verdict above and § Out-of-scope item 1. Interpretation B was not chosen either (not
   separately re-raised by the Owner; treated as not selected, same as C, since only A was
   named).
2. **CTA placement: kept exactly as-is.** The existing `EmptyState` + `"Đăng nhập →"` CTA is
   unchanged, in its current position; the new pillar-cards section is added **below** it,
   purely additive — see UC-HOMEGUEST-01 (main flow step 3, AC7) and § Out-of-scope item 4.
3. **Pillar selection/copy (this agent's own reasonable default, per the Owner's explicit
   request to resolve rather than leave open — stated plainly, not a silent assumption):**
   reuse the **exact same four pillars** already shown to authenticated users lower on this
   same Home page and elsewhere in this codebase — **"Khám phá AI," "Deal Radar," "Gia
   đình," "Doanh nghiệp"** — with per-card copy consistent in tone/length with the existing
   authenticated Deal/Doanh nghiệp `Card`s already on this page (see UC-HOMEGUEST-01 AC8).
   This is a content default UI/UX may still refine in Step 2; it is not re-opened as a
   product-decision question.
4. **Mobile parity (this agent's own reasonable default, same basis as item 3):** explicitly
   **not in this round** — Web-only this pass. Mobile's `TrangChuScreen` guest state is left
   untouched; a Mobile-parity pass would need its own separate feature request through this
   same pipeline (see § Out-of-scope item 5).

**No remaining blocking ambiguity.** All four items draft 1 raised are resolved above;
UI/UX (Step 2) may proceed directly against this document.

---

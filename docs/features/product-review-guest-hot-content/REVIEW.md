# Product Review — "Guest sees hot content, logged-in user gets personalization" principle

**Type:** BA review only. No code touched, no canonical docs modified, no other
pipeline step invoked. Produced in response to the Owner's design principle: *when a
guest (not logged in) visits Home, they should ALSO see "hot"/popular content
(what many people search for/want); once logged in, personalized content specific to
that user is layered on top.* Reviewed against CHỌNAI's 6 stated core pillars: AI
personal assistant; shopping & product comparison; price tracking & deal-hunting;
business support; family management; remembering user preferences/context.

**Method:** every claim below was re-verified against the actual current source this
session (not trusted from any summary) — `apps/web/app/home/page.tsx`,
`apps/web/app/deal/page.tsx`, `apps/web/app/settings/business/page.tsx`,
`apps/web/app/shopping/page.tsx`, `apps/web/app/family/page.tsx`,
`apps/web/app/ai/page.tsx`, the corresponding backend controllers
(`business.controller.ts`, `shopping-catalog.controller.ts`,
`deal-radar.controller.ts`), `apps/api/src/database/seed.ts`, and
`apps/api/src/database/entities/business-solution.entity.ts` — cross-checked against
`MASTER_PRODUCT_GAP_AUDIT.md` (§3 "Public-first"/"Family remains protected", §8
External Integration Gaps G9-G12, §12 Master Gap List, §13 "What must not be
changed") and `workthrough.md`'s `home-guest-content` and `admin-ai-prompts`
entries (2026-09-13/14).

---

## 1. AI personal assistant

**Current guest-facing content:** `apps/web/app/home/page.tsx` (guest branch, lines
125-195, shipped this session as `home-guest-content` Interpretation A) shows a
static "Khám phá AI" card linking to `/ai`. `/ai/page.tsx:13` calls
`useCurrentFamily()` **without** `allowGuest: true`, so a guest who taps the card
hits the existing 401→`returnTo` interceptor and is bounced to
`/auth/login?returnTo=/ai` — confirmed live in code, not assumed. The card itself is
static marketing copy ("Trợ lý AI gợi ý và hỗ trợ..."), not "hot" content in the
Owner's sense (not what real users are asking the AI, just a pillar teaser).

The **actual** mechanism the Owner asked for — admin-curated example/suggested
prompts a guest can see and tap *before* logging in — was requested, analyzed, and
architected this same session as feature `admin-ai-prompts`
(`docs/features/admin-ai-prompts/USE_CASES.md`, `ARCHITECTURE.md`). Owner decisions
already locked: Admin curates example prompts (not real search analytics), full
CRUD, public `GET /ai/suggested-prompts` (no auth), new `AiSuggestedPrompt` entity.
**Confirmed by grep: zero code exists yet** (`AiPromptsModule`/`AiSuggestedPrompt`/
`ai-suggested-prompts` — no hits anywhere in `apps/`). Status is BA+SA
documentation-complete, Backend/Frontend not yet dispatched.

**What "hot" would mean here:** exactly what `admin-ai-prompts` already specifies —
admin-picked example prompts, not live search-trend analytics (Interpretation C was
explicitly evaluated and rejected as needing a whole new query-logging subsystem
that doesn't exist).

**What happens for an authenticated user today:** real personalization already
exists and predates this review — `GET /ai/suggestions` (`ai.service.ts:370-382`) is
rule-based but genuinely computed from that family's real open-task count and
upcoming-event count, not generic. This already matches the second half of the
Owner's principle for this pillar.

**Gap classification: (b) BUILDABLE NOW.** The design work is done and
Owner-approved; only Backend (migration + `AiPromptsModule` + public endpoint) and
Frontend (Admin CRUD screen + Home guest chip row + Admin-curated fallback for
`suggestions.length === 0` in the authenticated view) remain. No vendor, no new
product decision needed.

---

## 2. Shopping & product comparison

**Current guest-facing content:** none, and structurally cannot be reached even by
URL-guessing. `apps/api/src/shopping-catalog/shopping-catalog.controller.ts:13-14`
puts `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)` on the **entire controller**
— `GET /shopping/products` (search), `GET /shopping/products/:id`, merchant-prices,
and compare are all 401 for a guest, confirmed by reading the controller directly.
On top of that, `apps/web/app/shopping/page.tsx` is the **Family Shopping List**
(Slice 02 pillar — a household grocery/errand list), not the Shopping-catalog
pillar at all (confirmed by its own header comment: "Family Shopping List, not the
CHỌNAI Shopping pillar"). A dedicated Web product-browse/compare screen for the
Shopping pillar **does not exist and was never built** —
`MASTER_PRODUCT_GAP_AUDIT.md` §4 confirms this is compliant, not a gap: "canonical
spec explicitly says DEFERRED / NOT MVP... do not create one." Mobile has the real
browse/detail/compare screens (`product_list_screen.dart` etc.), all
auth-gated.

**What "hot" would mean here, given the real data model:** `shopping_catalog`'s
`aiScore`/`dealScore` fields (seed.ts:263-319) are static seeded numbers per
product, not derived from any real usage or price-tracking signal — the same class
of fact as Business's `trustedByCount` (see pillar 4). There is no real
price-ingestion vendor; `PriceIngestionPort` is confirmed stubbed
(`MASTER_PRODUCT_GAP_AUDIT.md` §8, G9: "Merchant/price-data ingestion source
unnamed... Not engineering-actionable"). Any "trending/hot products" shown to a
guest today would necessarily be either (a) the same static seed rows relabeled as
if they were real popularity data — which this project's own standing rule against
fabricating data forbids — or (b) require a Web browse screen that is itself
out-of-scope by a locked Owner/canonical decision (`MASTER_PRODUCT_GAP_AUDIT.md`
§13: "Web Shopping stays deferred/not-built").

**What happens for an authenticated user today:** no personalization at all beyond
generic search/filter/compare against the shared seed catalog — every user sees
the identical product set, sorted by the same static `aiScore`/`dealScore`, not by
that user's own behavior or preferences.

**Gap classification: (c) BLOCKED — external + structural.** Two independent
blockers, either one sufficient on its own: (1) no real price/product-popularity
data source exists (G9, vendor decision); (2) even setting that aside, a Web
product-browse surface for guests would mean reopening the locked "Web Shopping
stays deferred" decision, which is its own separate product-scope question, not an
engineering task.

---

## 3. Price tracking & deal-hunting (Deal Radar)

**Current guest-facing content:** none. `apps/web/app/deal/page.tsx` doesn't call
`useCurrentFamily()`, but every route it calls (`GET /deal-radar/watchlist`, and
transitively `GET /shopping/products/:id` for card data) sits behind
`@UseGuards(JwtAuthGuard, ...)` on `deal-radar.controller.ts:15-16` and
`shopping-catalog.controller.ts:13-14` — a guest hitting `/deal` gets a 401 on the
first fetch and is redirected to login via the existing interceptor (this matches
`MASTER_PRODUCT_GAP_AUDIT.md` §4's screen matrix, which marks `dealRadar` (Web)
"Protected"). Home's guest pillar card for "Deal Radar" links to `/deal`, which
therefore only ever shows the login CTA to a guest, not a preview of any deal
content.

**What "hot" would mean here, given the real data model:** Deal Radar's own page
comment is explicit and honest about the current state: "seeded data only (Owner
Decision 1)... Read-only." There is no real merchant/price feed —
`PriceIngestionPort` is the same confirmed stub as pillar 2 (G9). "Hot deals for
guests" would require exactly the missing real price-ingestion vendor; showing
guests the demo watchlist/seed price-history as if it were live "trending deals"
would misrepresent stub data as real market signal.

**What happens for an authenticated user today:** the watchlist is real
per-user data (items the user personally added, structurally scoped by
`user.userId` — confirmed in `deal-radar.controller.ts:25-26`), so in a narrow
sense this pillar's authenticated view *is* already "personalized" — but only
because it shows literally nothing except what that user manually added, not
because it's computed from any inferred preference. There's no generic/"what
people are watching" layer beneath it for the same reason pillar 2 has none.

**Gap classification: (c) BLOCKED — external.** Same root blocker as pillar 2
(G9, unnamed price/merchant vendor) — not engineering-actionable until that
business decision is made.

---

## 4. Business support

**Current guest-facing content:** none today, but for a different reason than
pillars 2-3 — there is no missing vendor here, only a guard on one read endpoint.
`apps/api/src/business/business.controller.ts:13-14` puts
`@UseGuards(JwtAuthGuard, MutationRateLimitGuard)` on the whole controller,
including `GET /business/solutions` — a plain read of a static, already-complete
seed catalog. `apps/web/app/settings/business/page.tsx` doesn't call
`useCurrentFamily()` either, but the same guard means a guest gets 401→redirected
to login before ever seeing the catalog. Home's guest pillar card for "Doanh
nghiệp" links to `/settings/business`, which — like Deal Radar — currently shows a
guest only the login screen, never a preview.

**What "hot"/generic content would mean, given the real data model:** the seed
catalog is real, named, complete data — 7 solutions (MISA AMIS, MISA SME.NET,
Meinvoice.vn, MISA eSign, MISA Salary, FastWork, Bravo) each with a name, vendor,
category, price, `aiFitScore`, `rating`, and `trustedByCount`
(`seed.ts:362-370`). **However, `business-solution.entity.ts:4-6`'s own code
comment states plainly: "seeded/demo catalog only (Owner Decision 5)...
`aiFitScore`/`rating`/`trustedByCount` are static seeded values — never
computed. No real catalog-maintenance process exists."** `trustedByCount` reads
as "236 doanh nghiệp tin dùng" in the UI (`ComparisonTable.tsx:54`) but is not a
real usage/adoption count from any telemetry — it is admin-entered marketing
copy, exactly the same category of fact as `home-guest-content`'s already-decided
Interpretation A (static curated content) vs. Interpretation C (fabricated
live-analytics) distinction. Showing this list to guests, sorted by
`aiFitScore`/`trustedByCount`, as "phần mềm được nhiều doanh nghiệp lựa chọn" is
honest **only if presented as admin-curated/editorial content** (which is what it
actually is), not as real-time popularity — the same honesty bar this project
already applies elsewhere.

**What happens for an authenticated user today:** no personalization at all —
every logged-in user sees the identical 7-solution list, sorted the same way; the
AI advisor (`POST /ai/business/advisor`) is a single-shot, non-persisted chat with
no stored profile/preference influencing its answer (`Owner Decision 7`, confirmed
in the page's own comment). So today, Business is undifferentiated for guest vs.
authenticated in exactly the way the Owner's principle says it shouldn't be — not
because personalization is technically hard, but because nobody has built it yet
either way.

**Gap classification: (b) BUILDABLE NOW, with one small, honest scoping decision
needed.** Unlike pillars 2-3, no vendor or missing data is in the way — the catalog
already exists, is complete, and is real (if static) content. The only change
needed is making `GET /business/solutions` (read-only, no `familyId`/user data)
reachable without a JWT — a narrow, reviewable security-surface change (same shape
as `admin-ai-prompts`'s new public `GET /ai/suggested-prompts` endpoint, already
Owner-approved this session for an analogous reason). Framing must stay honest:
present as "gợi ý phần mềm" (curated/editorial), consistent with how
`trustedByCount` is already disclosed in code comments as static, not as
"most popular right now."

---

## 5. Family management

**Current guest-facing content:** none, and this is a locked, deliberate Owner
decision, not an oversight. `apps/web/app/family/page.tsx:29` calls
`useCurrentFamily()` **without** `allowGuest: true` (contrast with
`home/page.tsx:35`, which explicitly passes `{ allowGuest: true }`) — confirmed by
direct comparison of the two call sites. `MASTER_PRODUCT_GAP_AUDIT.md` §3 lists
"**Family remains protected**" as an explicit Owner decision (opposite of the
Public-first Web/Mobile decisions for Home), and §13 ("What must not be changed")
repeats it verbatim: "Family authentication gate — must remain protected on both
Web and Mobile," "without a new, explicit Owner decision."

**What "hot"/generic content would mean here:** structurally, nothing meaningful.
Family data (members, tasks, shared calendar) is inherently private to one
household — there is no cross-user "popular family setup" concept that would make
sense to show a stranger, unlike a shopping catalog or software list. The Home
guest pillar card for "Gia đình" already reflects this correctly: it's static
marketing copy about the feature ("Quản lý thành viên, việc nhà và lịch chung"),
not an attempt at generic content preview, and clicking it correctly routes into
the protected `/family` gate.

**What happens for an authenticated user:** fully personalized by construction —
every family screen only ever shows *that* family's real members/tasks/calendar,
never generic content. This already fully satisfies the "personalized once logged
in" half of the principle; there is no "hot content" half to add.

**Gap classification: (d) STRUCTURALLY N/A.** The principle doesn't apply by the
pillar's own nature (private-by-design), and the Owner has independently locked
Family as protected for unrelated reasons (privacy/security), which this review
does not propose reopening.

---

## 6. Remembering user preferences/context (AI Memory)

**Current guest-facing content:** none. This lives at
`apps/web/app/settings/ai-memory/page.tsx` and `settings/preferences/page.tsx`,
both under the always-protected `/settings/*` tree (no `allowGuest` path exists
anywhere in Settings). `MASTER_PRODUCT_GAP_AUDIT.md` §4/§6 marks both `PARTIAL`
for an unrelated reason (the connected-retailer-accounts OAuth sub-feature is
entirely unbuilt — G12, vendor/OAuth decision needed) — not something this review
proposes touching.

**What "hot"/generic content would mean here:** by definition, none. This pillar's
entire value is "what does *this specific person* prefer/have told the AI before"
— there is no version of "what do most people prefer" that is coherent for a
guest, since preferences are inherently individual, not aggregable into a public
"trending preference" the way a product catalog can have a trending item. This is
the same structural shape as Family (pillar 5): personal-by-nature, not merely
access-controlled by policy.

**What happens for an authenticated user:** real, user-specific data — stored
preferences and AI-conversation memory tied to that user's own account
(unaffected by this review; not re-verified in depth since it's out of scope for
the guest-content question).

**Gap classification: (d) STRUCTURALLY N/A.** Same reasoning as Family — the
Owner's principle is about generic/aggregate content standing in for missing
personalization; a pillar whose entire premise *is* personalization has nothing
generic to substitute before login.

---

## Consolidated summary table

| Pillar | Current guest content | Current authenticated personalization | Gap classification | Recommendation |
|---|---|---|---|---|
| AI personal assistant | Static "Khám phá AI" teaser card only; tapping it 401s → login (no admin-curated prompts live yet) | Real: `GET /ai/suggestions` computed from that family's actual open tasks/events | **(b) Buildable now** | Dispatch Backend+Frontend for the already-approved `admin-ai-prompts` feature (`AiPromptsModule`, public `GET /ai/suggested-prompts`, Home guest chip row) |
| Shopping & product comparison | None — controller is 401-for-all; no Web browse screen exists at all (locked deferred) | None — same static seed catalog, same `aiScore`/`dealScore` for every user | **(c) Blocked — external + structural** | No action until (1) a real price/product vendor is named (G9) and (2) the Owner explicitly reopens the locked "Web Shopping deferred" decision |
| Price tracking / Deal Radar | None — controller is 401-for-all; guest pillar card dead-ends at login | Narrow: shows only items the user personally added, no generic "trending deals" layer | **(c) Blocked — external** | No action until a real merchant/price-ingestion vendor is named (G9) |
| Business support | None — controller is 401-for-all, despite the catalog itself being complete, real, static data | None — identical 7-solution list and AI advisor for every user, no stored profile influence | **(b) Buildable now** | Make `GET /business/solutions` public (narrow, reviewable guard change); present the seeded list to guests honestly as admin-curated ("gợi ý"), not as live popularity, echoing the existing `trustedByCount`-is-static disclosure already in code |
| Family management | Static marketing teaser card only, by design; `/family` itself locked protected | Full — every screen is already that family's real, private data | **(d) N/A** | None — matches the Owner's own separately-locked "Family remains protected" decision; do not reopen |
| Remembering preferences/context (AI Memory) | None; entire pillar sits under protected Settings | Real, individual preference/memory data per user | **(d) N/A** | None — pillar is personal-by-definition; no generic substitute is coherent |

---

## Prioritized recommendation list

Ranked buildable-now first, blocked-external last, N/A noted but not actioned:

1. **AI personal assistant — dispatch `admin-ai-prompts` to Backend/Frontend.**
   Already fully speced and Owner-approved (BA `USE_CASES.md` + SA
   `ARCHITECTURE.md`, both done this session); zero new product decision needed.
   Directly closes the Owner's stated example ("hot content many people search
   for") for the one pillar it was explicitly designed for.
2. **Business support — propose making `GET /business/solutions` publicly
   readable, honestly framed as curated content.** Requires one narrow new Owner
   decision (a scoped exception to the "everything behind JwtAuthGuard" default,
   precedented by `admin-ai-prompts`'s own new public endpoint this session) —
   not a vendor/data blocker, purely a security-surface + copy-framing call.
   Would need a short BA/SA pass of its own before building (not done here, per
   this task's scope).
3. **Shopping & product comparison — no engineering action until G9 is
   resolved**, and even then, reopening "Web Shopping stays deferred" is a
   separate decision from the guest-content question. Flag to Owner as blocked,
   not actionable now.
4. **Price tracking / Deal Radar — no engineering action until G9 is
   resolved.** Same underlying blocker as Shopping; do not fabricate "hot deals"
   from seed/demo data in the meantime.
5. **Family management — no action.** Matches an existing, independently locked
   Owner decision; this review does not recommend reopening it.
6. **Remembering preferences/context — no action.** Structurally personal;
   nothing to build under this principle.

---

## Genuine open question for the Owner

Only one recommendation above (#2, Business) proposes something not already
covered by an existing locked decision or an existing blocked-external item: **is
the Owner willing to make `GET /business/solutions` a public (no-login) read
endpoint, on the understanding that the "hot"/"popular" framing shown to guests
would be honestly presented as admin-curated/static content (matching what
`trustedByCount`/`aiFitScore` already are today — seeded, not live), not as real
usage analytics?** If yes, this becomes a normal BA→SA→Backend→Frontend pass, same
shape as `admin-ai-prompts`. If no, Business joins Shopping/Deal Radar as
guest-inaccessible by design, and this pillar's part of the Owner's principle
would need to wait for a real usage-telemetry mechanism instead (a larger,
separate feature).

# USE_CASES.md — `admin-ai-prompts`

**Feature:** Admin-curated example/suggested AI prompts, shown as default content
so a Home page (guest or a user with no personalized AI suggestions yet) is
never empty.

**Status:** BA use-case documentation, Owner decisions locked. Not yet designed
(UI/UX), not yet architected (SA), not yet built. This document supersedes the
Item‑1 analysis in `docs/features/admin-content-management-review/REVIEW.md`
(that file remains as the review record; this is the formal feature spec).

**Owner decisions locked in (2026-09-14), not re-litigated here:**
1. Interpretation (b) confirmed: Admin curates a list of example/suggested AI
   prompts. This is **not** real search-analytics/trending-keywords — that
   interpretation is explicitly out of scope (see §13).
2. This is the **first-ever Admin write-capability**, explicitly approved as
   an intentional, narrowly scoped exception to the "Admin remains read-only"
   boundary — scoped to this one new resource only, not a general reopening
   of C16 for Users/Families or any other existing resource.
3. The public read endpoint (consumed by guest/consumer Home) requires **no
   authentication** — consistent with Home's existing Public-First posture
   (the same posture that already lets a guest load `/home` and see the
   `home-guest-content` pillar cards with zero login wall).
4. The Admin CRUD screen gets full capability: create, edit, delete,
   toggle-active — not the reduced "toggle+delete only" v1 the review had
   floated as an alternative.

---

## 1. Scope

In scope:
- A new entity storing Admin-authored example AI prompts (text + ordering +
  active flag + audit metadata).
- A new Admin screen (list + create + edit + delete + toggle-active) — the
  Admin's first-ever content-authoring screen, not part of the canonical
  21-screen read-only registry (`Admin Web.dc.html`); this is additive new
  screen territory.
- A new unauthenticated, public read endpoint returning only active prompts,
  for consumption by Web (and optionally Mobile — see §12) Home.
- Display of these prompts on the Web Home page, placed as detailed in §11.

Out of scope (see §13 for the full list and reasoning):
- Any form of real search-query logging, trending-keyword aggregation, or
  search analytics.
- Any change to `/ai/suggestions`' existing rule-based, family-scoped,
  real-data logic (§13.1 — explicit non-goal).
- Mobile placement (Web-only this round, same precedent as `home-guest-content`
  — see §12).
- Any relaxation of `/ai` page's own auth/family gating.
- Reopening C16 for any resource other than this new one (Users/Families
  remain fully read-only, unaffected).

## 2. Actors

- **Admin** (any `AdminUser` meeting the role minimum in §7) — the content
  manager who authors, edits, orders, activates/deactivates, and deletes
  prompts.
- **Guest** (unauthenticated Web visitor) — a content consumer; sees active
  prompts on `/home`.
- **Authenticated user** (Web, with or without a family) — also a content
  consumer; per the Owner's original stated purpose ("for guests, and/or for
  logged-in users with no personalized suggestions yet"), sees curated
  prompts as a fallback when `/ai/suggestions` has nothing personalized to
  show (see §11.3).

## 3. Data model

New entity, proposed name `AiSuggestedPrompt` (table `ai_suggested_prompts`):

| Field | Type | Notes |
|---|---|---|
| `id` | uuid, PK | |
| `text` | varchar(200) | The prompt/keyword shown to users. Vietnamese-only content — see §8 for how this is handled (authoring guidance, not a hard blocking validator). **200 chars is a proposed technical default** (see §9), not a canonical spec value — labeled explicitly as such per this project's Appendix F delegation pattern (same style as `cacheTtlSeconds`/`aiRateLimit` in `docs/DECISIONS.md`). |
| `order` | int, default 0 | Display sequence, ascending. Ties broken by `createdAt` ascending. |
| `isActive` | boolean, default `true` | Toggled by Admin; inactive prompts are excluded from the public read endpoint but not deleted (preserves history/re-activatable). |
| `createdByAdminId` | uuid, FK → `admin_users.id`, nullable-on-delete (`SET NULL`) | Audit trail — which Admin authored this prompt. Nullable so a deleted `AdminUser` row (if that ever becomes possible) doesn't cascade-delete prompt history. |
| `createdAt` | timestamptz | |
| `updatedAt` | timestamptz | |

No `updatedByAdminId` is proposed for v1 (keeps the schema minimal — `createdByAdminId` alone satisfies "audit trail," and every mutation already gets its own `audit_logs` row per §7, which independently records who changed what and when).

## 4. Preconditions

- **UC-AIPROMPT-01 to 05 (Admin CRUD)**: Admin is authenticated via
  `AdminAuthGuard` and holds a role meeting the minimum in §7.
- **UC-AIPROMPT-06 (public read)**: none — callable by anyone, authenticated
  or not.

## 5. Main flows

### UC-AIPROMPT-01 — Admin creates a prompt
**Actor:** Admin.
**Main flow:**
1. Admin opens the new Admin screen (proposed route `/ai-prompts`).
2. Admin clicks "Thêm gợi ý" (Add suggestion).
3. Admin enters prompt text (required, ≤200 chars) and optionally a display
   order (default: appended to the end).
4. Admin submits. Backend validates (non-empty, ≤200 chars, `class-validator`
   pattern matching every other DTO in this codebase), creates the row with
   `isActive = true` by default, records `createdByAdminId` from the
   authenticated Admin's session, and writes an `ADMIN_AI_PROMPT_CREATE`
   audit-log row (see §7).
5. New prompt appears in the Admin list.

**Acceptance criteria:**
- AC1: Empty text is rejected with a validation error, not silently accepted.
- AC2: Text over 200 chars is rejected (or truncated — SA to decide;
  rejection is recommended, consistent with `class-validator`'s
  `@MaxLength` pattern used elsewhere, e.g. `admin-change-password.dto.ts`'s
  `@MinLength`).
- AC3: A successful create produces exactly one `ADMIN_AI_PROMPT_CREATE`
  audit-log row, shaped like every other admin audit entry (§7).

### UC-AIPROMPT-02 — Admin edits a prompt
**Actor:** Admin.
**Main flow:** Admin selects an existing prompt, edits `text` and/or `order`,
saves. Backend validates identically to create, updates the row, writes
`ADMIN_AI_PROMPT_UPDATE`.
**Acceptance criteria:**
- AC1: Editing a prompt does not change its `createdByAdminId` (authorship is
  preserved even if a different Admin edits it later) or `createdAt`.
- AC2: `updatedAt` changes on every successful edit.

### UC-AIPROMPT-03 — Admin toggles a prompt active/inactive
**Actor:** Admin.
**Main flow:** Admin clicks the active/inactive toggle on a list row. Backend
flips `isActive`, writes `ADMIN_AI_PROMPT_TOGGLE` (or reuses `_UPDATE` — SA's
call; a distinct action name is recommended since it's a materially different
effect — content disappearing from a live public endpoint — from an ordinary
text edit).
**Acceptance criteria:**
- AC1: An inactive prompt is immediately excluded from UC-AIPROMPT-06's public
  response (no caching delay that would contradict "immediately," or if a
  cache is added later, it must be invalidated on this mutation — see the
  existing `cache.service.ts` invalidation-on-mutation pattern, `docs/DECISIONS.md` D10).

### UC-AIPROMPT-04 — Admin deletes a prompt
**Actor:** Admin.
**Main flow:** Admin clicks delete, confirms (native `confirm()`, matching
this codebase's existing destructive-action pattern — see
`docs/design.md`'s `accept-invitation` section), backend hard-deletes (or
soft-deletes — SA's call; hard delete is simpler and there is no established
soft-delete convention for Admin-authored content specifically, unlike
`User`/`Family`'s `deletedAt` columns which exist for different reasons),
writes `ADMIN_AI_PROMPT_DELETE`.
**Acceptance criteria:**
- AC1: A deleted prompt's `id` never appears in the public endpoint again.
- AC2: Deletion requires the same confirm-step UX pattern as every other
  destructive action already shipped in this codebase — no new pattern
  invented.

### UC-AIPROMPT-05 — Admin views the prompt list
**Actor:** Admin.
**Main flow:** Admin opens `/ai-prompts`; sees all prompts (active and
inactive) ordered by `order`, with each row showing text, active state, and
last-updated. Matches the existing Admin list-screen pattern
(`SearchInput`/`EmptyState`/`ErrorState`/`Skeleton` per `CHONAI_DESIGN_TO_CODE_PACKAGE.md`
§8's component list for existing list screens) — no new components required.
**Acceptance criteria:**
- AC1: Inactive prompts are visibly distinguished from active ones (e.g. a
  badge or dimmed row) — an Admin must not need to open edit mode to tell
  which prompts are live.

### UC-AIPROMPT-06 — A Home page load reads active prompts
**Actor:** Guest or authenticated user (via the Web app, not the Admin app).
**Main flow:**
1. Web's Home page (`apps/web/app/home/page.tsx`) calls the new public
   endpoint (proposed: `GET /ai/suggested-prompts`) unconditionally on
   mount — no auth header required, no gating on `family`/`isAuthenticated`.
2. Endpoint returns `[{ text: string }]` for all `isActive = true` rows,
   ordered by `order` ascending.
3. Home renders them per §11's placement.
**Acceptance criteria:**
- AC1: Works with zero authentication — verified the same way
  `home-guest-content`'s pillar cards were verified (no 401, no redirect to
  login, per the guest path's existing "zero protected calls" contract in
  `MASTER_PRODUCT_GAP_AUDIT.md` §1).
- AC2: An empty prompt list (Admin has deleted/deactivated everything)
  degrades gracefully — Home renders nothing for this section, not an error
  state (this is optional decorative default content, not a required data
  dependency).

## 6. Alternate/exception flows

- **UC-AIPROMPT-01/02 — validation failure:** malformed input (empty text,
  over-length text) returns a 400 with field-level errors, same
  `class-validator` response shape used throughout the API. No row is
  created/modified.
- **UC-AIPROMPT-04 — delete of a prompt currently displayed to a live user's
  already-loaded page:** no special handling needed — the prompt simply
  won't appear on the next page load; an already-rendered chip on an open
  tab is not retroactively removed (same "eventually consistent on next
  load" behavior as every other read screen in this app; no live-push
  mechanism exists or is proposed here).
- **UC-AIPROMPT-06 — endpoint unreachable/errors:** Home's fetch failure for
  this call must not block or error out the rest of the page (it is
  decorative default content, not core data) — mirrors how `suggestions` is
  already handled defensively in today's `home/page.tsx` (`Promise.all`
  failure sets a page-level error only for the core data calls; this new
  call should be `Promise.allSettled`-style independent, not lumped into the
  same `Promise.all` that would fail the whole batch on one bad call — a
  **new nuance for SA/Frontend**, since today's `Promise.all` at
  `home/page.tsx:45-50` would currently fail the whole block if any one call
  errors; adding this call naively into that same `Promise.all` would make a
  prompts-endpoint hiccup take down tasks/events/suggestions too, which is
  undesirable given this content should degrade gracefully per UC-06/AC2).

## 7. Authorization rules

- **Full CRUD (create/edit/toggle/delete)** requires `AdminAuthGuard` +
  `RequireAdminRole`, exactly like every existing Admin route. **Proposed
  minimum role: `PLATFORM_ADMIN`** (the highest tier) — not
  `PLATFORM_VIEWER` (today's blanket minimum for read-only routes, clearly
  insufficient for a mutation) and, as a deliberate choice, not
  `PLATFORM_SUPPORT` either: content that becomes default-visible to every
  guest/user of the product is a higher-stakes action than a support-style
  operational task (see Feature B's `PLATFORM_SUPPORT` recommendation for
  the contrast). This is a **proposed technical default for SA/Owner
  confirmation**, not a re-derivation of an existing locked decision — no
  canonical doc specifies a role minimum for a capability that didn't exist
  before this feature.
- **Public read (`GET /ai/suggested-prompts`)** requires no authentication at
  all, per Owner decision 2 above — no guard, matching the pattern of other
  genuinely public endpoints this app already has for the guest Home
  experience.
- Every mutating route must call `AuditService.record(...)` with the same
  shape used throughout `admin.service.ts` (`actorUserId` = the acting
  Admin's id, `actorType: "ADMIN"`, `action`, `resourceType: "ai_suggested_prompt"`,
  `resourceId`, `requestId`, `ipAddress`, `userAgent`) — proposed action
  names: `ADMIN_AI_PROMPT_CREATE`, `ADMIN_AI_PROMPT_UPDATE`,
  `ADMIN_AI_PROMPT_TOGGLE`, `ADMIN_AI_PROMPT_DELETE`. This is the **first
  time an Admin audit entry will represent an actual mutation** rather than
  a `*_VIEW` read — `FINAL_AI_CODING_HANDOFF.md`'s own audit-log commentary
  anticipated this ("today, since Users/Families admin views are read-only
  (C16), most admin audit entries will be `*_VIEW` actions" — implying
  non-`*_VIEW` actions were always expected to exist eventually, just not
  yet).

## 8. Vietnamese-only content — how this is actually handled

The project's "VI/EN Gate" (closed, per `chonai-ba.md`'s own standing context:
"CHỌNAI has zero English UI strings") governs **hardcoded application chrome
copy** — button labels, headings, static UI text authored by developers. This
feature is different in kind: it is **Admin-authored dynamic content**, typed
in at runtime by a human, not a code string. There is no existing
language-detection dependency anywhere in this codebase, and adding one
(e.g. a VI-language classifier) would be a new vendor/library decision this
review is not authorized to make unilaterally.

**Proposed approach (technical default, not a product decision):**
- No hard server-side language validation/rejection of non-Vietnamese text —
  this would require a new dependency and would be fragile (false positives
  on short strings, brand names, etc.).
- The Admin create/edit form's helper text explicitly instructs "Chỉ nhập nội
  dung tiếng Việt" (Vietnamese content only) as an authoring guideline, the
  same way every other Admin input already carries Vietnamese-only labels and
  helper text (e.g. `settings/change-password/page.tsx`'s `helperText="Tối
  thiểu 8 ký tự"`).
- This is a **process control (editorial diligence by the Admin), not a
  technical one** — flagged explicitly rather than silently assumed away, in
  case the Owner wants a stricter mechanism (e.g. a lightweight non-blocking
  warning banner if the text looks non-Vietnamese, using a naive heuristic
  like character-set checks) in a later round.

## 9. Technical defaults proposed (Appendix F style — not product decisions)

- `text` max length: **200 characters.** Long enough for a natural
  Vietnamese sentence-length prompt ("Tạo lịch họp gia đình cuối tuần này
  lúc 7 giờ tối"), short enough to render cleanly in the pill-shaped
  `AISuggestion` component (`height: 40px`, single line, `whiteSpace:
  nowrap` per its current implementation) without wrapping or overflow.
- No hard cap on the total number of active prompts is proposed (an Admin
  authoring dozens of prompts is a content-strategy question, not a
  technical constraint this doc should invent a limit for) — though the
  Home UI should reasonably cap how many it *displays at once* (see §11).

## 10. Relationship to `/ai/suggestions` — explicit non-conflation (Owner-mandated)

Per the Owner's explicit instruction, this section states plainly: **this
feature does not affect, replace, or modify `/ai/suggestions`' existing
rule-based, real-task/event-derived logic** (`ai.service.ts:370-382`, D11).
The two are separate content sources that coexist:

| | `/ai/suggestions` (existing) | `/ai/suggested-prompts` (this feature) |
|---|---|---|
| Source | Real per-family task/event counts | Admin-authored static text |
| Auth | Requires JWT + family membership | None (public) |
| Personalization | Fully personalized, per-family | Identical for every viewer |
| Purpose | Nudge based on real state ("you have 2 open tasks") | Default/example content when nothing personalized exists yet |
| Editable by Admin | No | Yes (this feature's entire point) |

No strong reason was found to merge or replace either with the other — they
solve different problems (real personalized nudges vs. non-empty defaults)
and the Owner explicitly asked that they not be conflated.

## 11. Home placement — recommendation

**Recommendation: render curated prompts using the existing `AISuggestion`
chip component, in a new slot fetched unconditionally (independent of
auth/family state), rather than folding them into the `home-guest-content`
pillar-card grid.**

Reasoning, based on re-reading `apps/web/app/home/page.tsx`'s current state
in full:

1. **Semantic fit.** The `AISuggestion` component (`apps/web/components/AISuggestion.tsx`)
   is already the established design-system pattern for exactly this kind of
   content: a short, pill-shaped, tappable *prompt* that leads into the AI
   conversation flow (its own doc comment: "lightweight proactive suggestion
   chip, tap opens AIActionCard"). The `home-guest-content` pillar cards
   (`Card` + `Link`, full-width, `→` affordance) are a structurally different
   pattern — full navigational teasers into distinct feature *areas* (Deal
   Radar, Gia đình, Doanh nghiệp), not conversation-starting prompts. Curated
   AI prompts are not "a fifth pillar" — they're more suggestion chips, and
   should look/behave like the ones already on this exact page.
2. **Auth-state fit.** `home-guest-content`'s cards are gated strictly on
   `!isAuthenticated` (lines 125-195) — that block was deliberately kept
   byte-for-byte unchanged per an earlier Owner decision this session,
   and this feature should not touch it. Curated prompts, by contrast, are
   explicitly meant for **both** guests and logged-in users with no
   personalized suggestions yet (per the Owner's own original phrasing,
   restated in §2) — a fetch gated on `!isAuthenticated` would wrongly hide
   them from the authenticated-with-no-suggestions case. Today's existing
   `AISuggestion` row (lines 259-266) already lives in the branch that
   authenticated users reach (`{(tasks || family) && (...)}`), so extending
   that exact row to show curated prompts as a fallback when
   `suggestions.length === 0` is a natural, minimal change — not a new
   pattern.
3. **Concrete proposed change (for Frontend, not built here):** fetch
   `GET /ai/suggested-prompts` unconditionally on mount (a new, independent
   `useEffect`, per §6's `Promise.allSettled` nuance — not lumped into the
   existing gated `Promise.all`). Render logic:
   - **Guest:** show curated-prompt chips in a new small section directly
     below the existing login CTA (`Đăng nhập →` link, lines 100-113) and
     above the `home-guest-content` pillar-card grid — closest in spirit to
     where `/ai/suggestions` already sits for authenticated users (just
     under the top-of-page content, before the larger card grid). Tapping a
     chip as a guest should route to `/auth/login?returnTo=/ai` (reusing the
     existing `returnTo` mechanism already established for
     `accept-invitation`/other protected routes), not directly to `/ai`
     (which requires a family and would otherwise dead-end/redirect anyway).
   - **Authenticated user:** in the existing `AISuggestion` row
     (lines 259-266), if `suggestions.length === 0` (no personalized
     nudges), render the curated prompts there instead, tapping routes to
     `/ai` exactly as today's personalized suggestions already do. If
     `suggestions.length > 0`, this review recommends **not** also cluttering
     the same row with curated prompts (keep personalized content
     primary) — but this is a UI/UX call, not a hard requirement.
4. **Why not the pillar-card grid:** folding curated prompts into that grid
   as a 5th card would mean either (a) hardcoding one "AI prompts" card that
   can't actually show the *list* of Admin-curated prompts (defeats the
   point of Admin curating several), or (b) redesigning that grid's shape
   entirely to hold a variable-length list of chips inside one card slot —
   more invasive than reusing the chip row pattern that already exists
   exactly for this content type.

This placement recommendation is UI/UX's to finalize in detail (exact
spacing/ordering/copy), but the structural decision (chip-row pattern,
fetched independently of auth state, guest→login redirect on tap) is
proposed here as the BA's reasoned default per the task's request to decide
and justify rather than leave fully open.

## 12. Mobile

**Not in this round** — same precedent as `home-guest-content`'s own Owner
decision (draft 2, 2026-09-13): "Mobile parity — marked explicitly 'not in
this round' ... would need its own separate feature request through this
same pipeline." Unchanged here; not re-opened.

## 13. Explicit out-of-scope list

1. Real search-query logging / trending-keyword analytics (interpretation
   (a) from the review) — would require a brand-new subsystem and its own
   product/data-architecture decision; not this feature.
2. Any change to `/ai/suggestions`' rule-based logic, data source, or
   auth/family gating (§10).
3. Any relaxation of `/ai` page's own `useCurrentFamily()` (non-guest) gating.
4. Reopening C16 for Users, Families, or any resource other than this new
   `AiSuggestedPrompt` entity.
5. Mobile placement (§12).
6. Programmatic Vietnamese-language enforcement (§8) — editorial guideline
   only, this round.
7. A "most popular prompt" or any usage-tracking of which curated prompts
   get tapped — no click-analytics table/endpoint is proposed; would be a
   separate, later feature if ever wanted.

## 14. Non-functional requirements

- Family isolation: N/A — this content is platform-wide, not family-scoped,
  by design (it exists specifically to serve users who have no family
  context yet).
- Audit logging: every mutation logged per §7; the public read endpoint logs
  nothing (matches every other genuinely public, unauthenticated read in
  this app — no precedent for audit-logging anonymous reads, and doing so
  would require a new anonymous-actor audit shape not currently supported by
  `AuditService.record`'s `actorUserId`-keyed schema).
- Rate limiting: the public read endpoint is a cheap, cacheable list read
  (bounded row count) — no new rate limit proposed beyond whatever general
  protection (if any) already applies platform-wide to public endpoints;
  Admin CRUD routes fall under whatever general Admin mutation-rate
  consideration SA deems appropriate (no existing `mutationRateLimit`
  precedent currently applies to `/admin/*`, since no admin mutation existed
  before this feature — SA's call whether to extend it here).
- VI-only copy: see §8.
- Responsive: the chip row must follow the same `flexWrap`/no-horizontal-overflow
  pattern already used for the existing `AISuggestion` row (`home/page.tsx:261`,
  `display:flex, gap, flexWrap:wrap`) — no new responsive pattern needed.

## 15. Open items for SA (not resolved here, non-blocking to this doc)

- Hard delete vs. soft delete for `AiSuggestedPrompt` rows (§5, UC-04).
- Exact audit action name for toggle (`_TOGGLE` vs. reusing `_UPDATE`).
- Whether/how the public endpoint should be cached (`cache.service.ts`
  precedent exists; not required for a first version given low expected
  read cost, but worth SA's consideration given it's called on every Home
  load, unauthenticated, potentially high-traffic).
- Whether a cap on prompts *displayed at once* on Home is needed if an Admin
  authors many (§9) — proposed default: display at most 3-4 at a time
  (matching the existing pillar-card grid's 4-item precedent), SA/UI-UX to
  confirm.

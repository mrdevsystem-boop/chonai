# REVIEW — Admin Content-Management Design Re-evaluation

**Status:** Review + proposal only. Nothing here is approved to build. No code was
written or touched to produce this document.

**Trigger:** Owner request (verbatim, translated): re-evaluate the Admin
content-management design, and consider two Owner-proposed additions — (1) an
Admin-managed "keywords users search via AI" feature so a new user's Home page is
never empty, and (2) password-reset features on the Admin page, for both Admin
accounts and for regular (consumer) users.

**Method:** Every claim below was verified by reading the actual current source
code and the canonical design docs — nothing is carried over from memory or from
a prior audit's summary without being independently re-checked this pass.

---

## Part 1 — Audit of the CURRENT Admin content-management design

### 1.1 What Admin currently manages/views

Read in full: `apps/admin/app/*` (all 15 route folders/24 files) and
`apps/api/src/admin/admin.controller.ts` + `admin.service.ts` (every route).

| Resource | Admin screen(s) | API routes | Capability |
|---|---|---|---|
| Dashboard | `dashboard/page.tsx` | `GET /admin/dashboard/summary` | Read-only (counts) |
| Users | `users/page.tsx`, `users/[id]/page.tsx` | `GET /admin/users`, `GET /admin/users/:id` | Read-only |
| Families | `families/page.tsx`, `families/[id]/page.tsx` | `GET /admin/families`, `GET /admin/families/:id` | Read-only |
| Tasks | `tasks/page.tsx`, `tasks/[id]/page.tsx` | `GET /admin/tasks`, `GET /admin/tasks/:id` | Read-only |
| Calendar | `calendar/page.tsx` | `GET /admin/calendar/events`, `GET /admin/calendar/events/:id` | Read-only |
| Checklists | `checklists/page.tsx`, `checklists/[id]/page.tsx` | `GET /admin/checklists`, `GET /admin/checklists/:id` | Read-only |
| Shopping | `shopping/page.tsx` | `GET /admin/shopping`, `GET /admin/shopping/:id` | Read-only |
| Notifications | `notifications/page.tsx`, `notifications/[id]/page.tsx` | `GET /admin/notifications`, `GET /admin/notifications/:id` | Read-only |
| Audit Logs | `audit-logs/page.tsx`, `audit-logs/[id]/page.tsx` | `GET /admin/audit-logs`, `GET /admin/audit-logs/:id` | Read-only |
| AI Actions | `ai/page.tsx`, `ai/[id]/page.tsx` | `GET /admin/ai/actions`, `GET /admin/ai/actions/:id` | Read-only |
| Admin's own account | `login`, `forgot-password`, `reset-password`, `settings/change-password` | `POST /admin/auth/{login,forgot-password,reset-password,change-password}` | **Read/write — but scoped only to the logged-in Admin's own credential** |

`admin.controller.ts` (137 lines) contains **zero** `@Post`/`@Put`/`@Patch`/`@Delete`
decorators — every route is `@Get`. `admin.service.ts` has a class-level comment
that states this explicitly:

> "Read-only for MVP (C16) — no update/delete method exists here for User or
> Family on purpose."

A grep of every file under `apps/admin/app` for `method: "POST"|"PUT"|"PATCH"|"DELETE"`
returns exactly 4 hits, all four inside the Admin's own auth pages
(`login`, `forgot-password`, `reset-password`, `settings/change-password`).
**No other screen in Admin performs any mutation.**

### 1.2 Answer to "does any content-management capability exist in Admin today?"

**No.** Admin is 100% observability/audit today, with one narrow exception that is
not "content management" in any sense the Owner's request implies: an Admin can
change **their own** login password. There is no capability, anywhere in the
current system, for an Admin to create, edit, or otherwise influence anything a
Web/Mobile end-user sees. Every one of the 10 resource types above is view-only,
including cross-navigation (User → Family, Task → Family, etc., all read-only
drill-down).

### 1.3 Canonical screen registry confirms no content-management screen exists

`docs/CHONAI_CODING_PACK/01_DESIGN/Admin Web.dc.html`'s `SCREENS` object defines
exactly the 21 canonical Admin screens:

`login, dashboard, users, userDetail, families, familyDetail, tasks, taskDetail,
calendar, eventDetail, checklists, checklistDetail, shopping, shoppingDetail,
notifications, notificationDetail, ai, aiActionDetail, auditLogs, auditLogDetail,
settings`

This matches the canonical count cited in `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §8
("ADMIN WEB (21 screens) ... all screens READ-ONLY for Users/Families (C16)").
**No "content management," "keyword management," or any CMS-shaped screen exists
in the approved design at all** — this would be new screen territory, not an
extension of an existing one.

### 1.4 The "Admin remains read-only (C16)" decision — exact scope

Read `docs/CHONAI_CODING_PACK/04_ENGINEERING/OPEN_ISSUES.md` §C16 in full (the
original issue + its approved resolution) and `FINAL_AI_CODING_HANDOFF.md`:

- **Literal, narrow scope of C16 as originally decided:** "Admin MVP is
  read-only for **User and Family lifecycle**. No `ACTIVE/SUSPENDED/DISABLED/
  DELETED` status field, no suspend/disable/delete/lock action, added anywhere."
  (`OPEN_ISSUES.md` §H, "C16 — User/Family read-only ✅ APPROVED"). Strictly
  read, C16 is about *status/moderation actions on Users and Families*
  specifically — not a blanket statement that Admin can never write anything to
  any table, ever.
- **How the codebase itself has generalized that decision in practice:**
  `admin.service.ts`'s own header comment states the broader operating principle
  actually implemented: *"Read-only for MVP (C16) — no update/delete method
  exists here for User or Family **on purpose**."* `AI_CODING_QUICKSTART.md`
  states it the same way: *"Any Admin mutation for Users or Families
  (suspend/disable/delete/lock) — explicitly rejected (C16). Admin is read-only
  for these resources in the MVP, full stop."* In practice, every subsequent
  phase of this project (Phase 7 cross-nav, the Final Owner Gate audit) treated
  "Admin is read-only" as the working architectural boundary for the whole
  console, not narrowly limited to status/suspend actions — and zero write
  capability of any kind was ever added to any Admin-managed resource.
- **Net effect for this review:** C16's literal text is about lifecycle status
  actions on Users/Families specifically, but the actual, lived architectural
  boundary — confirmed by the code, by every subsequent audit
  (`MASTER_PRODUCT_GAP_AUDIT.md` §1 "Admin — Dashboard/Users/Families/cross-nav
  ... read-only (C16)"), and by the complete absence of any write route in
  `admin.controller.ts` for 10/10 resources — is that **Admin has never been
  given any write capability over anything a consumer sees or owns.** Both of
  the Owner's proposed items below would be the *first* departure from that
  boundary, regardless of whether you read C16 narrowly (status actions only)
  or as the project has actually applied it (no admin writes at all). This is
  flagged plainly in Parts 2 and 3 below.

---

## Part 2 — Owner Item 1: "Keywords users search via AI" content management

### 2.1 What this could technically mean — two very different systems

The Owner's own stated purpose is explicit: *"so that when a new user lands on
the page it isn't empty — the frontend should show enough content by default."*
That purpose, plus the literal phrase "từ khóa mà người dùng tìm kiếm qua AI"
(keywords users search via AI), maps to two structurally unrelated designs:

**(a) Literal search-analytics / trending-query system.** This would require an
actual search feature that logs queries, plus aggregation of "what do people
search for" into a "top keywords" signal. **This does not exist anywhere in
CHỌNAI today, and was already investigated and ruled out earlier this session**
(see `workthrough.md`, BA — `home-guest-content`, 2026-09-13): a full-repo grep
for "từ khóa"/"trending"/"phổ biến"/"top search"/"default content" across every
canonical doc returned zero matches, and the only search-like feature in the
whole product (`GET /shopping/products?q=` in `apps/api/src/shopping-catalog`)
sits entirely behind `JwtAuthGuard` (unreachable by a guest) and logs no query
history/frequency at all. Building interpretation (a) would mean inventing a
brand-new query-logging/analytics subsystem from scratch — a new
product/data-architecture decision, well outside "content management," and
explicitly out of reach for this review to just assume.

**(b) Admin-curated "suggested prompts / example content" CMS.** Admin types in
a fixed list of example AI prompts/keywords (e.g. "Nhắc tôi mua sữa", "Tạo lịch
họp gia đình cuối tuần"), these are stored, and the Web/Mobile Home screen
displays them for guests and/or logged-in users with nothing personalized yet —
so the page is never empty. This is a small, ordinary CRUD feature. It directly
satisfies the Owner's own stated purpose without requiring any new subsystem,
vendor, or tracking mechanism.

**This review recommends interpretation (b)** as the only version of Item 1 that
is buildable without opening a new, unscoped product decision. Interpretation
(a) is restated here as a hard blocker exactly like the earlier
`home-guest-content` finding — not silently resolved, not guessed at.

### 2.2 Investigation of the real AI/suggestions feature

Read `apps/api/src/ai/ai.controller.ts` and `ai.service.ts` in full, plus
`docs/DECISIONS.md` D11.

- `GET /ai/suggestions` (`ai.controller.ts:58-61`) is guarded by
  `JwtAuthGuard`/`@CurrentUser()` and requires a `familyId` query param — **a
  guest cannot call it at all.**
- `AiService.getSuggestions` (`ai.service.ts:370-382`) is explicitly
  **rule-based, not an LLM call, and reads real per-family data**: it loads the
  family's actual context (`contextBuilder.load(familyId)`) and returns literal
  strings like `"You have {N} open tasks."` / `"{N} events coming up this
  week."` derived from real row counts. D11 documents why: *"Deliberately
  rule-based, not an LLM call — Home-screen-frequency polling of a live LLM
  would violate Slice 04 rule #11's cost-control requirement."*
- **Conclusion: `/ai/suggestions` is not, and cannot be, a source of default
  "empty state" content for a new/guest user.** It is 100% personalized to an
  existing family's real data and requires both authentication and family
  membership. It has nothing to do with "keywords" — it is a task/event-count
  nudge, not example prompts.

### 2.3 Relationship to what already exists — three related-but-distinct things

Laid out explicitly, per the task's instruction not to conflate these:

1. **`home-guest-content` (shipped this session, 2026-09-13):** 4 **static,
   hardcoded** pillar-highlight cards ("Khám phá AI," "Deal Radar," "Gia đình,"
   "Doanh nghiệp") shown to a guest on `apps/web/app/home/page.tsx` below the
   existing login CTA (lines 125-195 of that file). These are not editable by
   anyone without a code change — no Admin involvement at all. This already
   solves "the guest Home page isn't empty," but only with 4 fixed pillar
   teasers, not with AI-prompt examples.
2. **`AISuggestion` component / `/ai/suggestions` (existing, Slice 04/05):** a
   pill-shaped chip component (`apps/web/components/AISuggestion.tsx`) driven
   by the real, personalized, authenticated-only rule-based counts described in
   §2.2 above. Requires a family; never shown to a guest.
3. **The Owner's new ask (Item 1):** Admin-authored **example AI prompts**
   ("Nhắc tôi mua sữa", etc.) meant to appear as default/starter content —
   conceptually closer to (1)'s *purpose* ("page isn't empty for a new user")
   but structurally closer to (2)'s *presentation* (prompt/suggestion chips
   that route into `/ai`), while being **editable by Admin**, which neither (1)
   nor (2) is today.

Item 1 is therefore **a generalization of (1)'s intent, rendered through (2)'s
UI pattern, with a brand-new capability neither has: Admin-side authorship.**
It is not a duplicate of either existing thing, and it is not the literal
trending-keywords system the Owner's wording could also suggest (§2.1(a)).

### 2.4 Concrete proposed design (interpretation (b))

- **New entity**, e.g. `AiSuggestedPrompt`: `id`, `text` (Vietnamese-only copy,
  per the project's closed VI/EN Gate), `order`/`priority` (int, for display
  sequence), `isActive` (boolean toggle), `createdAt`/`updatedAt`.
- **Admin CRUD screen** (new, 22nd screen — not in the canonical 21-screen
  registry, so this itself is new design-system territory, not just a new
  route): list view (all prompts, active/inactive, reorderable or
  priority-sorted), create, edit-in-place or delete, and an active/inactive
  toggle so content can be retired without deleting history. A
  simpler v1 (list/create/toggle/delete only, no in-place edit) is also
  reasonable and would cut scope further.
- **New Admin API surface**, e.g. `POST/PUT/PATCH/DELETE
  /admin/ai-suggested-prompts` — the first non-GET routes ever added to
  `admin.controller.ts`.
- **New public-safe read endpoint** for the guest/consumer side, e.g.
  `GET /ai/suggested-prompts` (or reuse `/ai/suggestions` with a guest-safe
  branch) returning only `{ text }` for `isActive = true` rows, ordered by
  `order`. This must **not** require `JwtAuthGuard` if it is meant to serve a
  guest Home page — a deliberate, new relaxation of the AI module's current
  "always authenticated" posture, worth calling out on its own.
- **Consumers:** the guest Home page (`home/page.tsx`) and/or the `/ai` page,
  rendered via the existing `AISuggestion` chip component (no new UI component
  needed) — tapping a chip could prefill the AI composer with that prompt text
  rather than just navigating to `/ai` as today's authenticated suggestions do.

### 2.5 C16 conflict — flagged explicitly

This is a **genuinely new Admin write-capability** — the first of its kind in
the product's history (see §1.2/§1.4). It does not touch Users or Families, so
it does not violate C16's *literal* text. But it does break the
*actually-implemented* boundary described in §1.4: every prior phase of this
project has treated "Admin is a read-only console" as an absolute, and this
would be the first exception ever shipped. **This is an architectural boundary
change, not merely a new feature, and needs the Owner's explicit sign-off
before any SA/implementation work proceeds** — the same class of decision as
C15/C16 themselves were, not something this review can approve on the project's
behalf.

---

## Part 3 — Owner Item 2: Password reset from Admin, for Admin accounts and regular users

### 3.1 Admin's own account self-service — already fully built, not a stub

Verified live in the actual files (not assumed):

- `apps/admin/app/forgot-password/page.tsx` → `POST /admin/auth/forgot-password`
- `apps/admin/app/reset-password/page.tsx` → `POST /admin/auth/reset-password`
- `apps/admin/app/settings/change-password/page.tsx` (inside `NavShell`,
  authenticated) → `POST /admin/auth/change-password`
- Backing implementation: `apps/api/src/admin/admin-auth.controller.ts` +
  `admin-auth.service.ts` — real bcrypt hashing (`BCRYPT_ROUNDS`), real
  Redis-backed reset tokens (`auth:admin-reset:<email>`, same pattern as the
  consumer-side flow), real "wrong current password" 400 handling, real DTOs
  with `class-validator` (`admin-forgot-password.dto.ts`,
  `admin-reset-password.dto.ts`, `admin-change-password.dto.ts` — all with a
  `@Match` confirm-password validator and `MinLength(8)`).

**Conclusion: half of Item 2 is already done. No new work is needed for an
Admin to reset or change their own password** — this exists today, is real
(not mocked/stubbed), and matches the local-dev pattern already used for
consumer password reset (token read from Redis locally, since no email
provider is configured).

### 3.2 Admin resetting a REGULAR (consumer) user's password — does not exist

Grepped `admin.controller.ts` and `admin.service.ts` specifically for anything
password-related on the `users` resource: **zero matches.** The only
password-related code anywhere under `apps/api/src/admin/` is the
`admin-auth.*` pair covering the Admin's *own* account (§3.1) — there is no
route, service method, or DTO that touches a regular `User`'s `passwordHash`
from the Admin side. `UsersService`/`AuthService` (the consumer-facing modules)
likewise expose no admin-callable password-reset method — every password
mutation path today is self-service and requires proving control of the
account being changed (current password, or a token sent to that account's own
email/Redis-simulated inbox).

**This is a genuinely new capability with no existing scaffolding to extend.**

### 3.3 Why this needs careful design — 2-3 realistic options, no default assumed

This is flagged as significant for two independent reasons: (a) it is a
mutation capability on the Users resource — the exact resource C16 names
explicitly, so it conflicts with the read-only boundary the same way Item 1
does (see §3.4); and (b) it is security-sensitive on its own terms — an Admin
being able to set or trigger a reset of another person's credential is a
meaningfully different trust boundary than an Admin merely *viewing* that
person's data, independent of C16 entirely.

**Option A — Admin triggers the existing consumer forgot-password flow on the
user's behalf.** Admin clicks "Gửi email đặt lại mật khẩu" on a `UserDetail`
page; this calls the *existing* consumer `POST /auth/forgot-password` (or a
thin admin-side wrapper around it) using the user's own email, so the reset
link/token still only reaches that user's own inbox (or, in local dev, is only
retrievable the same way it is today — via Redis, not shown to the Admin).
- *Pros:* Reuses 100% of already-built, already-tested reset-token
  infrastructure. The Admin never learns or sets the new password themselves —
  smallest possible increase in Admin's trust footprint. Matches how many
  support-console designs work ("send the user a reset link").
  - *Cons:* Requires the consumer to have a working email/notification channel to
  actually receive it, which this project's local-dev environment does not have
  configured (same known gap noted throughout `workthrough.md`'s
  `accept-invitation` history). Doesn't help a genuinely locked-out user who
  also can't access their email.

**Option B — Admin force-generates a random temporary password, user must
change it on next login.** A new backend endpoint sets the user's
`passwordHash` to a freshly generated random value, returns it once to the
Admin's screen (or not at all — see below), and a `mustChangePassword` flag
forces a password-change screen on the user's very next login.
- *Pros:* Works even when the user has no access to email at all (a real support
  scenario: "I'm locked out and can't get to my inbox either"). No dependency
  on an email provider this project doesn't have configured yet.
- *Cons:* Requires a new `mustChangePassword`-style schema addition and gating
  logic in the login flow (a real, if small, schema change). Whether the
  Admin ever *sees* the generated password is itself a sub-decision with real
  security weight — showing it means the Admin (and audit-log/screen-recording
  surfaces) briefly holds a live credential for someone else's account, which
  is a meaningfully bigger trust expansion than Option A.

**Option C — Admin-initiated reset link, but delivered only through the same
channel the user already owns (no plaintext ever touches the Admin session).**
A hybrid: Admin clicks "Reset password" on `UserDetail`, backend generates a
reset token exactly like the consumer flow already does, but the token/link is
never displayed to the Admin at all — it is only ever deliverable through the
user's registered email/notification channel (once one exists) or, in the
interim, remains Redis-only exactly as today's forgot-password flow already
behaves for everyone.
- *Pros:* Philosophically the same low-trust-footprint shape as Option A, but
  explicitly framed as an Admin *action* (visible in Users/Audit Logs as an
  Admin-initiated event) rather than something that could be confused with the
  user's own self-service request.
- *Cons:* Same real-world limitation as Option A today (no email provider
  configured yet) — functionally closer to a documentation/audit-trail
  distinction than an operational one until email delivery exists.

**No option is picked here.** This is exactly the kind of "invent a
product/security decision" this review is instructed not to guess at — the
Owner should pick (or request a variant of) one of the above before any
SA/design work begins.

### 3.4 C16 conflict — flagged explicitly

Any of Options A/B/C above is a **write on the `users` table initiated by an
Admin** — this is precisely the resource C16 names by name ("Admin MVP is
read-only for User and Family lifecycle... no suspend/disable/delete/lock
operations exist or should be built, even if convenient" —
`FINAL_AI_CODING_HANDOFF.md` line 155). A password reset is not a "lifecycle
status" action in C16's narrowest literal sense (it doesn't touch an
ACTIVE/SUSPENDED-style field), but it is unambiguously a mutation of a User
row performed by an Admin — the exact category C16's broader, actually-applied
principle was written to prevent ("no update/delete method exists here for
User or Family on purpose," `admin.service.ts`). **This needs the same explicit
Owner sign-off as Item 1** before proceeding — arguably more so, given the
security dimension in §3.3.

---

## Owner decisions needed before any UI/UX/SA/Backend/Frontend work starts

This review is a proposal only; nothing below is approved to build.

1. **Item 1 — which interpretation of "keywords users search via AI"?**
   Confirm interpretation (b) — an Admin-curated list of example AI
   prompts/suggestions (§2.1, §2.4) — versus interpretation (a), a literal
   trending-search-analytics system, which cannot be built without first
   deciding on a whole new query-logging/analytics subsystem (a separate,
   larger product decision, not in scope here).
2. **Item 1 — explicit confirmation to open a first-ever exception to the
   "Admin is read-only" boundary** (§1.4, §2.5), even though it does not touch
   Users/Families and so does not violate C16's literal text.
3. **Item 1 — should the new public read endpoint for guest/consumer prompts be
   unauthenticated** (a new relaxation of the AI module's current
   always-authenticated posture), and should it live under `/ai/*` or a
   separate namespace?
4. **Item 1 — CRUD shape:** full edit-in-place, or the simpler
   list/create/toggle/delete v1 described in §2.4?
5. **Item 2 — confirm no further work is needed for Admin's own
   password reset/change** (§3.1 — already built, real, verified).
6. **Item 2 — which password-reset design for regular users (§3.3): Option A
   (send existing forgot-password flow), Option B (force-generate temp
   password + must-change-on-next-login), Option C (Admin-initiated but
   still channel-delivered only), or a variant?** This is a genuine
   product/security decision this review will not guess at.
7. **Item 2 — explicit confirmation to open a first-ever Admin write-capability
   on the Users resource** (§3.4) — the same class of boundary change as C15/C16
   were when they were originally decided, not a routine feature addition.
8. **Sequencing:** do both items proceed together, or does the Owner want to
   greenlight one first (e.g. Item 1, lower security stakes) while Item 2's
   password-reset option is decided separately?

No BA use-case doc, UI/UX design, architecture doc, or code has been produced
for either item — that begins only once the Owner has answered the above.

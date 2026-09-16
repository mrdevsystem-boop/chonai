# Feature: Chấp nhận lời mời gia đình (Accept Family Invitation) + Lời mời đang chờ (Pending Invitations)

**Feature slug:** `accept-invitation`
**Author:** `chonai-ba` subagent
**Date:** 2026-09-12 (last updated 2026-09-13, draft 5 / Step 2D)
**Status:** Proposal — documentation only, no code changed by this agent at any point.

**Revision history:**
- 2026-09-12 (draft 1): initial use cases (UC-ACCEPTINV-00 through -11), 5 open questions
  raised to the Owner.
- 2026-09-12 (draft 2): all 5 open questions resolved by explicit Owner decision; use
  cases updated in place.
- 2026-09-12 (draft 3): Owner issued a more restrictive gate narrowing scope further.
  Restructured around 13 mandated headings; moved the shareable-link UI (formerly
  UC-ACCEPTINV-01) and the pending-invitation cancel/revoke extension (formerly
  UC-ACCEPTINV-11) into Out of Scope; downgraded the audit-log and
  hardcoded-English-title findings to recorded-observation-only. Left the biggest gap
  explicitly unresolved: with the link UI out of scope, the document could not identify
  any working mechanism for a recipient to ever receive/open an invitation.
- 2026-09-13 (draft 4): Owner made 3 final decisions closing that gap
  and others (**"Step 2C"**): (1) recipient discovery is **Alternative B (Pull) only** —
  a self-scoped `GET /invitations/mine` plus a Home-screen pending-invitation banner,
  checked on every Home load, explicitly covering recipients who register *after* the
  invitation was created; Alternative A (push notification) is explicitly **not**
  implemented this phase; (2) **P0** (schema/DTO direction, locked for SA to design
  against, **not built this round**): `family_invitations.email` becomes
  nullable-and-usable, `family_invitations.phone` becomes nullable,
  `InviteMemberDto` accepts phone OR email; (3) **decline is terminal** — a `DECLINED`
  token can never later be accepted, under any circumstance, and attempting to must
  return a distinguishable business error, never a generic conflict, and must never
  create a `family_members` row. This revision resolves the prior "how does a recipient
  ever get the link" gap entirely (§14) and closes out the register-`returnTo` ambiguity
  as moot (see "Resolved this round"). `docs/design.md` was **not** opened or touched —
  still stale/unapproved from the prior scope, not an input to this revision.
- 2026-09-13 (draft 5, **this revision, "Step 2D"**): Owner approved SA's two
  Revision-3 proposals, closing the two sequencing/design ambiguities draft 4 had left
  open: (1) **P0 validation rule = at-least-one-of** — an invitation is valid with phone
  only, email only, or both; rejected only when both are absent/invalid; each provided
  identifier keeps its own existing normalization/validation rules (no new rules
  invented) — closes former Remaining Ambiguity 3 (§15); (2) **implementation order =
  one wave** — P0's schema/DTO implementation and Pull discovery
  (`GET /invitations/mine` + Home banner, §14) ship together in the same round, not
  phased into separate rounds, and this combined delivery must still cover a recipient
  who registers *after* the invitation was created; Alternative A (push notification)
  remains explicitly not built this phase (unchanged) — closes former Remaining
  Ambiguity 1 (§15). **Cancel/revoke of a pending invitation stays out of scope,
  deferred, unchanged** — not addressed by this round of Owner decisions. This document
  remains documentation-only; no code was written or changed by this revision.
  `docs/design.md` was **not** opened or touched.

## Sources read before writing this doc

- `docs/AGENTIC_PROCESS.md`, `workthrough.md` (this feature's own prior BA entries).
- `docs/CHONAI_CODING_PACK/01_DESIGN/User Web.dc.html` (`inviteMember` entry, `purpose_vi`).
- `docs/CHONAI_CODING_PACK/04_ENGINEERING/OPEN_ISSUES.md` (C10, C12).
- `docs/DECISIONS.md` (D9–D11 pattern for delegated technical defaults vs. genuine open
  product decisions).
- Code read directly (unchanged from prior drafts — not re-read this revision since no
  new code question was raised; the schema/API facts below still reflect the pre-P0
  state, which is exactly what P0 is a delta against):
  `apps/api/src/families/families.service.ts`, `families.controller.ts`,
  `guards/family-role.guard.ts`, `dto/invite-member.dto.ts`,
  `apps/api/src/database/entities/family-invitation.entity.ts`, `family-member.entity.ts`,
  `user.entity.ts`, `apps/api/src/config/configuration.ts`,
  `apps/web/app/family/page.tsx`, `apps/web/app/auth/login/page.tsx`,
  `apps/web/app/auth/register/page.tsx`, `apps/web/lib/api.ts`,
  `apps/web/lib/useCurrentFamily.ts`, `apps/web/app/notifications/page.tsx`,
  `apps/web/components/ui.tsx`.
- **Not read/touched this revision (per explicit instruction):** `docs/design.md`, and
  anything under `apps/`.

## Confirmed facts from code (not assumptions)

1. `acceptInvitation` is a **bearer-token** operation: it validates the token's own
   status/expiry only, never checking that the accepting user's phone/email matches
   `invitation.phone`. Any authenticated user holding a valid, `PENDING`, unexpired token
   can join as `MEMBER`. This remains true regardless of how the recipient came to hold
   the token — the Pull discovery mechanism (§14) makes it *likely* the accepting user is
   the intended recipient, but does not change this at the API/authorization level; the
   Tester agent should still test with a non-matching authenticated user.
2. `acceptInvitation` is **idempotent for a repeat accept of the same family**: an
   already-member accepting again returns the existing membership without duplicating it,
   while a *different* user re-using an already-`ACCEPTED` token is correctly rejected.
3. `acceptInvitation` calls **no `AuditService.record(...)`**, unlike every other mutating
   method in `families.service.ts`. **Recorded observation only — not a requirement of
   this round** (unchanged from draft 3).
4. **[Superseded by Step 2C decision 1 — kept for history, no longer a gap.]** AUTH V1
   (email+password) registers users with `phone: null`
   (`apps/api/src/database/entities/user.entity.ts`). `invite()`'s only automatic
   delivery path today is an in-app notification to a user found by exact `phone` match,
   which does not fire for AUTH-V1-only recipients. This coverage gap is exactly what
   `GET /invitations/mine` + Home banner (§14) is designed to close, made fully effective
   once P0 (§15) lands so matching can also happen by email, not phone only.
5. The enqueued invitation notification's title is hardcoded English:
   `` `You were invited to join ${family.name}` `` (`families.service.ts:240`), unlike
   every other notification title in the codebase. **Recorded observation only — not
   fixed and not a requirement of this round.**
6. `useCurrentFamily()` (`apps/web/lib/useCurrentFamily.ts`) always resolves to
   `families[0]` (oldest family by `createdAt`); no family switcher exists in Web. See §7.
7. `family_invitations.status` (`InvitationStatus` enum) has `PENDING`, `ACCEPTED`,
   `EXPIRED`, `REVOKED` — no `DECLINED` value yet. The entity's own comment treats enum
   values as an implementation detail delegable under Appendix F, not a product decision.
   Adding `DECLINED` for this feature follows that precedent (§10).
8. C12 (invitation expiry duration): `INVITATION_EXPIRY_SECONDS` already defaults to
   `604800` (7 days) in `apps/api/src/config/configuration.ts`. Owner-confirmed: kept
   as-is this round, not renegotiated, not blocking.
9. `family_invitations` today has **no `email` column** at all (only `phone`, `varchar(32)`,
   non-nullable) — confirmed by reading `family-invitation.entity.ts` in draft 1/3. This is
   the concrete baseline P0 (§15) is a delta against: P0 adds a nullable `email` column and
   makes `phone` nullable, it does not merely relax an existing constraint on an
   already-present column.

---

## 1. Scope (explicit, narrow)

**In scope this round:**

- A recipient, authenticated, is shown a **pending-invitation banner on Home** whenever
  `GET /invitations/mine` (new, self-scoped) returns at least one still-`PENDING`,
  unexpired invitation matching their own account identifier — checked on **every** Home
  load, not just once at invite-creation time (§14). This explicitly covers a recipient
  who registers *after* the invitation already existed.
- From that banner, the recipient can navigate into a read-only preview of the invitation
  (family name) — §11.
- A recipient, authenticated, can **accept** it, becoming a `family_members` row with
  `role = MEMBER` — §10.
- A recipient, authenticated, can **decline** it, ending the invitation without joining,
  **terminally** (§10, §8.3) — §10.
- Expired / already-accepted-or-revoked / already-declined / invalid-token /
  already-a-member cases each resolve to a specific, distinguishable, testable Vietnamese
  state — §8.
- An OWNER/ADMIN of a family can view a list of that family's still-`PENDING`
  invitations — §9.
- **P0** (§15) is a locked **schema/DTO direction** — `family_invitations.email` (new,
  nullable), `family_invitations.phone` (now nullable), `InviteMemberDto` accepting phone
  OR email, validated **at-least-one-of** (phone only, email only, or both; rejected only
  when both are absent/invalid) — and, per the Owner's Step 2D **one-wave** decision, its
  actual implementation ships **in the same round** as Pull discovery
  (`GET /invitations/mine` + Home banner), not phased apart. See §15 for detail; this BA
  document itself still only documents the direction — it remains SA/Backend's job to
  implement it (§Rules).

**Not in scope this round:** see §13 (comprehensive list, now including Alternative A /
push notification). Most significant: no shareable link/"Copy Link" UI, no push
notification, no cancel/revoke of a pending invitation, no changes to auth, the
notification system, or audit logging. (P0's schema/DTO implementation is, as of Step 2D,
explicitly **in scope for this round** — see §15 — this is a change from draft 4's
framing; §13.13 below is retained for history and updated accordingly.)

---

## 2. Actors

- **Family Owner** / **Family Admin** — existing roles (`FamilyRole.OWNER` / `ADMIN`).
  Unchanged: only these may send invitations (`RequireFamilyRole(OWNER, ADMIN)` on
  `POST :familyId/invitations`) and, per this feature, only these may view a family's
  pending-invitations list (§9). No new role is introduced.
- **Invited Recipient** — any person holding a pending invitation whose `phone` (and,
  once P0 lands, `email`) matches their own CHỌNAI account. May or may not already have
  had a CHỌNAI account **at the time the invitation was created** — discovery now works
  either way (§14). May or may not already belong to the inviting family or to other
  families.
- **Family Member** — the recipient's role immediately after a successful accept
  (`FamilyRole.MEMBER`, hardcoded — never `OWNER`/`ADMIN` via this path).

---

## 3. Preconditions

- An invitation already exists: a `family_invitations` row in status `PENDING`, created
  by an OWNER/ADMIN via the existing `POST /families/:familyId/invitations` (out of this
  feature's scope to re-specify).
- The invitation is not yet expired (`expiresAt > now`, per the existing
  `invitationExpirySeconds` config, kept as-is — §12/Confirmed Fact 8).
- The recipient has (or later creates) a CHỌNAI account whose `phone` (pre-P0) or `phone`
  **or** `email` (post-P0, §15) matches the invitation's corresponding field exactly.
  **This replaces the prior drafts' precondition that the recipient must already be "in
  possession of the raw token or a link" — that is no longer how discovery works (§14);
  no out-of-band link is required or produced by this feature.**
- For preview/accept/decline: the recipient has a valid CHỌNAI session (JWT).
- For the Home banner / `GET /invitations/mine`: same — the caller must be authenticated,
  since matching is resolved server-side against the caller's own identifier.
- For the pending-invitations list (§9): the actor has an active `FamilyMember` row with
  `role` = `OWNER` or `ADMIN` for the family being queried.

---

## 4. Main flows

**MF-0 — Recipient discovers a pending invitation via Home (new this revision, see §14
for full detail):**
1. Recipient (authenticated) loads Home.
2. Web calls `GET /invitations/mine`.
3. If it returns ≥1 still-`PENDING`, unexpired invitation matching the recipient's
   account, Home shows a banner ("Bạn có lời mời tham gia gia đình `<Family Name>`", or a
   count if more than one).
4. Recipient taps the banner → proceeds to MF-1 step 2 (already authenticated, so no
   login/register detour is needed here).
5. This check runs on **every** Home load — a recipient who registers today for an
   invitation created last week sees the banner the first time they land on Home after
   registering, with no separate "backfill" step required.

**MF-1 — Recipient acts on an invitation (entered via MF-0's banner):**
1. Recipient lands on the invitation's preview/action screen (exact route/identifier
   scheme is SA/UI-UX's call — since `GET /invitations/mine` already returns the
   invitation to an authenticated caller, this no longer needs to be a raw bearer token
   pasted into a shareable URL by a third party, unlike prior drafts' assumption).
2. The invitation preview loads (§11) if the token is currently valid (`PENDING`,
   unexpired) — otherwise an alternate flow fires (§8).
3. Recipient chooses Accept or Decline (§10).
4. On Accept: `family_members` row created (or confirmed already-existing), success
   screen shown, redirect to `/home` (§12).
5. On Decline: invitation marked `DECLINED` **(terminal — §8.3, §10)**, neutral
   confirmation shown, redirect to `/home`.

**MF-2 — Sender reviews pending invitations for their family:**
1. OWNER/ADMIN navigates to a "Lời mời đang chờ" view (proposed placement: the existing
   Family screen — final placement is UI/UX's call).
2. Screen lists every `PENDING`, unexpired invitation for that family (§9), regardless of
   who personally sent each one.
3. Empty state if none.

---

## 5. Alternate/error flows

See §8 for the token-validity alternates (expired / already-accepted-or-revoked /
already-declined-terminal / invalid / already-a-member — each a distinct, named state,
never a single generic error). No other alternate flows are in scope this round.

---

## 6. Authorization rules

- **Send invitation** (unchanged, existing, not re-specified): `FamilyRoleGuard` +
  `RequireFamilyRole(OWNER, ADMIN)` on `POST :familyId/invitations` (C7/C10).
- **`GET /invitations/mine`** (new, §14): any **authenticated** user; **self-scoped only**
  — no `familyId` parameter, no OWNER/ADMIN requirement. The server resolves matches
  against the caller's own `phone` (and, post-P0, `email`) — a caller can never query
  another user's pending invitations through this endpoint.
- **Preview / Accept / Decline an invitation**: any **authenticated** user. This remains a
  **bearer-token** authorization model (Confirmed Fact 1) — there is no check that the
  accepting/declining user is the person the invitation's `phone`/`email` names, even
  though in practice the Pull discovery mechanism (§14) means most recipients arrive here
  already matched. The Tester agent should still write a test confirming *any*
  authenticated user with a valid token succeeds, not just a matched one.
- **View pending invitations** (§9): `FamilyRoleGuard` + `RequireFamilyRole(OWNER, ADMIN)`
  — same guard as invitation creation. Any OWNER/ADMIN of the family sees **all** pending
  invitations, not filtered by who personally sent each one.
- No new roles, no new guard types, no auth-architecture change (§13).

---

## 7. Multi-family behavior

**Owner decision (locked):** a family switcher is **explicitly out of scope** for this
feature and stays deferred (§13). `useCurrentFamily()` is **not modified**.

Consequence: after accepting, a recipient who already belonged to another family before
this accept gains a real second `family_members` row in the database, but **no screen in
Web lets them see or act inside the newly joined family** — every "current family" screen
keeps resolving to their oldest family (`families[0]`) via the unchanged
`useCurrentFamily()`. Accepted as-is for this round; §12 explains the redirect-target
choice made specifically because of this.

**Acceptance criteria:**
- AC1: `useCurrentFamily()`'s selection logic (`families[0]`, oldest by `createdAt`) is
  byte-for-byte unchanged by this feature.
- AC2: No family-switcher UI, menu, or control is introduced anywhere in Web or Mobile by
  this feature.
- AC3: A `family_members` row for the newly joined family exists and is correct in the
  database (`GET /families` includes it) even though no UI surfaces it as "current."

---

## 8. Expired/used/invalid-token behavior

Four distinct, testable states — never a single generic error string. **Decline's
terminal rule (8.3) is new this revision and must be distinguishable from 8.2, not folded
into it.**

**8.1 Expired** (`invitation.expiresAt < now`): existing `acceptInvitation` logic already
flips the row to `EXPIRED` and throws; the same check must exist on the new
preview/decline actions too. Screen: `ErrorState` (existing component,
`apps/web/components/ui.tsx`), Vietnamese copy, e.g. **"Lời mời đã hết hạn."** No retry
button — link back to `/home` instead.

**8.2 Already accepted or revoked** (`status` is `ACCEPTED` or `REVOKED`): `ErrorState`,
e.g. **"Lời mời này đã được sử dụng hoặc không còn hiệu lực."**

**8.3 Declined — terminal (Owner decision, locked, Step 2C):** once an invitation's
`status` is `DECLINED`, it can **never** later be accepted, **under any circumstance**
(including by the same user re-trying, or a different authenticated user who separately
obtains the token — the bearer-token model of Confirmed Fact 1 does not create an
exception here). Attempting to accept a `DECLINED` token must:
- Return a **distinguishable business error**, not the generic 8.2 "no longer pending"
  message — e.g. **"Lời mời này đã bị từ chối và không thể chấp nhận."**
- **Never** create a `family_members` row, in any code path, regardless of idempotency
  logic elsewhere (this is a hard exception to the general "re-accept is harmless"
  pattern in Confirmed Fact 2 — that pattern applies to `ACCEPTED`, not `DECLINED`).

**8.4 Invalid / unknown token** (no matching row): `ErrorState`, e.g. **"Không tìm thấy
lời mời này."** Never surfaces raw backend error text — only the mapped Vietnamese
message, per the existing `ApiClientError` pattern used throughout `apps/web`.

**8.5 Already a member of this family** (still `PENDING`, unexpired, but recipient
already belongs to the family): **not an error** — treated as a benign success state,
"Bạn đã là thành viên của `<Family Name>`," distinct copy from the first-time-join
message. Matches existing `acceptInvitation` idempotency (Confirmed Fact 2): no duplicate
row, invitation still flips to `ACCEPTED`.

**Acceptance criteria:**
- AC1: Each of 8.1/8.2/8.3/8.4 produces distinguishable Vietnamese copy — a test
  asserting on message text must be able to tell all four apart. In particular, **8.3's
  message must not equal or be confusable with 8.2's**.
- AC2: None of 8.1/8.2/8.3/8.4 ever creates a `family_members` row.
- AC3: 8.1 leaves (or sets) the invitation's status as `EXPIRED` in the database.
- AC4: 8.5 creates no duplicate `family_members` row and is not shown as an error.
- AC5 (new): an accept attempt on a `DECLINED` token fails every single time it is tried
  — by the original recipient, by a different authenticated user, immediately after
  decline or much later — with zero exceptions and zero created `family_members` rows.
  This must be covered by more than one test (at minimum: same user retries; different
  user attempts).

---

## 9. Pending-invitation visibility

**Owner decision (locked):** any OWNER/ADMIN of the family sees **all** `PENDING`,
unexpired invitations for that family — not filtered by `invitedBy`. Matches the existing
RBAC model where OWNER and ADMIN jointly manage the family's invitations (C7/C10).

Proposed (not mandated) placement: a "Lời mời đang chờ" section on the existing Family
screen (`apps/web/app/family/page.tsx`), alongside the member list — final placement is
UI/UX's call.

Each row: recipient identifier (today, phone only, masked/partial, mirroring the existing
`invitedPhoneLastFour` audit-log convention; once P0 lands, an invitation may instead
carry an email, so the display convention will need a masked-email form too, e.g.
`t***@gmail.com` — noted here for SA/UI-UX, not designed further by this document), and
expiry date/time. Empty state: `EmptyState`, "Không có lời mời nào đang chờ."

**Acceptance criteria:**
- AC1: Only `PENDING`, unexpired invitations appear (an expired-but-not-yet-lazily-flipped
  row is either excluded or shown with an "expired" badge — Backend's call which, as long
  as it's consistent).
- AC2: List is scoped to the queried `familyId` only — an OWNER/ADMIN of Family A never
  sees Family B's invitations.
- AC3: An ADMIN sees invitations sent by the OWNER (and any other ADMIN), and vice versa
  — not filtered by `invitedBy`.
- AC4: After a listed invitation is accepted or declined, it disappears from this list on
  next load.
- AC5: All copy Vietnamese.

---

## 10. Accept/decline behavior

**Accept:** wires the already-implemented `FamiliesService.acceptInvitation(token,
userId)` to a new controller route (none exists today — this is the core gap this feature
closes). On success: invitation → `ACCEPTED`, `usedAt` set; `family_members` row inserted
with `role = MEMBER` (idempotent per Confirmed Fact 2/§8.5). **Must reject a `DECLINED`
token per §8.3's terminal rule — this check must run before any idempotency/"already a
member" shortcut, so a declined-then-somehow-already-a-member edge case still correctly
returns the §8.3 error, not a success.**

**Decline:** new action, not present in the existing service. Sets the invitation's
status to a new `DECLINED` value (extending `InvitationStatus` — an implementation-detail
enum addition per the entity's own documented precedent, not a product decision, Confirmed
Fact 7). No `family_members` row is created. No notification is sent to the sender
(Owner decision, locked, confirmed unchanged — kept minimal, not added). **Once set,
`DECLINED` is a terminal state for this token — no code path may transition it back to
`PENDING` or otherwise permit an accept afterward (§8.3).**

**Acceptance criteria:**
- AC1 (Accept): `GET /families` for the user includes the newly joined family afterward.
- AC2 (Accept): `family_members` row has `role = MEMBER`, never `ADMIN`/`OWNER`.
- AC3 (Accept): a second accept by the same user/token is harmless (no duplicate row); a
  second accept by a *different* user on the same now-`ACCEPTED` token fails per §8.2.
- AC4 (Decline): invitation status is no longer `PENDING` afterward; no `family_members`
  row is created; re-opening the invitation afterward shows §8.3's state, not §8.2's.
- AC5 (Both): all copy Vietnamese.
- AC6: **No audit-log call is required by this round's acceptance criteria** — the
  missing-audit-log gap on `acceptInvitation` (Confirmed Fact 3) is a recorded observation
  only; neither fixed nor newly required for Decline/Preview/`GET /invitations/mine`.
- AC7 (new, terminal decline): accepting a `DECLINED` token **always** fails with §8.3's
  distinguishable error and **never** creates a `family_members` row — tested for both the
  original recipient and a different authenticated user, and regardless of how much time
  has passed since the decline.

---

## 11. Login-before-preview behavior

**Owner decision (locked, unchanged from draft 3):** the invitation preview **requires
authentication**, consistent with every other Families endpoint being behind
`JwtAuthGuard`. There is **no public/auth-free "peek" state.**

**Significantly simplified by this revision's discovery mechanism (§14):** in drafts 1–3,
this section was mostly about a *signed-out* recipient clicking an *external* link and
needing to be routed through login/register with the token preserved via `returnTo`. That
scenario is now largely **moot**: with the shareable-link UI and push notifications both
out of scope (§13), the *only* entry point to the invitation this round is the Home
banner (§14, MF-0) — which by construction only appears to a recipient who is **already
authenticated**, since `GET /invitations/mine` requires a session to resolve matches at
all. There is no remaining flow this round in which a signed-out recipient is expected to
land on the invitation screen directly. The technical requirement (auth required, no
public peek) still stands as a defense-in-depth property of the route/API itself, but the
elaborate login/register-hand-off UX problem the earlier drafts wrestled with does not
need solving this round — see "Resolved this round" for the register-`returnTo` ambiguity
this closes out.

**Acceptance criteria:**
- AC1: `GET /invitations/mine` and the invitation preview/accept/decline actions all
  require authentication — no unauthenticated caller ever sees an invitation's family
  name or validity state.
- AC2: The Home banner (§14) itself never renders for an unauthenticated/guest visitor to
  Home (consistent with Home's existing `allowGuest` pattern — the banner's data call
  simply isn't made for a guest, mirroring how other family-scoped calls behave for
  guests per `useCurrentFamily()`'s existing convention).

---

## 12. Success-redirect behavior

**Owner decision (locked, unchanged):** on successful accept, the screen shows a **static
success state** — "Bạn đã tham gia `<Family Name>`" — naming the joined family directly
(not read back from `useCurrentFamily()`), then redirects to **`/home`** (not `/family`).

Rationale (unchanged): `/family` renders whatever `useCurrentFamily()` resolves to, which
for a recipient who already belonged to another family remains their **oldest** family
regardless of this accept — landing there would show the *other*, pre-existing family
right after a "you joined X" message, reading as if nothing happened. `/home` carries no
such dependency, and is also where the recipient will now see the invitation-banner
mechanism (§14) itself for any *other* still-pending invitations, if any remain.

On decline, the same target (`/home`) is used after a neutral confirmation message.

**Acceptance criteria:**
- AC1: The success screen names the joined family correctly regardless of how many other
  families the recipient already belongs to.
- AC2: Redirect target is `/home` in every case (single-family and multi-family
  recipients alike) — never `/family`.
- AC3: No family-switcher affordance is added to the success screen.
- AC4: If the recipient has another, unrelated pending invitation, the Home banner (§14)
  for that other invitation still appears correctly after this redirect — accepting one
  invitation must not suppress or clear an unrelated one.

---

## 13. Explicit out-of-scope list (this round)

Everything below is deliberately excluded. Anything not listed as in-scope in §1 and not
listed here should be treated as **undetermined** and raised, not assumed.

1. **Shareable URL / "Copy Link" UI (formerly UC-ACCEPTINV-01).** No canonical approval
   exists for a link-preview/copy affordance on the invite-creation screen. Does **not**
   ship this round. **No longer a blocking gap** — recipient discovery is fully solved
   without it via the Pull mechanism (§14).
2. **Alternative A — invitation push/in-app notification carrying a deep link.**
   Explicitly **not implemented this phase** (Owner decision, Step 2C, decision 1). The
   existing `invite()` notification enqueue (phone-match only, pre-dating this feature) is
   left exactly as-is — not enhanced, not extended to carry a link, not migrated to
   email-match even after P0. **Noted only as a possible independent future addition** —
   not something this feature includes or depends on; §14's Pull mechanism is the sole
   discovery path this round.
3. **Any auth-architecture change.** No new auth mechanism, token type, or guard
   strategy. Preview/Accept/Decline/`GET /invitations/mine` reuse the existing
   `JwtAuthGuard` bearer-token model unchanged.
4. **Phone+OTP migration.** Not touched, not revisited.
5. **Login/register redesign.** The existing `login/page.tsx` `returnTo` mechanism is
   left exactly as-is (not extended, not redesigned). No change to `register/page.tsx`
   either — and per §11/§14, no change is needed there this round, since the invitation
   flow no longer depends on preserving a token through an auth redirect at all.
6. **Audit-log enhancement.** The missing `AuditService.record(...)` call on
   `acceptInvitation` (Confirmed Fact 3) and the absence of one on the new
   decline/preview/`GET /invitations/mine`/list actions are **recorded observations
   only** — not a requirement of this round.
7. **Notification-system redesign.** No change to `NotificationsService`, the
   notification queue, or notification data model.
8. **Hardcoded-English notification-title bug.** The `families.service.ts:240` English
   title (Confirmed Fact 5) is a **recorded observation only** — not fixed this round, not
   turned into a requirement. (The same pattern also exists in
   `tasks.service.ts:86,176` — noted for completeness, unrelated to this feature.)
9. **Cancel/revoke of a pending invitation (formerly UC-ACCEPTINV-11).** Was only ever a
   proposed extension, never an Owner-requested requirement. Still deferred this round —
   see "Remaining ambiguities."
10. **Family switcher / multi-family navigation UI.** Explicitly deferred (§7). No change
    to `useCurrentFamily()` or any "current family" resolution logic anywhere.
11. **Renegotiating C12 (invitation expiry duration).** The existing 7-day
    (`INVITATION_EXPIRY_SECONDS=604800`) default is kept exactly as-is; this feature
    introduces no new expiry logic. The broader, project-wide `OPEN_ISSUES.md` C12 entry
    remains open at the project level, outside this feature's scope to close.
12. **Any Mobile (Flutter) implementation.** This document, like the original audit, is
    scoped to Web; Mobile is not addressed here.
13. **[Superseded by Step 2D — kept for history, no longer out of scope.]**
    Draft 4 excluded "implementing P0 itself" from this round, per the Owner's then-open
    sequencing question. The Owner's Step 2D **one-wave** decision now confirms P0's
    actual migration, entity changes, and `InviteMemberDto` update **are** to be
    implemented in the same round as Pull discovery (§14) — see §15 and §1. This item is
    **no longer on the out-of-scope list**; retained here only so the revision history
    stays legible. (BA itself still writes no code either way — see §Rules — this entry
    is about the feature's build scope, not this document's own output.)

---

## 14. Recipient discovery mechanism (Pull) — Owner decision, Step 2C

**Locked:** recipient discovery is **Alternative B (Pull) only**.

- **`GET /invitations/mine`** (new endpoint): self-scoped, authenticated, no `familyId` or
  other caller-supplied filter. Server resolves which `PENDING`, unexpired
  `family_invitations` rows match the caller's own account identifier(s) — today that
  means `phone` only (current schema, Confirmed Fact 9); once P0 (§15) lands, `email` too.
- **Home-screen banner**: whenever that call returns ≥1 match, Home shows a banner/section
  surfacing it (family name; a count if more than one). Tapping it enters MF-1 (§4).
- **Checked on every Home load, not just once at invite-creation time.** This is the
  specific requirement that makes the mechanism cover a recipient who **registers after**
  the invitation already existed: there is no "did we already notify this person"
  one-time gate on the discovery side — every Home load re-resolves matches fresh against
  whatever account now exists. (Compare: the existing, unrelated `invite()` notification
  enqueue only ever checks for a matching user *at invite-creation time* — that pre-existing
  behavior is untouched, §13.2, and is precisely the gap this Pull mechanism is designed
  to not repeat.)
- Since discovery now happens entirely in-app, post-authentication, this document no
  longer treats "the recipient already holds a raw token/link" as a precondition anywhere
  (§3) — a major simplification versus drafts 1–3.

**Acceptance criteria:**
- AC1: A user with a matching `PENDING`, unexpired invitation sees the Home banner the
  very next time they load Home after either (a) the invitation being created (if they
  already had a matching account) or (b) completing registration/getting a matching
  phone/email on their account (if the invitation pre-dates their account) — whichever
  happens later.
- AC2: `GET /invitations/mine` returns only invitations matching the **caller's own**
  identifier — never another user's.
- AC3: An invitation that becomes non-`PENDING` (accepted/declined/expired/revoked) no
  longer appears in a subsequent `GET /invitations/mine` call or Home banner.
- AC4: The banner never appears for an unauthenticated/guest Home visit (§11 AC2).
- AC5: Multiple simultaneous matching invitations (e.g., invited to two different
  families) are all surfaced, not just the first found.

---

## 15. P0 — schema/DTO direction, approved (Step 2D); implementation ships this round alongside Pull discovery

**Owner decision, Step 2C, "approved in principle," now confirmed final by Step 2D:**
this remains a **direction** for the SA step to design its migration/DTO contract
against — this BA document does not itself write the migration/entity/DTO code (§Rules)
— but, per Step 2D, it is no longer merely a future-round direction: the Owner has
confirmed P0's **implementation ships in the same round** as Pull discovery (see
"Sequencing" below and §13.13, updated).

- `family_invitations.email`: new column, **nullable and usable** (an invitation may now
  target an email instead of a phone).
- `family_invitations.phone`: becomes **nullable** (today it is `varchar(32)`,
  non-nullable — Confirmed Fact 9/original entity read).
- `InviteMemberDto`: accepts phone **OR** email (today, phone-only,
  `apps/api/src/families/dto/invite-member.dto.ts`).
- **Validation rule — Owner decision, Step 2D, final (previously left open as Remaining
  Ambiguity 3):** **at-least-one-of**. An invitation (and, by extension, `InviteMemberDto`)
  is valid whenever phone only, email only, or both are provided; it is rejected **only**
  when both phone and email are absent or invalid. Each identifier that *is* provided
  keeps its own existing normalization/validation rules unchanged (e.g. whatever phone
  format validation exists today continues to apply to phone; the same principle applies
  to email) — this decision does not introduce or imply any new per-field validation
  logic beyond the at-least-one-of presence rule itself. This closes the "exactly one /
  at-least-one / both allowed" question draft 4 left for SA to design.

**Sequencing — Owner decision, Step 2D, final (previously Remaining Ambiguity 1,
"one wave" vs. phased):** P0's actual migration, entity changes, and `InviteMemberDto`
update ship **in the same round/build as** `GET /invitations/mine` and the Home banner
(§14) — not phased into a later round. This combined delivery must still satisfy §14's
core requirement: covering a recipient who registers *after* the invitation was already
created. Alternative A (push notification) remains explicitly **not** built this phase,
unchanged (§13.2).

**Consequence for this feature, updated:** because P0 and Pull discovery now ship
together by Owner decision, `GET /invitations/mine` (§14) matching by phone **or** email
is expected to be functional from day one for this feature — the AUTH-V1 coverage gap
(Confirmed Fact 4) is not expected to persist into a later round the way draft 4 flagged
as a risk. (This document still does not implement any of this — SA/Backend do — but the
sequencing question that made that risk real in draft 4 is now closed.)

---

## Owner decisions (locked)

1. **Multi-family after accept:** static success screen naming the family directly, then
   redirect to `/home`; switcher deferred (§7, §12).
2. **Login required before preview/accept:** no public/auth-free peek state (§11) —
   though now largely moot in practice per §14's discovery mechanism.
3. **Pending-invitation visibility:** all OWNER/ADMIN see all pending invitations for the
   family, not filtered by sender (§9).
4. **No decline notification:** confirmed, not added (§10).
5. **Expiry duration:** 7-day/604800s default kept as-is, not renegotiated (Confirmed
   Fact 8, §13.11).
6. **Recipient discovery = Alternative B (Pull) only** (Step 2C): `GET /invitations/mine`
   + Home banner, checked on every Home load, covering both "already had an account" and
   "registered later" recipients; Alternative A (push notification) explicitly not
   implemented this phase (§14, §13.2).
7. **P0 approved in principle** (Step 2C): `family_invitations.email` nullable/usable,
   `family_invitations.phone` nullable, `InviteMemberDto` accepts phone OR email — a
   locked direction for SA (§15). **Sequencing note:** "not built this round" was Step
   2C's original framing; superseded by decision 10 below (Step 2D) — implementation now
   ships this round, in the same wave as Pull discovery (§13.13).
8. **Decline is terminal** (Step 2C): a `DECLINED` token can never later be accepted,
   under any circumstance; attempting to must return a distinguishable business error and
   never create a `family_members` row (§8.3, §10 AC7).
9. **P0 validation rule = at-least-one-of** (Step 2D): `family_invitations`/
   `InviteMemberDto` is valid with phone only, email only, or both; rejected only when
   both are absent/invalid; each provided identifier keeps its own existing
   normalization/validation rules unchanged (§15).
10. **Implementation order = one wave** (Step 2D): P0's schema/DTO implementation and
    Pull discovery (`GET /invitations/mine` + Home banner) ship together in the same
    round, not phased apart, and must cover a recipient who registers after the
    invitation was created; Alternative A (push notification) remains not built this
    phase, unchanged (§15, §14, §13.2). Cancel/revoke of a pending invitation stays out
    of scope and deferred — unchanged by this decision (§13.9, "Remaining ambiguities").

## Resolved this round (previously open, now closed — not carried forward as ambiguities)

- **"How does a recipient ever receive/open an invitation?"** (previously Remaining
  Ambiguity 1, draft 3). Fully resolved by Owner decision 6 / §14 — the Pull mechanism is
  a complete, self-sufficient discovery path that does not depend on any link, notification,
  or out-of-band channel.
- **"Should `register/page.tsx` honor `returnTo`?"** (previously Remaining Ambiguity 2,
  draft 3). Closed out as **moot**, not answered either way by the Owner: since discovery
  no longer depends on an external link at all (§14), there is no longer a scenario this
  feature creates where a signed-out recipient needs to be routed back to a specific
  invitation URL after registering. If some *other*, unrelated feature later needs
  register-side `returnTo`, that would be its own decision, not this feature's.
- **P0 vs. `GET /invitations/mine` sequencing** (previously Remaining Ambiguity 1, draft
  4). Resolved by Owner decision 10 / Step 2D: **one wave** — P0's schema/DTO
  implementation ships in the **same round** as `GET /invitations/mine` + the Home
  banner, not a later round. Option (b) from draft 4's framing (ship discovery now,
  P0 later) was **not** chosen (§15).
- **P0's phone/email presence rule** (previously Remaining Ambiguity 3, draft 4).
  Resolved by Owner decision 9 / Step 2D: **at-least-one-of** — phone only, email only,
  or both are valid; rejected only when both are absent/invalid (§15).

## Remaining ambiguities — explicit open items for the Owner (not guessed at)

1. **Cancel/revoke of a pending invitation (formerly UC-ACCEPTINV-11) — unchanged, still
   open.** Not addressed by Step 2C or Step 2D either way. Still deferred, not built, not
   guaranteed for a future round — would need its own explicit Owner go-ahead. No new
   routes, UI, or schema behavior for it are introduced by this revision.

## Assumptions currently in use (stated, not hidden)

- The invitation-preview read endpoint, `GET /invitations/mine`, and the accept/decline
  controller routes are new backend work required to close the original audit's gap
  (wiring up the already-built `acceptInvitation` and adding the new Pull discovery path)
  — treated as in-scope "closing an existing gap plus an Owner-approved new mechanism,"
  not as scope creep, and not on the out-of-scope list.
- Exact route paths/URL/identifier shape for the invitation preview/action screen (e.g.
  keyed by invitation id vs. token) are left to the SA/UI-UX step; nothing in this
  document depends on one specific scheme, and §4/MF-1 explicitly notes the raw-token-in-URL
  assumption from earlier drafts is no longer required.
- Masking convention for phone numbers in the pending-invitations list (§9) mirrors the
  existing `invitedPhoneLastFour` audit-log convention, proposed for consistency, not
  mandated by any canonical doc; an equivalent email-masking convention is flagged as
  needed post-P0 but not designed here.

---

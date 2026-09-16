# Architecture: Accept Family Invitation + Pending Invitations

**Feature slug:** `accept-invitation`
**Author:** `chonai-sa` subagent
**Date:** 2026-09-13
**Status:** Revision 4 — Step 2D (**finalization pass**: BA draft 5 confirms the Owner
approved SA's own Revision-3 proposals — (1) P0 validation = at-least-one-of, (2)
implementation order = one wave — both now **final**, not proposed. This revision is a
status/framing update, not a redesign: every place in Revision 3 that read "proposed,
pending Owner confirmation" is corrected to "Owner-approved, final." One genuine
technical correction was required and is called out explicitly at §G item 8 (below) —
Revision 3 still listed "implementing P0 itself" as out-of-scope, which the one-wave
decision now supersedes.) Still SA-only: **no application code written or modified,
`docs/design.md` not opened/cited/touched, nothing under `apps/` touched, no
migration/test/build/codegen run, nothing staged/committed/pushed.**
This revision replaces Revision 3 in place (same file, same path). Revision 3's own
open questions (§H/§I items 1–2) are now closed by Owner decision; only cancel/revoke
timing remains open (§I).

---

## A. Current state (brief — full verification detail is Revision 2's §A, unchanged and still accurate; not re-derived here)

- `acceptInvitation` (`apps/api/src/families/families.service.ts:258-278`) has no caller
  anywhere in `apps/` today; bearer-token model; no phone/identity check against the
  caller (Confirmed Fact 1). This design does not call it — see §D3.
- Schema, verified live against `chonai_dev` (port 5433) as of Revision 2:
  `family_invitations(id, family_id, invited_by, phone NOT NULL, token UNIQUE, status,
  expires_at, used_at, created_at)`; `invitation_status_enum` currently
  `PENDING/ACCEPTED/EXPIRED/REVOKED` (no `DECLINED`); `family_members` has a DB-level
  `UNIQUE(family_id, user_id)` constraint; `users.phone`/`users.email` both nullable,
  AUTH-V1 rows have `phone = NULL` — this last fact is exactly the gap BA's §14/P0 exist
  to close.
- `invite()` (`families.service.ts:219-256`) only matches an existing user by exact
  `phone`; left completely unmodified by this design (§G.2) — the new
  `GET /invitations/mine` path is independent of it.
- `HttpExceptionFilter` only derives a distinguishing error `code` from a structured
  `{code, message}` exception payload — the contract below uses structured codes
  throughout (§E), now including a new code for terminal decline.

---

## B. Blockers — resolved

Revision 2 identified recipient discovery as the sole blocker and resolved it in principle
via Alternative B. The Owner has since made the choice final (Step 2C, decision 1):
**recipient discovery ships as Alternative B (Pull) only.** There is no remaining
blocker to this feature's core design. The two residual items from Revision 2 remain
exactly as characterized there, neither now a blocker:

- **Register-flow `returnTo` gap**: real, disclosed, **moot in practice this round**
  per BA §11 — the only entry point to an invitation is now the authenticated Home
  banner, so the signed-out-recipient-clicks-an-external-link scenario this gap was about
  no longer arises in this feature's flow. Left untouched (§G.4).
- **"Wrong identifier or no account ever" edge case**: still genuinely out of reach
  without a new external SMS/email vendor — **not designed further**, per the project's
  standing "never introduce a new vendor without flagging it" rule. Unaffected by Step 2C.

---

## C. Alternatives — B chosen, no re-comparison

Per Owner decision (Step 2C, decision 1), **Alternative B (Pull) is the only recipient-
discovery mechanism built this phase.** Revision 2's full A-vs-B comparison is superseded
and not reproduced here — see Revision 2 in version history if the comparison itself is
needed again. **Alternative A (push notification via the existing Notifications system)
is explicitly not built this phase** and is noted only as a possible independent future
addition; it is not compared against, designed against, or depended upon by anything in
§D below.

The shared prerequisite both alternatives required in Revision 2 — **P0** (`email`
column, nullable `phone`, `InviteMemberDto` widened) — is unchanged as a prerequisite of
B alone, and is now itself an Owner-locked direction (decision 2, §15 of BA's doc). §D1
below gives it a concrete shape.

---

## D. Recommended target architecture

### D1. Recipient discovery (Alternative B, concrete — unchanged in mechanism from Revision 2)

- **New endpoint**: `GET /invitations/mine` — self-scoped, `JwtAuthGuard` only, no
  `familyId` or client-supplied identifier. Resolves the caller's own `phone`/`email`
  server-side from their own `User` row, returns every `PENDING`, unexpired
  `family_invitations` row matching either (§E).
- **Home-screen banner**: `apps/web/app/home/page.tsx` calls this endpoint on every Home
  load (not cached across navigations — a fresh call each load, per BA AC1/§14). ≥1 match
  → banner "Bạn có lời mời tham gia gia đình `<Family Name>`" (or a count if >1). Tap →
  invitation preview/action screen at `/invite/:token` (route/identifier scheme is SA's
  call per BA's explicit delegation — token-keyed, consistent with Revision 1/2, since
  `GET /invitations/mine`'s response already carries the token to an already-authenticated
  caller, so there is no shareable-link concern in exposing it here).
  Banner never renders for a guest/unauthenticated Home visit — the call is simply not
  made, mirroring the existing `allowGuest` convention (BA §11 AC2).
- `invite()`'s existing phone-match notification path is **left completely unmodified** —
  B does not require or depend on it (§G.2).

### D2. P0 — schema/DTO direction, concrete shape (Owner-approved, final; implementation ships this round)

BA's §15 locked the *direction* (email nullable-and-usable, phone nullable,
`InviteMemberDto` phone-or-email) in Step 2C and, per Step 2D (BA draft 5, Owner
decisions 9–10), has now **finalized** the two points Revision 3 left as SA proposals:
the invitation-level validation rule, and the P0/discovery sequencing. Both match what
Revision 3 proposed — see below. Concrete shape:

- **`family_invitations.email varchar(160) NULL`** (new column).
- **`family_invitations.phone`** relaxed `NOT NULL → NULL` (precedented exactly by
  `users.phone`/`users.email` in `1755600000000-AuthEmailPassword.ts`).
- **Validation rule — at-least-one-of, both allowed (Owner decision, Step 2D, final —
  BA §15/Owner decision 9).** An invitation row must have `phone IS NOT NULL OR email IS
  NOT NULL`; having both set is permitted, not rejected. Enforced both at the DB level
  (`CHECK (phone IS NOT NULL OR email IS NOT NULL)`, additive, no backfill needed since
  existing rows already have `phone NOT NULL`) and in `InviteMemberDto` (a class-validator
  custom check, e.g. `@ValidateIf`/a small custom decorator asserting at least one of
  `phone`/`email` is present). This was SA's Revision-3 recommended default; the Owner has
  now approved it as final, so it is design guidance Backend implements as-is, not a
  proposal Backend should re-litigate.
  **Rationale (unchanged from Revision 3, restated as the finalized rule's justification,
  not a pending pitch):**
  - *Not chosen: exactly-one-of.* Would force a sender who legitimately knows both the
    recipient's phone and email to arbitrarily discard one, for no correctness benefit —
    `GET /invitations/mine`'s matching is an OR against both fields anyway, so having both
    only *widens* the chance of a correct match (e.g. the recipient later registers with
    whichever identifier they have handy). Exactly-one would also complicate the DTO/entity
    with no offsetting simplicity gain.
  - *Not chosen: both-required.* Directly contradicts BA's stated intent ("accepts phone
    **OR** email") and regresses today's phone-only senders who don't know a recipient's
    email at all.
  - **Final: at-least-one-of.** Matches BA's "OR" framing exactly, imposes the minimum
    necessary constraint (an invitation must be findable by *something*), and needs only
    one additive `CHECK` constraint plus one custom DTO validator — no new complexity
    beyond what P0 already requires. Each identifier that *is* provided keeps its own
    existing normalization/validation rules unchanged (BA §15) — the `CHECK` constraint
    and DTO validator add only the presence rule, no new per-field validation logic.
- **`InviteMemberDto`**: `{ phone?: string; email?: string }`, both optional individually,
  the at-least-one rule enforced by the custom validator above (mirrors the existing
  precedent of a nullable-pair validation already accepted for `users.phone`/`email`).
- **Correctness requirement carried into `GET /invitations/mine` (§F)**: because both
  `phone` and `email` are nullable post-P0, the matching query must never let two `NULL`s
  count as a match — each clause must be null-guarded (`phone IS NOT NULL AND phone =
  :callerPhone`), never a bare `phone = :callerPhone` that could be satisfied by
  `NULL = NULL` under a permissive ORM/driver translation.
- **Sequencing — one wave (Owner decision, Step 2D, final — BA §15/Owner decision 10):**
  P0's actual migration, entity changes, and `InviteMemberDto` update ship in the **same**
  implementation round as `GET /invitations/mine` and the Home banner, not phased into a
  later round. This is exactly what Revision 3 recommended (below), now confirmed rather
  than proposed. Rationale (unchanged): `GET /invitations/mine` degrades to phone-only
  matching without P0 in code, which reproduces verbatim the exact AUTH-V1 coverage gap
  (Confirmed Fact 4) this whole feature exists to close — the majority of the target user
  base (email-registered AUTH-V1 recipients) would see a discovery mechanism that can
  never surface anything for them. Since P0 is fully additive with no data migration/
  backfill (§D2 above), bundling it does not meaningfully raise implementation risk or
  scope for Backend relative to shipping it as a separate round. This combined delivery
  must still cover a recipient who registers *after* the invitation was created (BA §15) —
  unaffected by bundling, since §D1's Home-banner mechanism already re-resolves matches on
  every load regardless of when P0 lands.

### D3. Idempotency & terminal-decline contract — locked, extends Revision 2

**Design principle (unchanged from Revision 2):** idempotent success for the *same
acting user* replaying their own already-resolved action; a conflicting action by a
different identity, or against a token in a different terminal state, is a hard conflict.
**New this revision, per BA §8.3/§10 (Step 2C decision 3):** a `DECLINED` token is a
**hard terminal state with its own distinguishable error**, checked **before** any
idempotency/"already a member" shortcut logic, and this precedence is a correctness
requirement, not a stylistic choice — it is what prevents a "declined, but recipient
happens to already be a member of that family via some other path" edge case from
silently returning a success outcome instead of the decline error.

**Mechanics (contract, not code) — accept:**
1. Fetch the invitation row by token. Not found → `404 INVITATION_NOT_FOUND`.
2. **Terminal-decline check, first, unconditionally:** if `status === 'DECLINED'` →
   `409 INVITATION_DECLINED` — regardless of the caller's identity, regardless of whether
   the caller already holds a `family_members` row for that family via any other route,
   regardless of how much time has passed since the decline. **No code path past this
   point may run for a `DECLINED` token.**
3. If `status === 'PENDING'` and `expires_at < now()` → conditional update to `EXPIRED`
   (first caller to observe it wins the write) → `409 INVITATION_EXPIRED`.
4. If `status === 'ACCEPTED'`: if `resolved_by_user_id` matches the caller →
   `200 { familyId, familyName, outcome: "ALREADY_MEMBER" }` (same-user replay,
   idempotent); otherwise → `409 INVITATION_ALREADY_USED`.
5. If `status === 'REVOKED'` → `409 INVITATION_ALREADY_USED` (unreachable this round, no
   revoke endpoint exists — handled only for forward-compatibility).
6. If `status === 'PENDING'` and unexpired → conditional
   `UPDATE family_invitations SET status='ACCEPTED', resolved_by_user_id=:userId,
   used_at=now() WHERE id=:id AND status='PENDING' AND expires_at > now()`, then insert
   `family_members`. Affected 0 rows (lost a race to a concurrent request) → re-fetch and
   re-run steps 2-6 against the new state (this is what makes double-submit/timeout-retry
   resolve identically to a plain replay). A true concurrent-insert race on
   `family_members` is caught by the existing `UNIQUE(family_id, user_id)` DB constraint
   and folded into `ALREADY_MEMBER`, never surfaced as a raw DB error.

**Mechanics — decline:**
1. Fetch by token. Not found → `404 INVITATION_NOT_FOUND`.
2. If `status === 'DECLINED'` already → `200 { outcome: "ALREADY_DECLINED" }` for **any**
   caller (decline never creates a row, so there is no identity-based conflict to guard
   against here — unlike accept, replaying a decline from a different caller is harmless).
3. If `status === 'PENDING'` and `expires_at < now()` → flip to `EXPIRED` →
   `409 INVITATION_EXPIRED`.
4. If `status === 'ACCEPTED'` → `409 INVITATION_ALREADY_USED` (cannot decline something
   already joined).
5. If `status === 'REVOKED'` → `409 INVITATION_ALREADY_USED`.
6. If `status === 'PENDING'` and unexpired → conditional update to `DECLINED`, set
   `resolved_by_user_id` → `200 { outcome: "DECLINED" }`.

**Additive schema element (unchanged from Revision 2):**
`family_invitations.resolved_by_user_id uuid NULL REFERENCES users(id) ON DELETE SET
NULL` — set on any accept/decline transition, never on a lazy `EXPIRED` flip. Without it,
"replay by the same user" isn't knowable from the schema, especially for decline (which
creates no `family_members` row to cross-check against).

The legacy `acceptInvitation(token, userId)` (`families.service.ts:258-278`) remains
**completely untouched and uncalled** by this design — `families.service.spec.ts` stays
valid and unmodified, per CLAUDE.md's standing instruction to preserve that file as-is.

### D4. Preview — side-effect-free by design (unchanged from Revision 2)

`GET /invitations/:token` performs **zero writes**. It runs the same classification
logic as steps 1-2 of accept/decline above (not found / **declined** / expired-computed-
only / already-used / valid), so preview, accept, and decline all agree on state from one
shared source of truth — including the new declined case, which preview now reports as
`409 INVITATION_DECLINED` rather than folding it into `INVITATION_ALREADY_USED` (BA
requires the distinction be visible wherever a caller can probe state, not accept alone).
The lazy `EXPIRED` persistence happens only inside accept/decline, never as a side effect
of a read.

---

## E. API / state / error contract

All under the existing `/api/v1` global prefix (`main.ts:28`, unchanged).

| Route | Guards | Success | Failure |
|---|---|---|---|
| `GET /invitations/mine` (new) | `JwtAuthGuard` only | `200 [{ token, familyName, expiresAt }]` (empty array if none) — self-scoped, resolved server-side from the caller's own `phone`/`email` (post-P0), never client-supplied | `401 UNAUTHORIZED` |
| `GET /invitations/:token` | `JwtAuthGuard` | `200 { familyName, expiresAt }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_DECLINED` / `409 INVITATION_EXPIRED` (computed, not persisted) / `409 INVITATION_ALREADY_USED` |
| `POST /invitations/:token/accept` | `JwtAuthGuard`, `MutationRateLimitGuard` | `200 { familyId, familyName, outcome: "JOINED" \| "ALREADY_MEMBER" }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_DECLINED` (checked **before** any idempotency shortcut, §D3) / `409 INVITATION_EXPIRED` (persists flip) / `409 INVITATION_ALREADY_USED` |
| `POST /invitations/:token/decline` | `JwtAuthGuard`, `MutationRateLimitGuard` | `200 { outcome: "DECLINED" \| "ALREADY_DECLINED" }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_EXPIRED` (persists flip) / `409 INVITATION_ALREADY_USED` |
| `GET /families/:familyId/invitations` | `FamilyRoleGuard` + `RequireFamilyRole(OWNER, ADMIN)` | `200 [{ id, maskedPhone \| maskedEmail, expiresAt }]` — all `PENDING`, unexpired, unfiltered by `invitedBy` (BA §9 AC3) | `403 FORBIDDEN` (existing `FamilyRoleGuard` behavior, unchanged) |
| any of the above | — | — | `401 UNAUTHORIZED` (unauthenticated) / `429 RATE_LIMITED` (mutating routes only) |

**Error codes, complete list:**

| Code | HTTP | Meaning |
|---|---|---|
| `INVITATION_NOT_FOUND` | 404 | No `family_invitations` row for this token. |
| `INVITATION_EXPIRED` | 409 | `status` was `PENDING` but `expires_at < now()` at time of check; lazily flipped to `EXPIRED` by whichever accept/decline call first observes it. |
| `INVITATION_ALREADY_USED` | 409 | `status` is `ACCEPTED` (by a different user than the caller) or `REVOKED`. |
| `INVITATION_DECLINED` | 409 | **New this revision.** `status` is `DECLINED` — distinguishable from `INVITATION_ALREADY_USED` per BA §8.3, checked before any idempotency shortcut, never becomes a success under any caller/timing. |
| `FORBIDDEN` | 403 | Existing `FamilyRoleGuard` rejection (not OWNER/ADMIN, or not a member). |
| `UNAUTHORIZED` | 401 | Existing `JwtAuthGuard` rejection. |
| `RATE_LIMITED` | 429 | Existing `MutationRateLimitGuard` rejection. |

**Full state-transition table** (`invitation_status_enum`: `PENDING → ACCEPTED | DECLINED
| EXPIRED`; `REVOKED` defined, unreachable this round — no revoke endpoint exists):

| Current state | Action | Precedence order | Result |
|---|---|---|---|
| *(no row)* | any | — | `404 INVITATION_NOT_FOUND` |
| `DECLINED` | accept (any caller, any time) | **Checked first, before expiry/idempotency/membership logic** | `409 INVITATION_DECLINED`; **never** creates a `family_members` row |
| `DECLINED` | decline (any caller) | after not-found check | `200 ALREADY_DECLINED` (idempotent, harmless) |
| `PENDING`, expired | accept or decline | after decline-check | `409 INVITATION_EXPIRED`; row flips to `EXPIRED` |
| `PENDING`, unexpired | accept, fresh | — | `200 JOINED`; `family_members` row inserted, `resolved_by_user_id` set |
| `PENDING`, unexpired | accept, same-user retry/double-submit | race resolved by conditional UPDATE + `UNIQUE(family_id,user_id)` | `200 JOINED` (winner) / `200 ALREADY_MEMBER` (loser) |
| `PENDING`, unexpired | decline, fresh | — | `200 DECLINED`; row flips to `DECLINED`, `resolved_by_user_id` set; no `family_members` row ever |
| `ACCEPTED` | accept, same user who accepted it | `resolved_by_user_id` match | `200 ALREADY_MEMBER` |
| `ACCEPTED` | accept, different user | — | `409 INVITATION_ALREADY_USED` |
| `ACCEPTED` | decline | — | `409 INVITATION_ALREADY_USED` (cannot decline what's already joined) |
| `REVOKED` | accept or decline | — | `409 INVITATION_ALREADY_USED` (unreachable this round, forward-compat only) |
| `EXPIRED` | accept or decline | — | `409 INVITATION_EXPIRED` |
| any status, still-a-member edge case (recipient already belongs to the family via another path, e.g. a second invitation) | accept | **decline-check (if `DECLINED`) always wins over this** | if `PENDING`/unexpired: `200 ALREADY_MEMBER`, no duplicate row; if `DECLINED`: `409 INVITATION_DECLINED` per the precedence rule above — this is the exact edge case BA's ordering requirement targets |

**Schema additions, full list (all additive, all nullable, no data migration):**
1. `invitation_status_enum` `ADD VALUE 'DECLINED'` (precedented by
   `1755100000000-Slice02Schema.ts:21` / `1755300000000-Slice06Schema.ts:21`).
2. `family_invitations.email varchar(160) NULL` (P0, §D2).
3. `family_invitations.phone` relaxed `NOT NULL → NULL` (P0, §D2; precedented by
   `1755600000000-AuthEmailPassword.ts`'s identical treatment of `users.phone`).
4. `family_invitations.resolved_by_user_id uuid NULL REFERENCES users(id) ON DELETE SET
   NULL` (§D3).
5. `CHECK (phone IS NOT NULL OR email IS NOT NULL)` on `family_invitations` (P0 validation
   rule, §D2 — Owner-approved, final, Step 2D decision 9).

---

## F. Security and rate-limit requirements

**Mandatory before production:**
- Preview performs zero writes (§D4) — no write left to rate-limit for correctness
  reasons.
- Accept/decline's conditional `UPDATE ... WHERE status = 'PENDING'` plus
  `family_members`'s existing `UNIQUE(family_id, user_id)` constraint together prevent a
  duplicate membership row under true concurrency (§D3) — a correctness requirement, not
  optional hardening.
- **The `DECLINED` terminal check must be the first status branch evaluated in both the
  accept handler and the preview classification function**, before any expiry check,
  idempotency check, or membership lookup — enforced as a code-review/test requirement
  for Backend/Tester, not just a documentation note, since getting the order wrong is
  exactly what would let the "declined but already a member via another path" edge case
  silently succeed.
- `resolved_by_user_id` is an internal idempotency aid only — never exposed in any
  response shape in §E.
- `GET /invitations/mine`'s query resolves the caller's `phone`/`email` **server-side
  only**, from their own authenticated `User` row — never a client-supplied identifier.
- **Post-P0 null-safety**: with `phone` and `email` both nullable, `GET /invitations/mine`
  and any other identifier-matching query must null-guard each clause
  (`phone IS NOT NULL AND phone = :callerPhone`) so two `NULL`s are never treated as a
  match — a correctness/security requirement, not hardening (§D2).
- `GET /families/:familyId/invitations` masking: today phone-only
  (`invitedPhoneLastFour` convention); post-P0, an invitation may carry an email instead —
  Backend/Frontend need an equivalent masked-email convention (e.g. `t***@gmail.com`),
  flagged by BA §9, not designed further here (cosmetic, not a security requirement).

**Hardening, deferrable:**
- A dedicated, lighter-weight rate limit on `GET /invitations/:token` and
  `GET /invitations/mine` specifically — token-enumeration is already impractical against
  a `randomUUID()` token space; `GET /invitations/mine` takes no client-supplied
  parameter at all. Can ship without this and add later if real abuse is observed.
- A short-TTL cache key (`invitations:mine:<userId>`, matching the existing
  `CacheService` convention) on `GET /invitations/mine`, since it is called on every Home
  load — a performance optimization, not a correctness requirement; must invalidate (or
  tolerate a short staleness window) on accept/decline of the same user's invitations.
- No new audit-log calls are added by this design (unchanged from Revision 2, per BA
  §10 AC6/§13.6 — recorded as an observation only).

---

## G. Explicit out-of-scope (restated)

1. **Shareable URL / "Copy Link" UI.** Not built. Discovery is entirely in-app via
   `GET /invitations/mine` + Home banner (§D1) — no external link is constructed,
   displayed, or transmitted anywhere.
2. **Alternative A (push/in-app notification carrying a deep link).** Explicitly not
   built this phase (Owner decision, Step 2C). `invite()`'s existing phone-match
   notification enqueue is left exactly as-is — not enhanced, not extended to carry a
   link, not migrated to email-match even after P0. Noted only as a possible independent
   future addition, not designed against here.
3. **Any auth-architecture change.** All five routes in §E reuse the existing
   `JwtAuthGuard` bearer-token model unchanged.
4. **Register/`page.tsx` changes.** Not touched. BA §11 confirms the register-`returnTo`
   ambiguity from earlier drafts is now moot — no flow in this feature routes a
   signed-out recipient through register with a token to preserve.
5. **Cancel/revoke of a pending invitation.** `REVOKED` remains defined but unreachable
   this round (§D3/§E handle it only for forward-compatibility).
6. **Audit-log enhancement.** The missing `AuditService.record(...)` call on the legacy
   `acceptInvitation` and its absence on all five new/wired routes are recorded
   observations only, not a requirement of this round.
7. **Notification-system redesign.** No change to `NotificationsService`, the
   notification queue, or the notification data model.
8. **[Superseded by Step 2D — correction, not a redesign.]** Revision 3 listed
   "implementing P0 itself" here as out-of-scope, reasoning that §D2 was only a direction
   for a *future* round. That framing is now **incorrect**: per the Owner's Step 2D
   one-wave decision (BA §13.13/§15/Owner decision 10), P0's actual migration, entity
   changes, and `InviteMemberDto` update **are** built in this round, alongside Pull
   discovery — see §D2, §H. This item is removed from the out-of-scope list; retained
   here, struck through in effect, only so the revision history stays legible (mirroring
   how BA's own §13.13 handled the same correction). What remains genuinely out of scope
   is unchanged from Revision 3: no auth-architecture change, no register/`page.tsx`
   changes, no revoke/cancel, no audit-log enhancement, no notification-system change
   (items 3–7, 9–12 below).
9. **Any Mobile (Flutter) implementation.** Scoped to Web only, per BA.
10. **Family switcher / multi-family navigation UI.** Explicitly deferred; no change to
    `useCurrentFamily()`.
11. **Renegotiating C12 (7-day invitation expiry).** Kept exactly as-is.
12. **Hardcoded-English notification-title bug** (`families.service.ts:240`). Recorded
    observation only, not fixed this round.

---

## H. Implementation prerequisites

Both items Revision 3 listed here as pending Owner confirmation (the P0 validation rule
and the P0/discovery sequencing) are now **closed** by Step 2D (BA draft 5, Owner
decisions 9–10) — nothing blocks Backend starting on those grounds. Before Backend
starts:
1. Four additive migrations are ready to be authored by Backend (not SA), all shipping
   in this round per the one-wave decision: the `DECLINED` enum value, the P0
   `family_invitations` column changes (`email` new/nullable, `phone` relaxed to
   nullable, the `CHECK (phone IS NOT NULL OR email IS NOT NULL)` constraint), and
   `resolved_by_user_id` — no data backfill needed for any of them (§D2, §E schema
   additions list).
2. Backend implements the classification/precedence order in §D3/§F exactly as specified
   (`DECLINED` checked before any idempotency/membership shortcut) — this is the one
   piece of this design most likely to be silently gotten wrong if implemented from the
   state-transition table alone without reading §D3's step-by-step order.
3. UI/UX confirms exact placement/copy for the Home banner and the masked-email display
   convention on the pending-invitations list (§F) — both flagged, neither designed here.

---

## I. Owner decisions still required

Down to one item. Both P0-related questions Revision 3 posed here are now **closed**:

- ~~P0 validation rule~~ — **closed, final** (Step 2D, Owner decision 9): at-least-one-of
  `phone`/`email` on `family_invitations`, both allowed simultaneously, enforced via an
  additive `CHECK` constraint plus a custom `InviteMemberDto` validator (§D2), exactly as
  Revision 3 proposed.
- ~~P0/discovery sequencing~~ — **closed, final** (Step 2D, Owner decision 10): P0 ships
  in the **same** round as `GET /invitations/mine` + Home banner, exactly as Revision 3
  recommended (§D2).

**Remaining:**

1. **Cancel/revoke of a pending invitation** — unchanged, still genuinely open, not
   addressed by Step 2C or Step 2D either way (BA "Remaining ambiguities" #1). No design
   proposed here; would need its own explicit Owner go-ahead before any future round
   designs it.

Everything else previously open in Revision 2/3 (recipient-discovery mechanism, the
idempotency contract shape, the preview side-effect design, the P0-approval-in-principle
question, the P0 validation rule, and the P0/discovery sequencing) is now either
Owner-decided (Step 2C/2D) or a locked, concrete design in §D/§E.

---

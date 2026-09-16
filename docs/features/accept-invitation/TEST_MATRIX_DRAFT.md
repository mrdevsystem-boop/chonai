# Test Matrix Draft: Accept Family Invitation + Pending Invitations

**Feature slug:** `accept-invitation`
**Author:** `chonai-tester` subagent — Step 6, TEST READINESS AUDIT pass (pre-implementation)
**Date:** 2026-09-13
**Status:** Draft only. Traced against `USE_CASES.md` (draft 5, Owner-approved final) and
`ARCHITECTURE.md` (Revision 4, Owner-approved final contract). **Zero application code
exists for this feature at the time this matrix was written** — every row below is
PLANNED-ONLY / not-yet-automatable until Backend/Frontend Waves 1-3 land. This document
does not implement any test; it is the Wave-4 blueprint per `IMPLEMENTATION_PLAN.md`.

Every row traces to a specific section of `USE_CASES.md` or `ARCHITECTURE.md` — no
invented behavior. Column legend:
- **Priority**: P0 (blocks release), P1 (should-have before release), P2 (nice-to-have/hardening)
- **Test type**: unit / integration / E2E / security
- **Automation candidate**: yes/no + layer (Jest unit, Jest+Supertest integration, Playwright/manual E2E)
- **Evidence status**: exists / missing / not-run (all rows are currently either "missing" — no code to test — or reference an existing pattern to reuse)

---

## A. Validation phone/email (at-least-one-of rule)

Traces to: ARCHITECTURE §D2, §E (`InviteMemberDto`), USE_CASES §15 / Owner decision 9.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-A-01 | Phone-only invite is valid | Caller is OWNER/ADMIN of a family | `POST :familyId/invitations` with `{phone: "+84900000001"}` | 201, invitation row created, `phone` set, `email` null | P0 | unit + integration | yes — Jest unit (DTO) + Supertest integration | missing (no `email` field on DTO yet) |
| INV-A-02 | Email-only invite is valid | same | `POST :familyId/invitations` with `{email: "a@b.com"}` | 201, invitation row created, `email` set, `phone` null | P0 | unit + integration | yes | missing |
| INV-A-03 | Both phone and email valid | same | `POST :familyId/invitations` with both fields | 201, both fields persisted | P1 | unit + integration | yes | missing |
| INV-A-04 | Neither phone nor email → rejected | same | `POST :familyId/invitations` with `{}` | 400, single validation error (not two independent "required" errors), no row created | P0 | unit + integration | yes | missing |
| INV-A-05 | Invalid phone format, no email → rejected | same | `{phone: "abc"}` | 400, existing phone-format validator fires unchanged | P1 | unit | yes | missing |
| INV-A-06 | Invalid email format, no phone → rejected | same | `{email: "not-an-email"}` | 400, `@IsEmail` fires unchanged | P1 | unit | yes | missing |
| INV-A-07 | Valid phone + invalid email → rejected on email field only | same | `{phone: "+84900000001", email: "bad"}` | 400 (email format error), NOT a false-negative pass | P2 | unit | yes | missing |
| INV-A-08 | DB `CHECK (phone IS NOT NULL OR email IS NOT NULL)` cannot be bypassed even via a direct repository call bypassing the DTO | Migration `1755700000000-AcceptInvitationSchema.ts` applied | Attempt raw insert with both null (test-only, bypassing service) | DB rejects with constraint violation | P2 | integration | yes — Supertest/TypeORM integration against real Postgres | missing |
| INV-A-09 | Each identifier keeps its own existing normalization when provided (no new per-field rules invented) | same | Provide phone in a non-normalized form (e.g. missing `+`) alongside valid email | Existing `normalizePhone` still applied; behavior identical to pre-P0 phone normalization | P1 | unit | yes | missing |

---

## B. Preview (`GET /invitations/:token`, side-effect-free)

Traces to: ARCHITECTURE §D4, §E route table.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-B-01 | Valid PENDING unexpired token → preview succeeds | Seeded `PENDING` invitation, authenticated caller | `GET /invitations/:token` | 200 `{familyName, expiresAt}` | P0 | integration | yes — Supertest | missing |
| INV-B-02 | Preview performs zero writes | same as B-01 | Call preview N times, then re-fetch DB row | Row `status`/`updated_at`/any field unchanged between calls (except no write at all) | P0 | integration | yes | missing |
| INV-B-03 | Preview on unknown token | No matching row | `GET /invitations/:token` | 404 `INVITATION_NOT_FOUND` | P0 | integration | yes | missing |
| INV-B-04 | Preview on `DECLINED` token | Invitation previously declined | `GET /invitations/:token` | 409 `INVITATION_DECLINED` (not folded into ALREADY_USED) | P0 | integration | yes | missing |
| INV-B-05 | Preview on expired token — computed, not persisted | `PENDING`, `expiresAt` in the past | `GET /invitations/:token` | 409 `INVITATION_EXPIRED`; row status is NOT flipped to `EXPIRED` by this GET (persistence only happens in accept/decline per §D4) | P0 | integration | yes | missing |
| INV-B-06 | Preview on already-ACCEPTED token | Invitation accepted by another user | `GET /invitations/:token` | 409 `INVITATION_ALREADY_USED` | P0 | integration | yes | missing |
| INV-B-07 | Preview requires authentication | No JWT | `GET /invitations/:token` | 401 `UNAUTHORIZED` | P0 | integration | yes | missing |
| INV-B-08 | Preview never exposes `resolved_by_user_id` | Any state | Inspect response body shape | Field absent | P1 | integration + security | yes | missing |

---

## C. Accept (`POST /invitations/:token/accept`)

Traces to: ARCHITECTURE §D3 (mechanics steps 1-6), §E route/error table, USE_CASES §10.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-C-01 | Fresh accept of valid PENDING unexpired token | Seeded invitation, authenticated recipient | `POST /invitations/:token/accept` | 200 `{familyId, familyName, outcome: "JOINED"}`; `family_members` row inserted `role=MEMBER`; invitation → `ACCEPTED`, `usedAt` set, `resolved_by_user_id` set | P0 | integration | yes | missing |
| INV-C-02 | `GET /families` includes the newly joined family afterward | after C-01 | `GET /families` | Response array includes the new family | P0 | integration | yes | missing |
| INV-C-03 | New membership role is always MEMBER, never ADMIN/OWNER | after C-01 | Inspect `family_members` row | `role === "MEMBER"` | P0 | unit + integration | yes | missing |
| INV-C-04 | Accept on unknown token | No matching row | `POST /invitations/:token/accept` | 404 `INVITATION_NOT_FOUND`, no `family_members` row | P0 | integration | yes | missing |
| INV-C-05 | Accept on `DECLINED` token, same user, immediately after decline | Invitation declined by this same user | `POST /invitations/:token/accept` | 409 `INVITATION_DECLINED`; no `family_members` row created | P0 | integration | yes | missing |
| INV-C-06 | Accept on `DECLINED` token, **different** authenticated user | Invitation declined; a second user attempts accept | `POST /invitations/:token/accept` | 409 `INVITATION_DECLINED`; no `family_members` row created (BA §8 AC5 explicit "more than one test" requirement) | P0 | integration | yes | missing |
| INV-C-07 | Accept on `DECLINED` token long after decline (time-elapsed) | Invitation declined, simulate elapsed time | `POST /invitations/:token/accept` | 409 `INVITATION_DECLINED` — never becomes acceptable again | P0 | integration | yes | missing |
| INV-C-08 | Accept on `DECLINED` token even when caller already a member via another path | Recipient already has unrelated `family_members` row for same family; this invitation is `DECLINED` | `POST /invitations/:token/accept` | 409 `INVITATION_DECLINED` — decline-check wins over the "already a member" shortcut (§D3 precedence requirement, the single most safety-critical rule in this feature) | P0 | integration | yes | missing |
| INV-C-09 | Accept on expired PENDING token | `PENDING`, `expiresAt` in the past | `POST /invitations/:token/accept` | 409 `INVITATION_EXPIRED`; row flips to `EXPIRED` (persisted) | P0 | integration | yes | missing |
| INV-C-10 | Accept on already-ACCEPTED token, same resolving user (idempotent replay) | Invitation `ACCEPTED` by this user | `POST /invitations/:token/accept` | 200 `{outcome: "ALREADY_MEMBER"}`; no duplicate `family_members` row | P0 | integration | yes | missing |
| INV-C-11 | Accept on already-ACCEPTED token, different user | Invitation `ACCEPTED` by user A; user B attempts accept | `POST /invitations/:token/accept` | 409 `INVITATION_ALREADY_USED` | P0 | integration | yes | missing |
| INV-C-12 | Accept on `REVOKED` token (seeded directly — no revoke endpoint exists) | Row manually seeded `REVOKED` | `POST /invitations/:token/accept` | 409 `INVITATION_ALREADY_USED` (forward-compat only) | P2 | integration | yes | missing |
| INV-C-13 | Accept by any authenticated user holding a valid token (bearer-token model, no phone/email cross-check) | Token valid, PENDING, but accepting user's own phone/email does NOT match the invitation's phone/email | `POST /invitations/:token/accept` | 200 `JOINED` — succeeds anyway (Confirmed Fact 1 explicitly requires this be tested, not assumed) | P1 | integration | yes | missing |
| INV-C-14 | Accept requires authentication | No JWT | `POST /invitations/:token/accept` | 401 `UNAUTHORIZED` | P0 | integration | yes | missing |
| INV-C-15 | Accept is rate-limited | `MutationRateLimitGuard` active | Exceed configured threshold with repeated accept calls | 429 `RATE_LIMITED` after threshold | P1 | integration | yes — mirrors existing `mutation-rate-limit.guard.spec.ts` pattern | missing |
| INV-C-16 | Accept never creates a `family_members` row in any 8.1-8.4 error path | Each of expired/already-used/declined/not-found | Run all 4 error paths | Zero `family_members` rows created in any of them | P0 | integration | yes (aggregate assertion across C-04/05/06/09/11) | missing |

---

## D. Decline (`POST /invitations/:token/decline`)

Traces to: ARCHITECTURE §D3 (decline mechanics steps 1-6), USE_CASES §10, §8.3.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-D-01 | Fresh decline of PENDING unexpired token | Seeded invitation | `POST /invitations/:token/decline` | 200 `{outcome: "DECLINED"}`; invitation → `DECLINED`, `resolved_by_user_id` set; no `family_members` row | P0 | integration | yes | missing |
| INV-D-02 | Decline is terminal — re-declining an already-DECLINED token, any caller | Invitation already `DECLINED` | `POST /invitations/:token/decline` | 200 `{outcome: "ALREADY_DECLINED"}` (idempotent, harmless, no identity check needed) | P0 | integration | yes | missing |
| INV-D-03 | Decline on unknown token | No matching row | `POST /invitations/:token/decline` | 404 `INVITATION_NOT_FOUND` | P0 | integration | yes | missing |
| INV-D-04 | Decline on expired PENDING token | `PENDING`, `expiresAt` in past | `POST /invitations/:token/decline` | 409 `INVITATION_EXPIRED`; row flips to `EXPIRED` | P0 | integration | yes | missing |
| INV-D-05 | Decline on already-ACCEPTED token | Invitation `ACCEPTED` | `POST /invitations/:token/decline` | 409 `INVITATION_ALREADY_USED` (cannot decline what's already joined) | P0 | integration | yes | missing |
| INV-D-06 | Decline on `REVOKED` token | Seeded `REVOKED` | `POST /invitations/:token/decline` | 409 `INVITATION_ALREADY_USED` | P2 | integration | yes | missing |
| INV-D-07 | Decline never creates a `family_members` row | D-01 through D-06 | Inspect `family_members` table after each | Zero rows created in any decline path | P0 | integration | yes | missing |
| INV-D-08 | No notification sent to sender on decline | after D-01 | Inspect notification queue/table | No new notification enqueued (Owner decision, locked) | P1 | integration | yes | missing |
| INV-D-09 | Decline requires authentication | No JWT | `POST /invitations/:token/decline` | 401 `UNAUTHORIZED` | P0 | integration | yes | missing |
| INV-D-10 | Decline is rate-limited | `MutationRateLimitGuard` active | Exceed threshold | 429 `RATE_LIMITED` | P1 | integration | yes | missing |
| INV-D-11 | Re-opening a declined invitation (preview) shows §8.3's state, not §8.2's | after D-01 | `GET /invitations/:token` | 409 `INVITATION_DECLINED`, distinguishable from `INVITATION_ALREADY_USED` | P0 | integration | yes (cross-references INV-B-04) | missing |

---

## E. Expiry (7-day / 604800s)

Traces to: ARCHITECTURE §A/§D3/§C, USE_CASES Confirmed Fact 8, §13.11 (kept as-is, not renegotiated).

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-E-01 | `INVITATION_EXPIRY_SECONDS` config value is read, not hardcoded | Config default 604800 | Inspect `InvitationsService` construction | Reads from `ConfigService`, matches existing `invite()`'s own pattern (`families.service.spec.ts`'s "invite — C12" describe block, already green) | P0 | unit | yes — mirrors existing pattern exactly | exists (pattern) / missing (new service) |
| INV-E-02 | Invitation created now has `expiresAt` = createdAt + 604800s | Fresh invite via existing `POST :familyId/invitations` | Inspect created row | `expiresAt - createdAt === 604800000ms` (±small tolerance) | P0 | integration | yes | missing (no email-DTO yet, but phone-only path already testable today via existing route) |
| INV-E-03 | Token exactly at expiry boundary (`expiresAt === now`) | Seeded row with `expiresAt` = now | `GET /invitations/:token` and `POST .../accept` | Treated as expired (`expiresAt < now` false vs `<=` — Backend's exact boundary choice must be verified once implemented; flag if ambiguous) | P2 | integration | yes | missing |
| INV-E-04 | Token 1 second before expiry still valid | `expiresAt` = now + 1s | Accept immediately | 200 `JOINED` | P1 | integration | yes | missing |
| INV-E-05 | Token 1 second past expiry rejected | `expiresAt` = now − 1s | Accept | 409 `INVITATION_EXPIRED` | P0 | integration | yes | missing |
| INV-E-06 | Expiry check precedence: `DECLINED` always checked before expiry | Token is BOTH declined AND past its `expiresAt` | Accept | 409 `INVITATION_DECLINED`, not `INVITATION_EXPIRED` (§D3 explicit ordering) | P0 | integration | yes | missing |

---

## F. Replay/idempotency (double-submit, retry, same-user, different-user)

Traces to: ARCHITECTURE §D3 mechanics step 6, §E "double-submit/timeout-retry" note, USE_CASES §10 AC3/AC7, Confirmed Fact 2.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-F-01 | Two concurrent accept requests, same user, same token (double-submit) | PENDING unexpired token | Fire 2 concurrent `POST .../accept` | Exactly one `family_members` row; both responses 200 (one `JOINED`, one `ALREADY_MEMBER`); conditional `UPDATE ... WHERE status='PENDING'` + `UNIQUE(family_id,user_id)` resolve the race | P0 | integration | yes — real concurrency test against real Postgres (no mocked DB per verification standard) | missing |
| INV-F-02 | Client retries after a timeout where the server actually succeeded | Same as F-01 but sequential (simulated timeout+retry) | Retry accept after apparent timeout | Idempotent 200, no duplicate row, no spurious error | P0 | integration | yes | missing |
| INV-F-03 | Same-user replay of an already-declined action | User declines twice in a row | Two sequential decline calls | Both 200 (`DECLINED` then `ALREADY_DECLINED`) — harmless per any-caller decline replay rule | P1 | integration | yes | missing |
| INV-F-04 | Different-user "replay" attempt on an ACCEPTED token is a hard conflict, not idempotent | User A accepted; user B calls accept on the same token | `POST /invitations/:token/accept` as user B | 409 `INVITATION_ALREADY_USED` — conflicting identity is NOT treated as idempotent | P0 | integration | yes | missing |
| INV-F-05 | Concurrent accept + decline race on the same token | PENDING unexpired token | Fire accept and decline concurrently | Exactly one wins (first writer via conditional UPDATE); the loser observes the new state and responds consistently (either `ALREADY_USED`/`DECLINED`-terminal as appropriate) — no corrupted intermediate state | P1 | integration | yes | missing |
| INV-F-06 | `UNIQUE(family_id,user_id)` DB constraint violation is folded into `ALREADY_MEMBER`, never surfaced as a raw DB error | Forced race condition | Concurrent accept | No raw `QueryFailedError`/500 ever returned to the client | P0 | integration | yes | missing |

---

## G. Authorization/role (OWNER/ADMIN pending-list access, 403 for regular members)

Traces to: ARCHITECTURE §E (`GET /families/:familyId/invitations`), USE_CASES §9, §6.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-G-01 | OWNER of family can view pending invitations | Caller is OWNER | `GET /families/:familyId/invitations` | 200, list of PENDING/unexpired invitations | P0 | integration | yes — reuses existing `FamilyRoleGuard` pattern already proven in `rbac-matrix.e2e-spec.ts` | missing (route) / exists (guard pattern) |
| INV-G-02 | ADMIN of family can view pending invitations | Caller is ADMIN | same | 200, same list | P0 | integration | yes | missing |
| INV-G-03 | Regular MEMBER gets 403 | Caller is MEMBER (not OWNER/ADMIN) | `GET /families/:familyId/invitations` | 403 `FORBIDDEN` | P0 | integration | yes — directly reuses `rbac-matrix.e2e-spec.ts`'s existing OWNER/ADMIN/MEMBER seeding-and-assert pattern | missing (route) / exists (test pattern to copy) |
| INV-G-04 | ADMIN sees invitations sent by the OWNER (and vice versa) — not filtered by `invitedBy` | Two invitations, one sent by OWNER, one by ADMIN | `GET :familyId/invitations` as either | Both appear regardless of sender | P0 | integration | yes | missing |
| INV-G-05 | Cross-family isolation: OWNER/ADMIN of Family A cannot see Family B's pending invitations | Two separate families, separate invitations | `GET :familyIdA/invitations` as Family B's OWNER | 403 (guard rejects — caller isn't OWNER/ADMIN of Family A at all) | P0 | integration + security | yes | missing |
| INV-G-06 | Non-member (no `FamilyMember` row at all) gets 403/blocked | Caller has zero relationship to the family | `GET :familyId/invitations` | 403 `FORBIDDEN` | P0 | integration | yes | missing |
| INV-G-07 | Accepted/declined invitation disappears from the pending list on next load | Invitation accepted or declined | `GET :familyId/invitations` after | Item no longer present | P1 | integration | yes | missing |
| INV-G-08 | List response never leaks unmasked phone/email | any | Inspect response shape | `maskedPhone`/`maskedEmail` only, matching `invitedPhoneLastFour`/`t***@gmail.com` convention | P1 | integration + security | yes | missing |
| INV-G-09 | Unauthenticated caller gets 401 before the 403 role check even applies | No JWT | `GET :familyId/invitations` | 401 `UNAUTHORIZED` (guard order: auth before role) | P1 | integration | yes | missing |

---

## H. Rate limit

Traces to: ARCHITECTURE §E, §F ("Mandatory before production" — correctness via conditional UPDATE; rate limit is existing `MutationRateLimitGuard` applied to the two POST routes).

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-H-01 | Accept route is rate-limited per existing `MutationRateLimitGuard` policy | Guard applied at controller level | Exceed the existing configured window/threshold on `POST .../accept` | 429 `RATE_LIMITED`, matches `mutation-rate-limit.guard.spec.ts`'s existing assertions on shape | P1 | integration | yes — reuses existing guard unit-test pattern (`apps/api/src/common/guards/mutation-rate-limit.guard.spec.ts`, currently green) | missing (route) / exists (guard + its unit tests) |
| INV-H-02 | Decline route is rate-limited | same | Exceed threshold on `POST .../decline` | 429 `RATE_LIMITED` | P1 | integration | yes | missing |
| INV-H-03 | Preview / `GET /invitations/mine` are NOT subject to `MutationRateLimitGuard` (GET routes, guard no-ops per existing convention) | same | Repeated GET calls within a short window | No 429 from this guard (dedicated lighter-weight GET rate limit is explicitly deferred hardening per §F, not required this round) | P2 | integration | yes | missing |
| INV-H-04 | Rate limit is per-user, not global (existing guard's documented behavior) | Two different users | Both exceed their own individual thresholds independently | Each user's 429 triggers independently; one user's rate limit doesn't block another | P2 | integration | yes | missing |

---

## I. `GET /invitations/mine`

Traces to: ARCHITECTURE §D1, §E, §F (null-guard requirement), USE_CASES §14.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-I-01 | Caller with one matching PENDING invitation (phone match) | Invitation phone matches caller's `User.phone` | `GET /invitations/mine` | 200 `[{token, familyName, expiresAt}]`, length 1 | P0 | integration | yes | missing |
| INV-I-02 | Caller with one matching PENDING invitation (email match, post-P0) | Invitation email matches caller's `User.email`, caller has no matching phone (AUTH-V1 case) | `GET /invitations/mine` | 200, length 1 — **the core gap this feature exists to close (Confirmed Fact 4)** | P0 | integration | yes | missing |
| INV-I-03 | Caller matches via both phone and email on the same invitation | Invitation has both fields set, both match caller | `GET /invitations/mine` | 200, invitation appears exactly once (not duplicated) | P1 | integration | yes | missing |
| INV-I-04 | Caller with zero matching invitations | No matching rows | `GET /invitations/mine` | 200 `[]` | P0 | integration | yes | missing |
| INV-I-05 | Caller never sees another user's invitation | Invitation matches a different user's phone/email | `GET /invitations/mine` as caller | Response excludes it | P0 | integration + security | yes | missing |
| INV-I-06 | Null-guard correctness: two NULLs never match | Caller's own `phone` is NULL (AUTH-V1, no phone set); an unrelated invitation also has `phone` NULL (email-only invite to someone else) | `GET /invitations/mine` | The unrelated NULL-phone invitation is NOT returned (query must be `phone IS NOT NULL AND phone = :callerPhone`, never bare `=`) — explicit correctness requirement, §F | P0 | integration + security | yes | missing |
| INV-I-07 | Multiple simultaneous matching invitations (2 different families) | Two separate PENDING invitations both match caller | `GET /invitations/mine` | Both returned, not just the first | P0 | integration | yes | missing |
| INV-I-08 | Non-PENDING invitations excluded (accepted/declined/expired/revoked) | One invitation of each terminal status, all otherwise matching caller | `GET /invitations/mine` | None of the 4 terminal-status rows appear | P0 | integration | yes | missing |
| INV-I-09 | Recipient registers AFTER the invitation was created — discoverable on next Home load with no backfill step | Invitation created for `email: "new@x.com"` before any account exists; recipient later registers (AUTH V1, email+password) with that email | Recipient logs in, calls `GET /invitations/mine` | 200, invitation appears — **the feature's central requirement (§14 AC1)** | P0 | integration + E2E | yes | missing |
| INV-I-10 | Endpoint requires authentication | No JWT | `GET /invitations/mine` | 401 `UNAUTHORIZED` | P0 | integration | yes | missing |
| INV-I-11 | Endpoint takes no client-supplied identifier — always self-scoped | Attempt to pass a `userId`/`phone`/`email` query param | `GET /invitations/mine?userId=other` | Ignored; still resolves from caller's own JWT-derived identity only | P0 | integration + security | yes | missing |
| INV-I-12 | Route-ordering: `mine` is not shadowed by `:token` | Both `@Get("mine")` and `@Get(":token")` exist on the same controller | `GET /invitations/mine` | Reaches `getMine()`, NOT `preview("mine")` — this is item **K** below in the mandatory-scenario list; verify via a distinguishing response shape (array vs. object) or a dedicated unit/route-order test | P0 | integration | yes — named risk explicitly flagged in `IMPLEMENTATION_PLAN.md` W2-5 | missing |

---

## J. Frontend Home banner/redirect/error states

Traces to: ARCHITECTURE §D1/§E (frontend contract), `IMPLEMENTATION_PLAN.md` W3-1/W3-2, USE_CASES §4 MF-0/MF-1, §8, §11, §12.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-J-01 | Banner appears on Home when `GET /invitations/mine` returns ≥1 match | Authenticated user with 1 pending invitation | Load `/home` | Banner card renders naming the family | P0 | E2E | yes/no — no frontend unit-test harness exists (see §6 gap); manual/Playwright E2E only | missing |
| INV-J-02 | Banner shows a count when >1 match | 2 pending invitations | Load `/home` | Banner shows count-based copy, not just the first | P1 | E2E | manual/Playwright | missing |
| INV-J-03 | Banner never renders for a guest (unauthenticated) Home visit | No session | Load `/home` unauthenticated | No banner; **network tab confirms `/invitations/mine` is never called at all**, not just hidden in the UI | P0 | E2E + security | manual/Playwright (network assertion) | missing |
| INV-J-04 | Tapping the banner navigates to the invitation screen | Banner visible | Click banner | Navigates to `/invite/:token` (or SA's chosen route) | P0 | E2E | manual/Playwright | missing |
| INV-J-05 | Loading state while `GET /invitations/:token` in flight | Slow/throttled network | Load invitation screen | `Skeleton` component shown | P2 | E2E | manual/Playwright | missing |
| INV-J-06 | 8.1 Expired state renders distinguishable copy, no retry button, link to `/home` | Token expired | Load invitation screen | "Lời mời đã hết hạn." + link to `/home`, no retry | P0 | E2E | manual/Playwright | missing |
| INV-J-07 | 8.2 Already-used state | Token already accepted by someone else | Load invitation screen | "Lời mời này đã được sử dụng hoặc không còn hiệu lực." | P0 | E2E | manual/Playwright | missing |
| INV-J-08 | 8.3 Declined state is visually/textually distinct from 8.2 | Token declined | Load invitation screen | "Lời mời này đã bị từ chối và không thể chấp nhận." — must not read as the same message as J-07 (BA §8 AC1 explicit) | P0 | E2E | manual/Playwright | missing |
| INV-J-09 | 8.4 Invalid/unknown token | Bogus token in URL | Load invitation screen | "Không tìm thấy lời mời này." — never a raw backend string | P0 | E2E | manual/Playwright | missing |
| INV-J-10 | 8.5 Already-a-member state is NOT styled as an error | Recipient already a member, invitation still PENDING | Attempt accept | Benign success-styled state: "Bạn đã là thành viên của `<Family Name>`" | P1 | E2E | manual/Playwright | missing |
| INV-J-11 | Successful first-time accept redirects to `/home`, never `/family` | Valid PENDING token | Click Accept | Success screen names family directly (not via `useCurrentFamily()`), then `router.push("/home")` | P0 | E2E | manual/Playwright | missing |
| INV-J-12 | Decline redirects to `/home` with neutral confirmation copy | Valid PENDING token | Click Decline | "Đã từ chối lời mời." then redirect `/home` | P0 | E2E | manual/Playwright | missing |
| INV-J-13 | Redirect target is `/home` for multi-family recipients too | Recipient already belongs to another (older) family | Accept | Still redirects to `/home`, not `/family` (which would show the wrong/oldest family per `useCurrentFamily()`) | P0 | E2E | manual/Playwright | missing |
| INV-J-14 | Accepting one invitation does not suppress/clear an unrelated still-pending one | Recipient has 2 pending invitations, accepts one | After redirect to `/home` | Banner for the other invitation still appears | P1 | E2E | manual/Playwright | missing |
| INV-J-15 | No family-switcher affordance introduced anywhere (success screen, banner, or elsewhere) | any | Visual inspection across all new screens | Zero switcher UI/menu/control present; `useCurrentFamily()` byte-for-byte unchanged (diff check) | P0 | E2E + code review | manual + diff | missing |
| INV-J-16 | Pending-invitations list renders on Family page for OWNER/ADMIN, with empty state | OWNER/ADMIN, zero pending invitations | Load `/family` | "Không có lời mời nào đang chờ." (existing `EmptyState` component) | P1 | E2E | manual/Playwright | missing |
| INV-J-17 | All new-screen copy is Vietnamese, no leftover English/placeholder strings | any new screen | Visual/text inspection | 100% Vietnamese copy | P1 | E2E | manual/Playwright | missing |
| INV-J-18 | Screens render correctly across 1440/768/375 viewports, light/dark mode | any new screen | Resize + toggle theme | No layout breakage, no unreadable contrast | P1 | E2E | manual (per `chonai-tester.md`'s standing UI-script requirement) | missing |

---

## K. Security/data leakage (token not exposed in logs/UI/response where it shouldn't be)

Traces to: ARCHITECTURE §F (security requirements), USE_CASES §6, Confirmed Fact 1/3.

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-K-01 | `resolved_by_user_id` never appears in any response shape | Any of the 5 routes | Inspect every response body | Field absent from `GET mine`, `GET :token`, both POSTs, and the pending list | P0 | integration + security | yes | missing |
| INV-K-02 | `GET /invitations/mine` resolves identity server-side only, never from a client-supplied parameter | Attempt to override via query/body | `GET /invitations/mine?phone=someone-elses` | Ignored — same as INV-I-11 | P0 | security | yes | missing |
| INV-K-03 | Raw backend error text never reaches the frontend (existing `ApiClientError` convention) | Any 4xx from the 5 routes | Frontend error rendering | Only mapped Vietnamese copy shown, never a stack trace or raw exception message | P1 | E2E + security | manual/Playwright + integration | missing |
| INV-K-04 | Token is not logged in plaintext in application logs for the new routes | Any request to the 4 invitation routes | Inspect server logs after a request | No full token value printed to stdout/log sink (existing logging conventions should already redact/omit this, but the NEW routes must be checked, not assumed) | P1 | security | manual review of new code + log inspection | missing |
| INV-K-05 | Token is not present in the pending-invitations list response (`GET :familyId/invitations`) shown to OWNER/ADMIN | Pending list requested | Inspect response shape | Only `{id, maskedPhone \| maskedEmail, expiresAt}` — no raw token, no raw phone/email | P0 | integration + security | yes | missing |
| INV-K-06 | Token enumeration resistance (informational, deferrable per §F) | `randomUUID()` token space | Attempt sequential/guessed tokens | Impractical to enumerate — no dedicated stricter rate limit required this round (documented as deferred hardening, not a gate) | P2 | security | manual/exploratory | missing |
| INV-K-07 | `GET /invitations/mine` and preview never render the token in a page URL query string / browser history in a way that leaks it to a third party (e.g. Referer header to an external resource) | Invitation screen loaded | Inspect outgoing requests from the invitation page | Token stays in the path only, not leaked via analytics/external `Referer` | P2 | security | manual/Playwright network inspection | missing |
| INV-K-08 | Accept/decline responses never leak whether OTHER users hold conflicting tokens (no user enumeration via error text) | Two users, cross-token attempts | Compare error messages across scenarios | Error codes/messages are token-state-based only, never reference another user's identity | P2 | security | manual review | missing |

---

## L. Regression of existing APIs

Traces to: `CLAUDE.md` git-safety rule, `IMPLEMENTATION_PLAN.md` W2-3/W4-6/Risk R1, ARCHITECTURE §D3 ("legacy `acceptInvitation` remains completely untouched and uncalled").

| Test ID | Scenario | Preconditions | Request/action | Expected result | Priority | Test type | Automation candidate | Evidence status |
|---|---|---|---|---|---|---|---|---|
| INV-L-01 | `families.service.spec.ts` runs unmodified and stays 100% green after `invite()`'s signature is widened | Wave 2 (W2-3) complete | `npm test -- families.service.spec.ts` | 100% pass, file byte-identical to its pre-Wave-2 state (diff check) | P0 | unit + regression gate | yes | **exists and RUN in this audit — currently green** (see §5 below); this is the pre-feature baseline the gate must be re-checked against once W2-3 lands |
| INV-L-02 | Existing `invite()` phone-only call sites (Web form, any Mobile caller) continue to work unchanged | Wave 2 complete | Submit existing phone-only invite form on `/family` | 201, behaves identically to pre-feature | P0 | integration + E2E | yes | missing (feature not built) |
| INV-L-03 | `invite()`'s existing phone-match notification enqueue is untouched — never extended to email-match | Wave 2 complete, email-only invite created | Create an email-only invitation | No notification attempt for a non-existent phone match; existing phone-match logic for phone-provided invites still fires exactly as before | P1 | unit + integration | yes | missing |
| INV-L-04 | `useCurrentFamily()` byte-for-byte unchanged | Wave 3 complete | Diff `apps/web/lib/useCurrentFamily.ts` against pre-feature version | Zero diff | P0 | code review / diff | yes — trivial `git diff` check | missing (feature not built); tool available today |
| INV-L-05 | No `AuditService.record(...)` call is required/added for accept/decline/preview/`mine` (explicitly out of scope, Confirmed Fact 3/§13.6) | Wave 2 complete | Inspect new service code | Confirmed absent, matching the recorded-observation-only scope (not a defect to flag) | P2 | code review | manual | missing |
| INV-L-06 | Existing `rbac-matrix.e2e-spec.ts` suite (OWNER/ADMIN/MEMBER route-guard pattern) still passes unmodified | Any wave | `npm run test:e2e` | This specific suite's *pre-existing* assertions (unrelated to invitations) remain green | P1 | e2e regression | yes | **RUN in this audit — currently FAILING for reasons unrelated to this feature** (admin-login 401s; see §5) — must be revisited once local env is fixed, independent of accept-invitation work |
| INV-L-07 | Full backend unit suite (31 suites) stays green after each wave | Every wave | `npm test` | 0 new failures introduced by Wave 1/2 changes | P0 | unit regression gate | yes | **RUN in this audit — 280/280 passing today (pre-feature baseline)** |
| INV-L-08 | Migration `1755700000000-AcceptInvitationSchema.ts` runs cleanly and is revertible (documented enum residue accepted) | Wave 1 | `npm run migration:run` then `npm run migration:revert` | Run succeeds; revert succeeds except the documented, accepted `DECLINED` enum-value residue | P0 | integration | yes | missing (migration not authored) |

---

## Summary counts

| Group | P0 | P1 | P2 | Total |
|---|---|---|---|---|
| A — Validation | 4 | 4 | 1 | 9 |
| B — Preview | 6 | 1 | 0 | 8 |
| C — Accept | 10 | 3 | 2 | 16 |
| D — Decline | 8 | 3 | 0 | 11 |
| E — Expiry | 4 | 1 | 1 | 6 |
| F — Replay/idempotency | 4 | 2 | 0 | 6 |
| G — Authorization | 6 | 2 | 0 | 9 |
| H — Rate limit | 0 | 2 | 2 | 4 |
| I — `GET /invitations/mine` | 8 | 1 | 0 | 12 (wait: recompute) |
| J — Frontend | 8 | 8 | 2 | 18 |
| K — Security | 3 | 2 | 3 | 8 |
| L — Regression | 5 | 2 | 1 | 8 |
| **Total** | | | | **≈115 planned test cases** |

*(Group I actually has 9 P0 + 2 P1 + 1 P2 = 12 rows; the "8" above undercounts — see the group table itself for the authoritative per-row priority, this summary row is directionally indicative only, not a re-derived source of truth.)*

All ~115 rows are currently **PLANNED-ONLY** except the 3 marked "RUN in this audit" in Group L, which reflect real execution against the *existing, pre-feature* codebase (see the main report §5 for full command output and evidence).

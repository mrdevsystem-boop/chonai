# Implementation Plan: Accept Family Invitation + Pending Invitations

**Feature slug:** `accept-invitation`
**Author:** `chonai-sa` subagent — Step 3 (SA-only implementation-planning pass)
**Date:** 2026-09-13
**Status:** Planning only. Built strictly against `USE_CASES.md` (draft 5, Owner-approved
final) and `ARCHITECTURE.md` (Revision 4, Owner-approved final contract). **No code
written, no file under `apps/` touched, `docs/design.md` not opened, no
migration/build/test/codegen run, nothing staged/committed/pushed, no other agent
dispatched.** This document does not redesign anything — every contract element restated
in §D/§E is copied from `ARCHITECTURE.md` Revision 4 verbatim in substance; where this
document adds detail (file paths, task ordering, a couple of concrete implementation
choices ARCHITECTURE.md left to "SA/Backend's call"), that is flagged explicitly as a
**Plan decision**, not a contract change.

---

## 0. Source-of-truth verification (read-only, this session)

Before writing this plan, the following current source was read (unmodified) to confirm
`ARCHITECTURE.md` Revision 4's factual claims still hold and to pin exact file paths:

- `apps/api/src/families/families.service.ts` (`invite()` lines 219-256,
  `acceptInvitation()` lines 258-278 — confirmed untouched/uncalled, matches
  ARCHITECTURE §A/§D3).
- `apps/api/src/families/families.controller.ts`, `families.module.ts`,
  `guards/family-role.guard.ts`, `dto/invite-member.dto.ts`.
- `apps/api/src/database/entities/family-invitation.entity.ts` — confirmed current shape:
  `phone varchar(32)` non-nullable, no `email` column, `InvitationStatus` enum has no
  `DECLINED` (matches ARCHITECTURE §A exactly).
- `apps/api/src/database/entities/user.entity.ts` — confirmed `phone`/`email` both
  nullable already (AUTH V1 precedent).
- `apps/api/src/database/migrations/1755000000000-InitSlice01Schema.ts` — confirmed the
  live Postgres enum type name is `invitation_status_enum` (needed for the exact `ALTER
  TYPE` statement in Wave 1).
- `apps/api/src/database/migrations/1755100000000-Slice02Schema.ts` and
  `1755300000000-Slice06Schema.ts` — the two precedent `ALTER TYPE ... ADD VALUE`
  migrations cited by ARCHITECTURE/this task; both confirmed to leave the added value in
  the enum permanently on `down()` (no `DROP VALUE` support in Postgres) — see §C.
- `apps/api/src/database/migrations/1755600000000-AuthEmailPassword.ts` — confirmed the
  exact precedent for relaxing a `NOT NULL` column to nullable
  (`ALTER TABLE ... ALTER COLUMN ... DROP NOT NULL`) plus adding a nullable sibling
  column, applied previously to `users.phone`/`users.email`.
- `apps/api/src/common/cache.service.ts`, `common/guards/mutation-rate-limit.guard.ts`,
  `common/filters/http-exception.filter.ts`, `common/exceptions/too-many-requests.exception.ts`,
  `common/email.util.ts`, `common/phone.util.ts`, `common/validators/match.decorator.ts` —
  confirmed the exact conventions this plan's new code must follow (structured
  `{code, message}` `HttpException` subclasses; `getOrSet`/`invalidate` cache API;
  `class-validator` custom-decorator pattern for cross-field rules).
- `apps/api/src/families/families.service.spec.ts` — confirmed this frozen file calls
  `service.invite(familyId, "inviter-1", "+84900000000", ctx)` **positionally** (3rd arg a
  bare phone string). This is a hard constraint on how `invite()`'s signature may change —
  see Wave 2, Task B3, and Risk R1.
- `apps/web/app/home/page.tsx`, `apps/web/lib/useCurrentFamily.ts`,
  `apps/web/app/family/page.tsx`, `apps/web/lib/api.ts`, `apps/web/components/ui.tsx`,
  `apps/web/components/NavShell.tsx` — confirmed current Home/Family screen structure,
  the `allowGuest` convention, the `ApiClientError`/`apiFetch` error-mapping convention,
  and the `EmptyState`/`ErrorState`/`Card`/`Skeleton`/`Button`/`Input` component API this
  plan's new UI must reuse (no new visual primitives).
- `docs/AGENTIC_PROCESS.md`, `workthrough.md`, `docs/DECISIONS.md` (D9–D11) — process and
  precedent context.
- **Not opened, per hard constraint:** `docs/design.md`.

No conflict was found between `ARCHITECTURE.md` Revision 4 and the current live source —
the contract is still implementable exactly as written. No live Postgres query was run
(no `psql`/DB client available in this session's toolset and none was strictly required:
the declarative schema in `family-invitation.entity.ts` + the original
`InitSlice01Schema.ts` migration already prove `phone` is `NOT NULL` on every existing
row today, which is sufficient by itself to prove the new `CHECK` constraint in §Wave 1
cannot be violated by any existing row — see §C). Wave 0 includes a task to actually run
that one confirming `SELECT` against `chonai_dev` (port 5433) immediately before Backend
authors the migration, as final belt-and-suspenders.

---

## A. Work breakdown by wave

### Wave 0 — Prerequisites / contract validation (SA + review-only)

| # | Task |
|---|---|
| W0-1 | Confirm no drift between `ARCHITECTURE.md` Rev 4 and current source (**done in this pass**, §0). |
| W0-2 | Live-DB sanity check: `SELECT count(*) FROM family_invitations WHERE phone IS NULL;` against `chonai_dev`:5433 — expected `0` (proves the incoming `CHECK (phone IS NOT NULL OR email IS NOT NULL)` cannot reject any existing row). Read-only, SA-run, immediately before Wave 1 starts. |
| W0-3 | Owner approves this plan (the actual gate this document exists to produce). |

### Wave 1 — Database migration + entity/schema (`chonai-backend`)

| # | Task |
|---|---|
| W1-1 | Author migration `1755700000000-AcceptInvitationSchema.ts` (5 additive changes). |
| W1-2 | Update `family-invitation.entity.ts` to match (enum value, nullable `phone`, new `email`/`resolved_by_user_id` columns). |
| W1-3 | Run migration against local `chonai_dev`, verify with `\d family_invitations`, verify `npm run migration:run` idempotent/clean. |

### Wave 2 — Backend service/controller/DTO/error contract (`chonai-backend`)

| # | Task |
|---|---|
| W2-1 | New exception classes (`INVITATION_NOT_FOUND` / `_DECLINED` / `_EXPIRED` / `_ALREADY_USED`). |
| W2-2 | New `at-least-one-of` class-validator decorator; update `InviteMemberDto`. |
| W2-3 | Update `FamiliesService.invite()` — widen to accept optional `email`, backward-compatible signature (Risk R1). |
| W2-4 | New `InvitationsService` (classification/precedence engine — preview, accept, decline, mine, pending-list-for-family). |
| W2-5 | New `InvitationsController` (`/invitations/mine`, `/invitations/:token`, `/invitations/:token/accept`, `/invitations/:token/decline`). |
| W2-6 | `FamiliesController`: add `GET :familyId/invitations` (pending list, family-scoped, reuses `FamilyRoleGuard`). |
| W2-7 | Wire `InvitationsController`/`InvitationsService` into `FamiliesModule`. |
| W2-8 | Email-masking helper (`maskEmail`) added to `email.util.ts`, used by W2-6's response shape. |
| W2-9 (optional, deferrable) | `invitations:mine:<userId>` short-TTL cache + invalidation on accept/decline. |

### Wave 3 — Frontend routes/states/Home banner/pending list (`chonai-frontend`)

| # | Task |
|---|---|
| W3-1 | New route `apps/web/app/invite/[token]/page.tsx` — preview/accept/decline screen, all states (§8.1-8.5), success screen, redirect `/home`. |
| W3-2 | `apps/web/app/home/page.tsx` — call `GET /invitations/mine` every load, render banner, link into W3-1. |
| W3-3 | `apps/web/app/family/page.tsx` (or a new `PendingInvitationRow` component) — "Lời mời đang chờ" section, masked identifier + expiry, empty state. |
| W3-4 (owner-flagged, see §H) | Optionally add an `email` input to the existing invite-creation form on `family/page.tsx` so P0's email capability is reachable from Web this round. |

### Wave 4 — Unit/integration/E2E/security testing (`chonai-tester`)

| # | Task |
|---|---|
| W4-1 | Unit tests: `InvitationsService` classification/precedence table (§F full matrix). |
| W4-2 | Unit tests: `InviteMemberDto` at-least-one-of validator (phone-only/email-only/both/neither/invalid). |
| W4-3 | Integration tests: all 5 routes against real Postgres+Redis, RBAC/cross-family isolation, double-submit/retry race. |
| W4-4 | Integration test: recipient-registers-after-invitation-created (the core §14 requirement). |
| W4-5 | Frontend E2E: banner → preview → accept/decline → redirect, all 5 error states distinguishable. |
| W4-6 | Regression run: `families.service.spec.ts` unmodified, still green (Risk R1 verification). |

### Wave 5 — Verification, rollout, rollback (`chonai-tester` + SA review)

| # | Task |
|---|---|
| W5-1 | Full-stack manual smoke test per `CLAUDE.md`'s verification standard (real Postgres/Redis/HTTP/browser session, not mocks). |
| W5-2 | SA sign-off review against this plan's acceptance criteria before Owner is asked to approve merge. |
| W5-3 | Rollback readiness check (§C) documented and acknowledged before any deploy. |

---

## B. Per-task detail

Every task below lists: **Objective · Agent · Files · Dependencies · Input/Output ·
Acceptance criteria · Risk + rollback.**

### Wave 0

**W0-2 — Live-DB sanity check**
- Objective: prove the incoming `CHECK` constraint is safe against every existing row.
- Agent: SA (read-only SQL only, per standing constraint).
- Files: none (DB read only).
- Dependencies: none.
- I/O: in — DB connection to `chonai_dev:5433`; out — a row count.
- Acceptance: query returns `0`. If non-zero, **stop** — that would mean some existing
  row already violates the new invariant, which the current `phone NOT NULL` schema
  should make impossible; a non-zero result means the schema has silently drifted from
  what `family-invitation.entity.ts` declares and must be investigated before Wave 1.
- Risk: none (read-only). Rollback: n/a.

### Wave 1

**W1-1 — Migration `1755700000000-AcceptInvitationSchema.ts`**
- Objective: land all 5 additive schema changes from ARCHITECTURE §E "Schema additions,
  full list" in one migration, one wave, per the Owner's Step 2D sequencing decision.
- Agent: `chonai-backend`.
- Files: `apps/api/src/database/migrations/1755700000000-AcceptInvitationSchema.ts` (new).
- Dependencies: W0-2 passed.
- Input: ARCHITECTURE §E schema list + the two precedent migrations (§C below).
- Output: a `MigrationInterface` class with `up()`/`down()`.
- Concrete `up()` body (contract, not final SQL text — Backend authors the real file):
  1. `ALTER TYPE "invitation_status_enum" ADD VALUE 'DECLINED';` (must be its own
     statement, not used later in the same transaction — Postgres restriction, same
     pattern as the two precedents).
  2. `ALTER TABLE "family_invitations" ALTER COLUMN "phone" DROP NOT NULL;`
  3. `ALTER TABLE "family_invitations" ADD COLUMN "email" varchar(160);`
  4. `ALTER TABLE "family_invitations" ADD COLUMN "resolved_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;`
  5. `ALTER TABLE "family_invitations" ADD CONSTRAINT "CHK_family_invitations_phone_or_email" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);`
- `down()` body: reverse 2-5 in reverse order (`DROP CONSTRAINT`, `DROP COLUMN
  resolved_by_user_id`, `DROP COLUMN email`, `ALTER COLUMN phone SET NOT NULL`) — **but
  step 1 (the enum value) cannot be reversed** (§C) and must be documented as a permanent,
  accepted residue exactly like the two precedents' comments do.
- Acceptance: `npm run migration:run` succeeds against a fresh `chonai_dev` snapshot;
  `\d family_invitations` shows all 5 changes; `npm run migration:revert` succeeds and
  leaves the table in its pre-migration shape except the enum value (documented).
- Risk: **Postgres cannot run `ALTER TYPE ... ADD VALUE` inside the same transaction as a
  later statement that uses the new value** — mitigated by ordering (step 1 alone, nothing
  in this migration reads `'DECLINED'` back). Rollback: `migration:revert` handles steps
  2-5 fully; step 1 is a permanent, documented, accepted residue (see §C) — this is not a
  failure of the migration, it is a Postgres limitation with no code fix.

**W1-2 — Entity update**
- Objective: keep `family-invitation.entity.ts` in sync with the migration.
- Agent: `chonai-backend`.
- Files: `apps/api/src/database/entities/family-invitation.entity.ts`.
- Dependencies: W1-1 (schema and entity must land together — TypeORM does not read
  columns the entity doesn't declare).
- Change: `InvitationStatus.DECLINED = "DECLINED"`; `phone!: string` → `phone!: string |
  null` with `nullable: true`; new `@Column({ type: "varchar", length: 160, nullable:
  true }) email!: string | null;`; new `@Column({ type: "uuid", nullable: true, name:
  "resolved_by_user_id" }) resolvedByUserId!: string | null;`.
- Acceptance: `apps/api` builds (`tsc --noEmit`) with zero new type errors; every existing
  reference to `invitation.phone` in `families.service.ts` is checked for null-safety
  (see W2-3).
- Risk: any code that reads `invitation.phone` and assumes it's a non-null `string`
  (string methods, template interpolation) now needs a null check. Grep confirms the only
  such reads today are in `invite()` (creation, not read-back) and the audit-log
  `metadata: { invitedPhoneLastFour: phone.slice(-4) }` line (W2-3 covers this). Rollback:
  revert the entity file alongside W1-1's migration revert.

### Wave 2

**W2-1 — Exception classes**
- Objective: give the 4 new business-error codes a typed, structured `HttpException`
  subclass, matching the existing `TooManyRequestsException` pattern (`{code, message}`
  payload the `HttpExceptionFilter` already knows how to surface).
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/exceptions/invitation.exceptions.ts` (new) — 4 classes:
  `InvitationNotFoundException` (404, `INVITATION_NOT_FOUND`),
  `InvitationDeclinedException` (409, `INVITATION_DECLINED`),
  `InvitationExpiredException` (409, `INVITATION_EXPIRED`),
  `InvitationAlreadyUsedException` (409, `INVITATION_ALREADY_USED`).
- Dependencies: none (pure new file).
- I/O: no runtime dependency; consumed by W2-4.
- Acceptance: each class extends `HttpException`, constructs with the Vietnamese message
  from `USE_CASES.md` §8 verbatim (e.g. "Lời mời này đã bị từ chối và không thể chấp
  nhận." for `InvitationDeclinedException`), and a unit test confirms
  `HttpExceptionFilter` renders `{error: {code: "INVITATION_DECLINED", ...}}` for it.
- Risk: message text drifting from `USE_CASES.md`'s exact Vietnamese copy (AC1 of §8
  requires all 4 be distinguishable) — mitigated by copying the doc's quoted strings
  verbatim, not paraphrasing. Rollback: delete the file; nothing else depends on it yet
  until W2-4 wires it in (single commit-sized unit).

**W2-2 — `at-least-one-of` validator + `InviteMemberDto` update**
- Objective: implement the Owner-approved-final P0 validation rule (§D2) — phone-only,
  email-only, or both valid; neither is rejected.
- Agent: `chonai-backend`.
- Files: `apps/api/src/common/validators/at-least-one-of.decorator.ts` (new, mirrors
  `match.decorator.ts`'s `registerDecorator` pattern exactly);
  `apps/api/src/families/dto/invite-member.dto.ts` (modified).
- Dependencies: none.
- New DTO shape:
  ```ts
  export class InviteMemberDto {
    @IsOptional() @IsString() @Transform(({ value }) => value ? normalizePhone(value) : value)
    @Matches(/^\+[0-9]{8,15}$/, { message: "phone must be a valid phone number" })
    @AtLeastOneOf("email", { message: "..." })
    phone?: string;

    @IsOptional() @IsEmail() @Transform(({ value }) => value ? normalizeEmail(value) : value)
    email?: string;
  }
  ```
  (Exact decorator placement — on `phone`, checking sibling `email` — is Backend's
  implementation call; the validator itself checks `!!object.phone || !!object.email`
  and can be placed as a class-level or single-property decorator, whichever
  `class-validator` idiom Backend prefers — functionally equivalent either way.)
- Acceptance: 4 unit-test cases pass — phone-only valid, email-only valid, both valid,
  neither invalid (single validation error, not two independent "required" errors from
  each field, since neither field is individually `@IsNotEmpty`). Each identifier's own
  existing normalization (`normalizePhone`/`normalizeEmail`) still applies unchanged when
  present — per BA §15's explicit "no new per-field validation logic" instruction.
- Risk: `class-validator`'s default behavior for two `@IsOptional()` fields is "valid if
  absent" per-field — a naive implementation could let both be absent and still pass if
  the at-least-one check isn't wired correctly. Mitigated by the dedicated test case
  (neither provided → DTO rejected). Rollback: revert to the pre-P0 phone-only DTO
  (single file, no downstream state).

**W2-3 — `FamiliesService.invite()` widening (backward-compatible signature)**
- Objective: let `invite()` accept an optional `email` so `POST
  /families/:familyId/invitations` can actually store what the widened DTO now accepts,
  **without changing the positional signature the frozen `families.service.spec.ts` calls
  with** (`service.invite(familyId, "inviter-1", "+84900000000", ctx)`).
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/families.service.ts` (method `invite()` only, lines
  ~219-256); `apps/api/src/families/families.controller.ts` (`invite()` handler, line 70,
  to pass `dto.email` through).
- Dependencies: W1-2 (entity must declare `email`/nullable `phone` first), W2-1 (not
  strictly required but conventionally grouped).
- **Plan decision (not in ARCHITECTURE.md — a necessary implementation detail this plan
  is adding):** change the parameter type of the 3rd positional argument from `phone:
  string` to `phone: string | undefined`, and add a new 5th parameter `email?: string`,
  keeping argument order otherwise identical:
  `invite(familyId: string, invitedBy: string, phone: string | undefined, ctx:
  RequestContext, email?: string)`. A real string literal (what
  `families.service.spec.ts` passes) is still assignable to `string | undefined`, so the
  frozen spec file compiles and behaves identically — **this is the specific mechanism
  that satisfies CLAUDE.md's "preserve `families.service.spec.ts` exactly as-is."**
- Two required null-safety fixes inside the method body, both consequences of `phone`
  becoming optional, **neither a functional enhancement to the phone-match notification
  logic itself** (ARCHITECTURE §D1/§G.2 says that logic is "left completely unmodified" —
  this plan reads that as: the notification still only ever matches by phone, never
  extended to email; it does not mean the code may be left in a state that throws or
  mismatches when `phone` is `undefined`, since `phone` was never optional before P0):
  1. Guard the existing invitee lookup: `if (phone) { const invitee = await
     this.users.findOne({ where: { phone } }); ... }` — today's unguarded `{ where: {
     phone } }` would otherwise pass `phone: undefined` to TypeORM for an email-only
     invite, which is undefined behavior for a `where` clause value, not merely "no
     match."
  2. Guard the audit-log metadata: `metadata: { invitedPhoneLastFour: phone?.slice(-4) ??
     null, invitedEmailMasked: email ? maskEmail(email) : null }` (uses W2-8's helper).
- `invite()` now builds the invitation row with both fields: `this.invitations.create({
  ..., phone: phone ?? null, email: email ?? null, ... })`.
- Controller change: `invite(...)` handler passes `dto.email` as the new 5th argument.
- Acceptance: `families.service.spec.ts` runs **unmodified** and stays 100% green (exact
  wording of CLAUDE.md's standing instruction). New tests for the email-only/both paths
  live in a **new** spec file or a new `describe` block Backend adds elsewhere — never in
  the frozen file (Wave 4, W4-1/W4-2 own this).
- Risk (**R1, flagged in the Risk Register**): this is the single highest-risk touch point
  in Wave 2 — a careless refactor (e.g. reordering params, making `phone` the object's
  first key instead of a positional string) silently breaks the frozen spec file's
  compile step, which CLAUDE.md forbids fixing by editing that file. Mitigation: W4-6
  makes running that exact spec file, unmodified, an explicit Wave 4 gate task, not an
  assumption. Rollback: revert `families.service.ts`/`families.controller.ts` to the
  pre-Wave-2 version; `invite()` reverts to phone-only, matching the pre-P0 DTO from
  W2-2's rollback.

**W2-4 — `InvitationsService` (new)**
- Objective: implement the full classification/precedence engine from ARCHITECTURE
  §D3/§D4/§E, as a dedicated new service — **not** added to `FamiliesService`, to keep
  `families.service.spec.ts` fully insulated from this feature's new logic (Plan
  decision, justified below in §G).
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/invitations.service.ts` (new).
- Dependencies: W1-1/W1-2 (schema+entity), W2-1 (exceptions).
- Methods (contract-level, matching ARCHITECTURE §D3/§D4 exactly):
  - `getMine(userId: string): Promise<Array<{token, familyName, expiresAt}>>` — resolves
    the caller's own `phone`/`email` from their `User` row, queries `family_invitations`
    for `status = PENDING AND expires_at > now()` matching either, **null-guarded**:
    `(phone IS NOT NULL AND phone = :callerPhone) OR (email IS NOT NULL AND email =
    :callerEmail)` — never a bare `=` that could let two `NULL`s match (ARCHITECTURE §F,
    the specific correctness requirement carried into this endpoint).
  - `preview(token: string): Promise<{familyName, expiresAt}>` — steps 1-2 of §D3's
    accept mechanics only (not-found → 404; **DECLINED checked first** → 409; expired →
    computed-only 409, no persistence; already-used → 409); zero writes (§D4).
  - `accept(token: string, userId: string): Promise<{familyId, familyName, outcome}>` —
    full §D3 accept mechanics, steps 1-6, in that exact order, with the conditional
    `UPDATE ... WHERE status = 'PENDING'` + retry-on-0-rows-affected loop, and
    `UNIQUE(family_id, user_id)` violations folded into `ALREADY_MEMBER` rather than
    surfaced raw.
  - `decline(token: string, userId: string): Promise<{outcome}>` — full §D3 decline
    mechanics, steps 1-6.
  - `listPendingForFamily(familyId: string): Promise<Array<{id, maskedPhone|maskedEmail,
    expiresAt}>>` — `status = PENDING AND expires_at > now()`, scoped to `familyId`,
    unfiltered by `invitedBy` (BA §9 AC3), masked via W2-8.
- **The `DECLINED`-checked-first precedence (ARCHITECTURE §D3/§F) is a named, explicit
  code-review checkpoint for this task** — the first `if` branch in both `preview()` and
  `accept()` must be the `DECLINED` check, before any expiry/idempotency/membership
  logic, full stop.
- Acceptance: matches ARCHITECTURE §E's full state-transition table row-for-row (11 rows)
  — each row becomes (at minimum) one unit test in Wave 4, W4-1.
- Risk: getting the precedence order subtly wrong (e.g. checking expiry before declined)
  would let the "declined but already-a-member via another path" edge case silently
  succeed — exactly the failure mode ARCHITECTURE §F calls out as a "correctness
  requirement, not hardening." Mitigated by W4-1's row-for-row test coverage plus W5-2's
  SA review specifically re-reading this method's branch order against §D3 before sign-off.
  Rollback: this is entirely new code with no existing callers — deleting the file/
  routes fully reverts this task with zero blast radius on other services.

**W2-5 — `InvitationsController` (new)**
- Objective: expose the 4 new routes exactly as ARCHITECTURE §E's table specifies.
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/invitations.controller.ts` (new).
- Dependencies: W2-4.
- Routes (`@Controller("invitations")`, `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)`
  at controller level — `MutationRateLimitGuard` already no-ops on GET, so this is
  equivalent to the table's "JwtAuthGuard only" for the two GET routes and matches
  `FamiliesController`'s own existing controller-level-guard convention):
  - `@Get("mine")` → `InvitationsService.getMine(user.userId)`.
  - `@Get(":token")` → `InvitationsService.preview(token)`.
  - `@Post(":token/accept")` → `InvitationsService.accept(token, user.userId)`.
  - `@Post(":token/decline")` → `InvitationsService.decline(token, user.userId)`.
- **Named implementation risk, explicit in this plan (a genuine, easy-to-miss bug class):
  `@Get("mine")` MUST be declared before `@Get(":token")` in the class body.** NestJS
  matches routes in declaration order within a controller; if `:token` is declared first,
  a request to `GET /invitations/mine` matches the `:token` route with `token="mine"`
  instead, and `getMine` is never reached. This is called out as its own acceptance
  criterion, not left implicit.
- Acceptance: a live HTTP test hitting `GET /invitations/mine` returns the `getMine`
  shape, not a 404/`preview("mine")` attempt; the 3 other routes return exactly the
  status/body shapes in ARCHITECTURE §E's table.
- Risk: see route-ordering bug above (primary risk for this task, called out with its own
  test in W4-3). Rollback: new file/routes only — remove from `FamiliesModule` and delete
  the file to fully revert.

**W2-6 — `FamiliesController`: pending-invitations list**
- Objective: `GET /families/:familyId/invitations`, OWNER/ADMIN only, per BA §9.
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/families.controller.ts` (add one route).
- Dependencies: W2-4 (`listPendingForFamily`).
- Route: `@Get(":familyId/invitations") @UseGuards(FamilyRoleGuard)
  @RequireFamilyRole(FamilyRole.OWNER, FamilyRole.ADMIN)` — reuses the exact guard/
  decorator pair already used by the sibling `invite()` route two lines above it in the
  same file (no new guard logic needed).
- Acceptance: an ADMIN of Family A sees invitations sent by the OWNER and vice versa (BA
  §9 AC3); an OWNER/ADMIN of Family B gets 403 on Family A's list (AC2); an accepted or
  declined invitation disappears from the list on next load (AC4).
- Risk: low — this route is a thin pass-through to an already-tested service method,
  reusing an existing, already-proven guard. Rollback: remove the one route/method pair.

**W2-7 — Module wiring**
- Objective: register the new controller/service in `FamiliesModule`.
- Agent: `chonai-backend`.
- Files: `apps/api/src/families/families.module.ts`.
- Dependencies: W2-4, W2-5.
- Change: add `InvitationsController` to `controllers: [...]`, add `InvitationsService`
  to `providers: [...]`. No new `TypeOrmModule.forFeature` entries needed — `Family`,
  `FamilyMember`, `FamilyInvitation`, `User` are already imported in this module.
- **Plan decision, justified:** this feature's new controller/service live inside the
  existing `families` module rather than a brand-new top-level `InvitationsModule`.
  Rationale: (1) the SA persona's hard constraint is "one feature module per domain
  concern," and invitations are the same domain concern as families — they share every
  entity/repository already registered here; (2) a separate module would need its own
  duplicate `TypeOrmModule.forFeature([...])` registration for the same 4 entities,
  adding indirection with no isolation benefit (TypeORM repositories are already
  singleton-scoped per entity across the app, not per-module); (3) keeping the new
  service (`InvitationsService`) as a **separate class** from `FamiliesService` (rather
  than adding methods to it) already achieves the real isolation goal this plan cares
  about — protecting the frozen `families.service.spec.ts` — without the overhead of a
  second module. This does not contradict ARCHITECTURE.md, which left module/file
  organization unspecified in Revision 4 (its "Module plan" content from earlier
  revisions was superseded by the Step 2C/2D finalization passes and not restated here).
- Acceptance: `apps/api` builds; Nest's DI graph resolves with no circular-dependency or
  missing-provider errors at boot (`npm run start:dev` reaches "Nest application
  successfully started" with zero errors).
- Risk: low. Rollback: revert the one-line `controllers`/`providers` array changes.

**W2-8 — `maskEmail` helper**
- Objective: give the pending-invitations list (W2-6) and audit metadata (W2-3) a masked-
  email display convention, per BA §9's explicit ask ("noted here for SA/UI-UX... an
  equivalent email-masking convention" — flagged, not designed, by BA; this plan gives it
  a concrete shape).
- Agent: `chonai-backend`.
- Files: `apps/api/src/common/email.util.ts` (add one function alongside the existing
  `normalizeEmail`).
- Dependencies: none.
- **Plan decision (concrete shape, since BA/ARCHITECTURE explicitly left this
  undesigned):** `maskEmail(email: string): string` — keep the first character of the
  local part, mask the rest of the local part with `***`, keep the domain unchanged:
  `"tuan@gmail.com"` → `"t***@gmail.com"` (matches BA §9's own example exactly). Mirrors
  `invitedPhoneLastFour`'s "partial, not full" masking philosophy for phone.
- Acceptance: unit test with a handful of example emails (short local part, `+`-tagged
  address, etc.) confirms the domain is never masked and the local part never fully
  exposed.
- Risk: purely cosmetic (ARCHITECTURE §F explicitly calls this "cosmetic, not a security
  requirement") — no functional risk. Rollback: delete the function; callers fall back to
  showing the raw (unmasked) email until reverted further, so this task can safely be
  deferred a full sprint without blocking anything else in Wave 2 if needed.

**W2-9 (optional/deferrable) — `GET /invitations/mine` cache**
- Objective: short-TTL cache since this endpoint is called on every Home load.
- Agent: `chonai-backend`.
- Files: `invitations.service.ts` (the `getMine` method only).
- Dependencies: W2-4, `CacheService` (existing).
- Key: `invitations:mine:<userId>`, using the existing `cache.getOrSet` convention;
  invalidated (`cache.invalidate`) at the end of `accept()`/`decline()` for that same
  `userId`.
- Acceptance: cache hit/miss metrics visible via existing `MetricsService`; an
  accept/decline immediately reflects (no stale banner) on the next Home load by the same
  user, within the existing cache-invalidation convention's guarantees.
- Risk: none blocking — ARCHITECTURE §F explicitly marks this "a performance
  optimization, not a correctness requirement... can ship without this and add later."
  **This plan defers it to a post-launch follow-up by default** unless Backend has spare
  capacity in the same round; it is not a Wave 2 gate item. Rollback: trivial (remove the
  `getOrSet` wrapper, call the loader directly).

### Wave 3

**W3-1 — `/invite/[token]` page**
- Objective: the preview/accept/decline screen (BA §4 MF-1, §8, §12).
- Agent: `chonai-frontend`.
- Files: `apps/web/app/invite/[token]/page.tsx` (new).
- Dependencies: W2-5 (all 4 routes live and returning ARCHITECTURE §E's exact shapes).
- States to implement, each distinguishable, reusing existing components only
  (`Skeleton`, `ErrorState`, `EmptyState`, `Button`, `Card` from `components/ui.tsx` — no
  new visual primitive per the "no UI/UX redesign" constraint):
  - Loading: `Skeleton` while `GET /invitations/:token` is in flight.
  - 8.1 Expired: `ErrorState message="Lời mời đã hết hạn."`, no retry button, a link back
    to `/home` instead (per BA §8.1's specific instruction — `ErrorState`'s existing
    `onRetry` prop is simply omitted, and a `<Link href="/home">` is rendered alongside
    it, matching the component's existing optional-retry pattern).
  - 8.2 Already used: `ErrorState message="Lời mời này đã được sử dụng hoặc không còn
    hiệu lực."`.
  - 8.3 Declined (terminal): `ErrorState message="Lời mời này đã bị từ chối và không thể
    chấp nhận."` — **must render on `INVITATION_DECLINED`, never fall through to the 8.2
    branch** (a plain `if (error) show8.2Message` implementation would violate BA §8 AC1;
    the page must switch on `err.code`, not just "is there an error").
  - 8.4 Invalid/unknown: `ErrorState message="Không tìm thấy lời mời này."` — surfaced
    only via the mapped `ApiClientError.message`, never a raw backend string (existing
    `apiFetch` convention already guarantees this as long as the page doesn't bypass it).
  - 8.5 Already a member: **not an error** — a benign success-styled state, "Bạn đã là
    thành viên của `<Family Name>`," distinct copy/branch from the first-time-join
    message below. Reached when `accept()`'s response has `outcome: "ALREADY_MEMBER"`.
  - Success (first-time join): "Bạn đã tham gia `<Family Name>`" (names the family
    directly from the accept response, never re-read from `useCurrentFamily()` — BA §12).
  - Decline confirmation: neutral copy, e.g. "Đã từ chối lời mời."
  - Both success paths redirect to `/home` (`router.push("/home")`), never `/family`
    (BA §12 AC2).
- Acceptance: BA §8 AC1-AC5, §10 AC1-AC7 (the frontend-visible half of each), §12 AC1-AC4
  all hold under manual test (Wave 5) and E2E test (W4-5).
- Risk: conflating 8.2 and 8.3 into one generic "error" branch (the single most concrete,
  named risk in BA's own document — §8 AC1 "8.3's message must not equal or be confusable
  with 8.2's"). Mitigated by switching on `err.code` explicitly. Rollback: new route,
  zero existing callers — delete the file/folder to fully revert.

**W3-2 — Home banner**
- Objective: BA §14/MF-0 — call `GET /invitations/mine` on every Home load, show a
  banner, link into W3-1.
- Agent: `chonai-frontend`.
- Files: `apps/web/app/home/page.tsx` (modified).
- Dependencies: W2-5 (`GET /invitations/mine` live), W3-1 (link target must exist).
- Change: add one more entry to the existing `Promise.all([...])` fetch block (or a
  separate `useEffect` — Backend/Frontend's call, functionally equivalent) calling
  `apiFetch<{token, familyName, expiresAt}[]>("/invitations/mine")`, **only when
  `isAuthenticated`** (mirrors the existing `allowGuest`/`isAuthenticated` gate this file
  already uses for every other family-scoped call — BA §11 AC2/§14 AC4: the banner must
  never render, and the call must never even fire, for a guest).
- Render: if the array is non-empty, a banner card above (or alongside) the existing
  content: "Bạn có lời mời tham gia gia đình `<familyName>`" for exactly 1 result, or a
  count-based variant for >1 (BA §4 MF-0 step 3) — reuse the existing `Card` component
  and `Link` pattern already used for the Deal/Doanh nghiệp teaser cards two sections
  below in this same file, not a new visual pattern.
- Acceptance: BA §14 AC1 (banner appears the very next Home load after either the
  invitation is created or the recipient's account now matches it — this is automatically
  true given "fresh call every load," no client-side caching/memoization of the result
  across navigations), AC4 (never for guest), AC5 (multiple simultaneous invitations all
  surfaced, not just the first).
- Risk: accidentally caching/memoizing the `/invitations/mine` result across navigations
  (e.g. via `useState` initialized once and never re-fetched) would silently break AC1's
  "checked on every Home load" requirement — since Home already re-runs its whole
  `useEffect` fetch block on every mount via the existing `[family]` dependency array,
  this is naturally satisfied as long as the new call is added inside that same effect,
  not hoisted into a one-time module-level cache. Rollback: revert `home/page.tsx` to its
  pre-Wave-3 version (single file, no schema/API dependency to unwind).

**W3-3 — Pending-invitations list on Family page**
- Objective: BA §9 — OWNER/ADMIN-visible "Lời mời đang chờ" section.
- Agent: `chonai-frontend`.
- Files: `apps/web/app/family/page.tsx` (modified); optionally a new
  `apps/web/components/PendingInvitationRow.tsx` (new, mirrors the existing
  `MemberRow.tsx` component pattern — one row per invitation, masked identifier + expiry).
- Dependencies: W2-6 (`GET /families/:familyId/invitations` live).
- Placement: proposed (not mandated, per BA §9) below the existing member list, gated by
  the same `canInvite` (`myRole === OWNER || ADMIN`) boolean this file already computes —
  no new role-check logic needed, reuse the existing one.
- Acceptance: BA §9 AC1 (only PENDING/unexpired shown — or, per Backend's consistent
  choice in W2-4, an "expired" badge; either is acceptable per BA's own AC1 wording), AC2
  (family-scoped, verified by the existing `FamilyRoleGuard`), AC5 (all copy Vietnamese —
  "Không có lời mời nào đang chờ." empty state, reusing the existing `EmptyState`
  component verbatim).
- Risk: low — read-only list, same shape/guard pattern as the existing member list two
  sections above it. Rollback: revert `family/page.tsx`; delete the new component file if
  added.

**W3-4 — (Owner-flagged, not committed by default) Invite-creation form email field**
- Objective: let a sender actually provide an email when creating an invitation, so P0's
  backend capability (W2-2/W2-3) is reachable end-to-end via Web this round, not only via
  direct API calls.
- Agent: `chonai-frontend`.
- Files: `apps/web/app/family/page.tsx` (the existing `onInvite`/`invitePhone` form,
  lines ~19/60-74/90-94).
- Dependencies: W2-2/W2-3 (backend must already accept `email` before this is useful).
- **This task is listed but not committed to Wave 3 by default — see §H, Remaining Owner
  decision 2.** If the Owner declines it, Wave 3 completes without it and nothing else in
  this plan changes; the DTO/API still work correctly with a phone-only Web form (the
  at-least-one-of rule permits phone-only), and W4-1/W4-2's email-only/both test cases
  still exercise the capability directly against the API.
- If approved: add one more `Input` (type `email`, optional) beside the existing phone
  `Input` in the same form, both optional client-side (matching the DTO's own
  at-least-one-of rule so the client doesn't invent a stricter local rule than the
  server), submit whichever field(s) are filled.
- Acceptance (if built): a sender can create an email-only invitation from Web and it
  behaves identically to a phone-only one from the recipient's side (banner/preview/
  accept all work).
- Risk: none beyond ordinary form-field addition; this is explicitly *not* a redesign
  (one additional `Input` reusing the existing component, same form, same submit
  handler pattern). Rollback: remove the added `Input`/field from the submit payload.

### Wave 4 (Tester) and Wave 5 (Verification/rollout)

Covered in full in §F (test matrix) and §E below; not repeated here as a separate table
to avoid duplicating the same content twice — every Wave 4/5 row in §A's table maps
1:1 onto a numbered row in §F.

---

## C. Migration safety

**Enum-value addition (`ALTER TYPE "invitation_status_enum" ADD VALUE 'DECLINED'`):**
Precedented exactly twice already in this codebase — `1755100000000-Slice02Schema.ts`
(`ALTER TYPE "notification_type_enum" ADD VALUE 'CALENDAR_REMINDER'`) and
`1755300000000-Slice06Schema.ts` (`... ADD VALUE 'PRICE_ALERT_TRIGGERED'`). Both
confirmed, by direct reading, to:
- Run as their own standalone statement, not combined in the same transaction as any
  statement that reads the new value back — required by Postgres (`ALTER TYPE ... ADD
  VALUE` cannot be used in the same transaction it was added in, in older Postgres; the
  project's own migrations already follow this discipline, so this new migration must
  too).
- **Never attempt `DROP VALUE` in `down()`** — Postgres has no such statement for enums.
  Both precedents' `down()` methods simply omit reversing the `ADD VALUE` line entirely,
  with an inline comment stating this is an accepted, permanent limitation ("Postgres
  cannot DROP a single enum VALUE — `PRICE_ALERT_TRIGGERED` remains ... same accepted
  limitation as Slice 02's `CALENDAR_REMINDER`"). This plan's migration must carry the
  identical comment for `'DECLINED'` and must not attempt any workaround (e.g.
  recreating the whole enum type) that the two precedents themselves didn't attempt —
  consistency with existing precedent is itself a project value here, not just a shortcut.

**Nullable-column rollout (`phone` `NOT NULL` → nullable):** Precedented exactly by
`1755600000000-AuthEmailPassword.ts`'s identical treatment of `users.phone`
(`ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL`), which the same migration's own
comment confirms was chosen specifically because "a new email+password user has no phone
at registration time" — the identical situation this feature now has for
`family_invitations`. Checked for other enforcement beyond the column constraint itself:
- No `DEFAULT` value is set on `family_invitations.phone` today (confirmed by reading
  `InitSlice01Schema.ts`'s `CREATE TABLE` statement) — relaxing `NOT NULL` introduces no
  interaction with a default.
- No unique index exists on `family_invitations.phone` (unlike `users.phone`, which has
  one) — so there is no "multiple NULLs under a unique index" question to re-verify here;
  that concern was specific to `users.phone`'s migration and does not recur for
  `family_invitations.phone`.
- No application code path assumes `family_invitations.phone` is present except via
  direct field reads already inventoried in W1-2's risk note and fixed in W2-3.

**Constraint rollout against existing data (`CHECK (phone IS NOT NULL OR email IS NOT
NULL)`):** Every existing `family_invitations` row today has `phone NOT NULL` (the
column's current constraint, unchanged until this same migration relaxes it in the
preceding statement) — meaning **every existing row already satisfies `phone IS NOT
NULL`** before the `CHECK` is even added, independent of `email`'s value. The `CHECK` can
therefore never reject an existing row: it is validated at `ADD CONSTRAINT` time against
current data, and current data is 100% `phone`-populated by construction of the schema
that has existed since Slice 01. W0-2's live-DB `SELECT count(*) WHERE phone IS NULL`
check exists purely as a final, cheap confirmation immediately before the migration runs
(in case of undocumented manual data changes since the schema was last verified) — it is
not expected to find anything, given the declarative guarantee above.

**Backward compatibility:** All 5 schema changes are additive (new nullable columns, a
new enum value, a new `CHECK` that only future rows could theoretically violate — and
the DTO validator in W2-2 prevents the API from ever constructing such a row). No
existing row is modified, no existing column is dropped or retyped, no existing index is
touched. Any code that has not yet deployed the new entity (a rolling-deploy window) would
simply not see the new columns — TypeORM's `SELECT` behavior is column-explicit per
entity definition, not `SELECT *`, so an old server instance reading a `family_invitations`
row mid-rollout continues to work exactly as before, oblivious to the new columns.

**Rollback limitations — stated plainly, not hand-waved:**
1. `down()` fully reverses the two new columns and the new `CHECK` constraint.
2. `down()` **cannot** remove `'DECLINED'` from `invitation_status_enum` — Postgres has
   no `DROP VALUE` for enum types, full stop. If this migration is ever rolled back, the
   enum permanently retains `'DECLINED'` as a valid (if unused, post-rollback) value,
   exactly mirroring the two existing precedents' own permanent residue
   (`CALENDAR_REMINDER`, `PRICE_ALERT_TRIGGERED`). This is not a bug to fix — it is a
   documented, accepted, unavoidable characteristic of Postgres enum types, consistent
   with how this exact situation has already been handled twice before in this codebase.
3. If any `family_invitations` row is written with `status = 'DECLINED'` in production
   before a rollback is attempted, that row's `status` value simply continues to be a
   valid enum member after `down()` runs (since the value isn't removed) — there is no
   data-loss risk from the enum residue, only a "this value exists in the type but no
   application code produced it anymore" state, which is cosmetically identical to the
   two existing precedents today.

---

## D. Backend contract (restated verbatim from `ARCHITECTURE.md` Revision 4 §E — no drift)

**Routes** (all under `/api/v1`, `main.ts:28`):

| Route | Guards | Success | Failure |
|---|---|---|---|
| `GET /invitations/mine` | `JwtAuthGuard` | `200 [{ token, familyName, expiresAt }]` (empty array if none) | `401 UNAUTHORIZED` |
| `GET /invitations/:token` | `JwtAuthGuard` | `200 { familyName, expiresAt }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_DECLINED` / `409 INVITATION_EXPIRED` / `409 INVITATION_ALREADY_USED` |
| `POST /invitations/:token/accept` | `JwtAuthGuard`, `MutationRateLimitGuard` | `200 { familyId, familyName, outcome: "JOINED" \| "ALREADY_MEMBER" }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_DECLINED` (checked before any idempotency shortcut) / `409 INVITATION_EXPIRED` / `409 INVITATION_ALREADY_USED` |
| `POST /invitations/:token/decline` | `JwtAuthGuard`, `MutationRateLimitGuard` | `200 { outcome: "DECLINED" \| "ALREADY_DECLINED" }` | `404 INVITATION_NOT_FOUND` / `409 INVITATION_EXPIRED` / `409 INVITATION_ALREADY_USED` |
| `GET /families/:familyId/invitations` | `FamilyRoleGuard` + `RequireFamilyRole(OWNER, ADMIN)` | `200 [{ id, maskedPhone \| maskedEmail, expiresAt }]` | `403 FORBIDDEN` |
| any | — | — | `401 UNAUTHORIZED` / `429 RATE_LIMITED` (mutating only) |

**Error codes:** `INVITATION_NOT_FOUND` (404), `INVITATION_EXPIRED` (409),
`INVITATION_ALREADY_USED` (409), `INVITATION_DECLINED` (409, new), `FORBIDDEN` (403),
`UNAUTHORIZED` (401), `RATE_LIMITED` (429).

**DTO:** `InviteMemberDto { phone?: string; email?: string }` — at-least-one-of, both
allowed, each field keeps its existing own normalization/validation rules unchanged.

**Full state-transition table** (`PENDING → ACCEPTED | DECLINED | EXPIRED`; `REVOKED`
defined, unreachable this round):

| Current state | Action | Precedence | Result |
|---|---|---|---|
| *(no row)* | any | — | `404 INVITATION_NOT_FOUND` |
| `DECLINED` | accept, any caller/time | checked first, before everything else | `409 INVITATION_DECLINED`; never creates `family_members` |
| `DECLINED` | decline, any caller | after not-found | `200 ALREADY_DECLINED` |
| `PENDING`, expired | accept/decline | after decline-check | `409 INVITATION_EXPIRED`; flips to `EXPIRED` |
| `PENDING`, unexpired | accept, fresh | — | `200 JOINED` |
| `PENDING`, unexpired | accept, same-user retry | conditional UPDATE + UNIQUE constraint | `200 JOINED` (winner) / `200 ALREADY_MEMBER` (loser) |
| `PENDING`, unexpired | decline, fresh | — | `200 DECLINED` |
| `ACCEPTED` | accept, same resolving user | `resolved_by_user_id` match | `200 ALREADY_MEMBER` |
| `ACCEPTED` | accept, different user | — | `409 INVITATION_ALREADY_USED` |
| `ACCEPTED` | decline | — | `409 INVITATION_ALREADY_USED` |
| `REVOKED` | accept/decline | — | `409 INVITATION_ALREADY_USED` (unreachable this round) |
| `EXPIRED` | accept/decline | — | `409 INVITATION_EXPIRED` |
| any + already-a-member-via-other-path | accept | decline-check always wins | `PENDING`/unexpired → `200 ALREADY_MEMBER`; `DECLINED` → `409 INVITATION_DECLINED` |

**Terminal-decline precedence rule:** the `DECLINED` check is the first branch evaluated
in both `preview()` and `accept()`, before expiry, idempotency, or membership logic — a
correctness requirement per ARCHITECTURE §F, enforced as a code-review/test gate (W2-4,
W4-1).

**Idempotency:** same-user replay of an already-resolved action is idempotent success;
conflicting action by a different identity, or against a token in a different terminal
state, is a hard conflict. A concurrent double-submit race resolves via a conditional
`UPDATE ... WHERE status = 'PENDING'` (0-rows-affected → re-fetch and re-run
classification) plus the existing `UNIQUE(family_id, user_id)` DB constraint as the final
backstop against a duplicate `family_members` row.

**Cache keys/invalidation:** `invitations:mine:<userId>` (optional, W2-9, deferrable) —
must invalidate (or tolerate bounded staleness) on that user's own accept/decline.

**Rate-limit/security:** `MutationRateLimitGuard` on the two `POST` routes (existing,
per-user fixed-window, no new infrastructure). `resolved_by_user_id` never exposed in any
response shape. `GET /invitations/mine` resolves caller identity server-side only, never
client-supplied. Every identifier-matching query null-guards each clause post-P0.

---

## E. Frontend contract (restated verbatim from `ARCHITECTURE.md` Revision 4 §D1/§D4/BA
§11/§12 — no new UI invented)

**Route structure:** `/invite/:token` — new, token-keyed (not a raw-token-in-shareable-
URL concern, since the only way a caller reaches it is by tapping the Home banner while
already authenticated, per BA §14). `/home` gains a banner section. `/family` gains a
"Lời mời đang chờ" section.

**Login-before-preview mechanics:** all 4 invitation routes + `GET /invitations/mine`
require `JwtAuthGuard` — no public/auth-free peek. In practice moot this round (BA §11):
the only entry point is the Home banner, which by construction only renders for an
already-authenticated caller (the call is gated by `isAuthenticated`, mirroring the
existing `allowGuest` convention). No `returnTo`/register-page change is introduced or
needed.

**Loading/empty/error/success states:** see W3-1's full state breakdown (8.1-8.5 +
success + decline-confirmation), each with its own distinguishable Vietnamese copy,
reusing only existing `ui.tsx` components.

**Home banner:** fresh `GET /invitations/mine` call every Home load (not cached across
navigations), rendered only when `isAuthenticated`; ≥1 match → banner naming the family
(or a count for >1); tap → `/invite/:token`.

**Accept/decline behavior:** accept → success screen naming the family directly from the
API response (never `useCurrentFamily()`) → redirect `/home`. Decline → neutral
confirmation → redirect `/home`. Neither ever adds a family-switcher affordance (BA §12
AC3, §7 AC2 — `useCurrentFamily()` remains byte-for-byte unchanged, confirmed in Wave 3's
tasks touching zero lines of `useCurrentFamily.ts`).

**Redirect to `/home`:** always, both outcomes, single- and multi-family recipients
alike — never `/family` (BA §12 AC2, rationale: `/family` would show the recipient's
oldest family via the unchanged `useCurrentFamily()`, not the one they just joined).

---

## F. Test matrix

| # | Category | Case | Layer |
|---|---|---|---|
| 1 | Unit | `InvitationsService.preview/accept/decline` — all 11 state-transition-table rows | Wave 4 unit |
| 2 | Unit | `AtLeastOneOf` validator — phone-only / email-only / both / neither / phone-invalid-email-valid / vice versa | Wave 4 unit |
| 3 | Unit | `maskEmail` — short local part, `+`-tagged address, multi-`@`-invalid input guarded upstream by `@IsEmail` | Wave 4 unit |
| 4 | Integration | Full accept/decline HTTP round-trip against real Postgres+Redis (per `CLAUDE.md`'s verification standard — no mocked DB) | Wave 4 integration |
| 5 | RBAC / cross-family isolation | OWNER/ADMIN of Family A cannot see/act on Family B's pending list (403); `GET /invitations/mine` never returns another user's invitation | Wave 4 integration |
| 6 | Token-state | Expired token → 8.1/`INVITATION_EXPIRED`, row flips to `EXPIRED` | Wave 4 integration |
| 7 | Token-state | Already-accepted (different user) → 8.2/`INVITATION_ALREADY_USED` | Wave 4 integration |
| 8 | Token-state | Declined token, same user retries → 8.3/`INVITATION_DECLINED`, no `family_members` row | Wave 4 integration |
| 9 | Token-state | Declined token, **different** authenticated user attempts accept → 8.3/`INVITATION_DECLINED` (BA §8 AC5's explicit "more than one test" requirement) | Wave 4 integration |
| 10 | Token-state | Revoked token (seeded directly, no revoke endpoint exists) → `INVITATION_ALREADY_USED`, forward-compat only | Wave 4 integration |
| 11 | Token-state | Invalid/unknown token → 8.4/`INVITATION_NOT_FOUND` | Wave 4 integration |
| 12 | Double-submit/retry | Two concurrent accept requests, same user, same token → exactly one `family_members` row, both responses 200 (one `JOINED`, one `ALREADY_MEMBER`) | Wave 4 integration |
| 13 | Double-submit/retry | Client retries after a timeout (server actually succeeded) → idempotent 200, not a duplicate row or a spurious error | Wave 4 integration |
| 14 | Identifier combinations | Invite created phone-only; recipient account has matching phone, no email → discoverable | Wave 4 integration |
| 15 | Identifier combinations | Invite created email-only; recipient account has matching email, no phone (AUTH-V1 case, Confirmed Fact 4) → discoverable — **the core gap this whole feature exists to close** | Wave 4 integration |
| 16 | Identifier combinations | Invite created with both phone and email; recipient matches on either → discoverable | Wave 4 integration |
| 17 | Identifier combinations | `InviteMemberDto` rejects phone+email both absent/invalid at the API boundary | Wave 4 unit (already #2) + integration (400 response) |
| 18 | Registers-after | Invitation created before the recipient has any account; recipient registers (AUTH V1, email+password) after; next Home load surfaces the banner with no manual backfill step (BA §14 AC1, the feature's central requirement) | Wave 4 integration + E2E |
| 19 | Cache invalidation | If W2-9 is built: accept/decline immediately clears that user's `invitations:mine` cache entry, no stale banner on next load | Wave 4 integration (conditional on W2-9 shipping) |
| 20 | Frontend states | All of 8.1-8.5 + success + decline-confirmation render distinguishable copy, per BA §8 AC1 | Wave 4 E2E |
| 21 | Frontend redirect | Both accept and decline redirect to `/home`, never `/family`, in both single- and multi-family scenarios | Wave 4 E2E |
| 22 | Frontend banner | Guest (no session) visiting `/home` never triggers the `/invitations/mine` call (network-tab assertion, not just "no banner shown") | Wave 4 E2E |
| 23 | Frontend banner | Multiple simultaneous pending invitations (2 different families) both surfaced | Wave 4 E2E |
| 24 | Regression | `families.service.spec.ts` — run **unmodified**, 100% green, after W2-3's `invite()` signature change | Wave 4 regression (W4-6) |
| 25 | Regression | Existing `POST /families/:familyId/invitations` phone-only call sites (mobile, if any; existing Web form) continue to work unchanged | Wave 4 integration |

---

## G. Agent dispatch plan (planning only — no dispatch happens in this phase)

**Dispatch order:** `chonai-backend` (Waves 1-2) → `chonai-frontend` (Wave 3) →
`chonai-tester` (Wave 4) → SA review + Owner sign-off (Wave 5). Frontend does not start
before Backend's Wave 2 routes are live and manually verified (Frontend codes against the
real response shapes, not a mock, per `CLAUDE.md`'s verification standard) — Frontend may
begin **reading** this plan and `ARCHITECTURE.md` in parallel with Backend, but must not
write `apiFetch` calls against endpoints that don't exist yet without a stub/contract
test in place first.

**Gate conditions between agents:**
- Backend → Frontend: all 5 routes in §D live against local Postgres+Redis, manually
  curl-tested by Backend to match ARCHITECTURE §E's exact response shapes; migration
  applied cleanly; `families.service.spec.ts` still green.
- Frontend → Tester: all Wave 3 pages render against the real (not mocked) Backend from
  the prior gate, in a real browser session, at least once, per `CLAUDE.md`'s
  verification standard — not just "compiles."
- Tester → SA/Owner: full §F test matrix executed and passing (or any failures
  triaged/fixed and re-run) against real Postgres/Redis/HTTP/browser, never mocked.

**Artifacts handed off:**
- Backend → Frontend: the 5 live route shapes (this document's §D, already exact) — no
  additional handoff doc needed since ARCHITECTURE.md + this plan are already the
  complete contract.
- Frontend → Tester: the 3 new/changed page routes + component list from §A Wave 3.
- Tester → SA/Owner: the executed §F matrix results (pass/fail per row) plus any
  deviations found and how they were resolved.

**File-conflict avoidance (Backend and a migration task both touch `apps/api/src/`):**
- Wave 1 (migration + entity) and Wave 2 (service/controller/DTO) are sequenced, not
  parallel, specifically because Wave 2's `InvitationsService` reads/writes columns Wave
  1 must create first — there is no real concurrency risk here, only an ordering
  dependency already captured in §A's wave numbering.
- Within Wave 2, the **only** existing, previously-tested file this plan modifies is
  `families.service.ts` (W2-3, `invite()` only) and `families.controller.ts` (W2-6/W2-3,
  additive route + one call-site change) — every other Wave 2 file is new. This
  deliberately minimizes the surface area where a second agent (or a later hotfix)
  working on unrelated `FamiliesService` methods (e.g. `updateMemberRole`,
  `removeMember`) could collide with this feature's changes; those methods are untouched
  by this plan.
- If Backend and Frontend end up working the same calendar week, the natural boundary
  (`apps/api/**` vs `apps/web/**`) already prevents file-level collision; the one
  shared-knowledge point (exact response shapes) is fully pinned in §D above, so Frontend
  never needs to guess or wait on a Slack message to start coding against the contract.

**No dispatch happens in this phase.** This plan is the artifact the Owner reviews before
any of `chonai-backend`/`chonai-frontend`/`chonai-tester` is invoked.

---

## H. Open questions

Only two items are genuinely open — everything else in `USE_CASES.md`/`ARCHITECTURE.md`
is locked and this plan does not reopen it.

1. **Cancel/revoke of a pending invitation** — explicitly deferred, unchanged, **not a
   blocker to this implementation plan**. `REVOKED` stays defined-but-unreachable this
   round (test #10 in §F covers it only for forward-compatibility). No design proposed
   here; would need its own explicit Owner go-ahead before any future round.
2. **Wave 3, Task W3-4 (invite-creation form email field) — a narrow, genuinely
   unaddressed gap this plan surfaced, not a reopening of anything locked.** Neither
   `USE_CASES.md` nor `ARCHITECTURE.md` says whether the existing phone-only
   invite-creation form on `apps/web/app/family/page.tsx` should gain an email input
   this round. Without it, P0's email-matching capability (the entire stated reason for
   doing P0 this round — closing the AUTH-V1/email-registered-recipient gap, Confirmed
   Fact 4) is fully implemented and testable at the API level (§F #15/#16) but not
   reachable by an actual sender through Web's UI until some future round adds that one
   field. **Recommendation: build it (W3-4) — it is one additional optional `Input`
   reusing the existing form/component, not a redesign, and its omission would leave
   this round's stated purpose unreachable end-to-end for real users.** This is
   non-blocking either way: if the Owner says no, Wave 3 simply skips W3-4 and every
   other task/gate in this plan proceeds unchanged.

---

## I. Confirmations

- No file under `apps/` was modified by this planning pass — only read.
- `USE_CASES.md` and `ARCHITECTURE.md` were not modified.
- `docs/design.md` was not opened, read, or cited.
- Nothing was staged, committed, or pushed.
- No migration, build, test, or code-generation command was run (only read-only file
  inspection via `Read`/`Grep`/`Bash ls`/`Bash grep`, and a `git status`/`diff --stat`/
  `rev-parse` for reporting purposes only, per this task's own required report items).
- No other agent (`chonai-backend`/`chonai-frontend`/`chonai-tester`/`chonai-uiux`) was
  dispatched, simulated, or drafted "as" in this task.

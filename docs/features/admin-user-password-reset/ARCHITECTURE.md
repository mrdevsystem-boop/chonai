# ARCHITECTURE.md — `admin-user-password-reset`

**Feature slug:** `admin-user-password-reset`. SA pass, built strictly against
`USE_CASES.md` (BA doc, Owner decision locked 2026-09-14: Option A). `docs/design.md`
deliberately **not opened**, per this task's explicit instruction. Documentation only —
zero code touched, nothing under `apps/` modified, nothing staged/committed/pushed.

**Sources used, independently re-verified:** `apps/api/src/auth/auth.service.ts` (full
`forgotPassword`/`resetPassword`/`resetKey` methods, lines 211-235, 270), `apps/api/src/
auth/auth.module.ts` (exports), `apps/api/src/database/entities/user.entity.ts` (confirmed
`email`/`phone`/`passwordHash` all nullable), `apps/api/src/admin/{admin.controller.ts,
admin.service.ts,admin.module.ts}`, `apps/api/src/admin/guards/admin-auth.guard.ts`,
`apps/api/src/database/entities/admin-user.entity.ts`, `apps/api/src/audit/audit.service.ts`,
`apps/api/src/common/rate-limit.service.ts`, `apps/api/src/common/exceptions/
too-many-requests.exception.ts`, `apps/api/src/common/filters/http-exception.filter.ts`,
`apps/api/src/config/configuration.ts` (`otpRateLimit`/`loginRateLimit`/`passwordResetTtlSeconds`
shapes), `apps/api/src/common/guards/mutation-rate-limit.guard.ts` (confirmed this guard keys on
the *consumer* JWT shape, not usable as-is for Admin routes), grep for the actual **inline
per-target rate-limit precedent** already used by `AuthService.requestOtp`/`AuthService.login`
(`auth:otp-rate:request:<phone>`, `auth:login-rate:<email>` — both call `RateLimitService.
checkAndIncrement` directly inside the service method, not via a guard), `apps/admin/app/
users/[id]/page.tsx` (current detail-screen code, confirmed it renders only `phone`/
`displayName`/`families` today — no email field surfaced), `apps/admin/lib/api.ts`
(`adminApiFetch`/`ApiClientError` shape), `apps/web/app/family/page.tsx:84` (native `confirm()`
destructive-action convention).

---

## A. Role-tier confirmation (no correction needed)

BA's §7 proposed minimum role `PLATFORM_SUPPORT`. Verified against the same live RBAC
implementation checked for Feature A (`admin-ai-prompts/ARCHITECTURE.md` §A) — `AdminRole`
really has three hierarchical tiers (`PLATFORM_VIEWER < PLATFORM_SUPPORT < PLATFORM_ADMIN`),
enforced as a minimum-tier check by `AdminAuthGuard`. `PLATFORM_SUPPORT` is real and usable
exactly as BA proposed.

**No correction needed.** Confirmed final: **triggering a password-reset email requires
`PLATFORM_SUPPORT`** (deliberately lower than Feature A's `PLATFORM_ADMIN`, per BA's own
reasoning — an operational/help-desk action vs. a content-authoring one — which this SA pass
agrees with; there is no technical reason to raise it, and lowering it further to
`PLATFORM_VIEWER` would put a real mutation behind the same minimum as every read-only route,
erasing the distinction the tier system exists to provide).

---

## B. Module plan

**No new module.** This route is added directly to the **existing** `AdminController`/
`AdminService`/`AdminModule` (`apps/api/src/admin/`), not a new top-level module. Justification:

- `AdminModule` is already the domain-concern module for "capabilities an Admin exercises over
  platform resources" — Users, Families, Tasks, etc. This feature adds exactly one narrow
  action on the existing Users resource within that same domain; it is not a new domain
  concern the way Feature A's content-curation entity is. Splitting a single route into its own
  module would fragment `AdminModule` without any corresponding benefit (no new entity, no new
  independent lifecycle, nothing that would need to be reused outside the Admin surface).
- Matches BA §7's own explicit framing: "this does not need `UsersService`/`AdminService`'s
  read-only class comment rewritten to say Users are no longer read-only in general — only that
  this one specific, narrow trigger exists." Adding one method to the existing service (with an
  updated doc-comment acknowledging the one exception, not a wholesale rewrite) is the most
  literal way to honor that framing.

**Concrete changes:**

- `apps/api/src/admin/admin.module.ts` — add `AuthModule` to `imports` (to inject the existing
  `AuthService`). No circular dependency: `AuthModule` (`apps/api/src/auth/auth.module.ts`)
  exports `AuthService`/`JwtAuthGuard`/`JwtModule` and imports nothing from `AdminModule` —
  confirmed by reading `auth.module.ts` in full, one-directional dependency.
- `apps/api/src/admin/admin.service.ts` — inject `AuthService` and `RateLimitService`
  (already available the same way `AiService`/`AuthService` inject it — no new provider needed
  beyond wiring `RateLimitService`, which lives in `CommonModule`, already global/exported
  project-wide — confirmed via `MutationRateLimitGuard`'s own identical injection). Add one new
  method, `triggerPasswordReset(ctx, targetUserId)`.
- `apps/api/src/admin/admin.controller.ts` — add one new route,
  `POST /admin/users/:id/trigger-password-reset`, `@RequireAdminRole(AdminRole.PLATFORM_SUPPORT)`
  **on this route specifically** (not the controller-level default `PLATFORM_VIEWER`) — NestJS
  method-level `@RequireAdminRole` overrides the controller-level one per
  `Reflector.get(ADMIN_ROLES_KEY, context.getHandler())` (`admin-auth.guard.ts:45` reads from
  the **handler**, not the class, so a method decorator correctly takes precedence; confirmed by
  reading the guard's exact `reflector.get` call).
- No new DTO needed — the route takes no request body (target user comes from the `:id` path
  param, already known to the Admin from the page they're viewing, per BA §5 step 4's own
  framing that "the account-enumeration protection reasoning... doesn't independently apply
  here").

---

## C. Reuse of `AuthService.forgotPassword` — exact call shape

**Verified live signature:** `AuthService.forgotPassword(email: string): Promise<{ sent: true
}>` (`auth.service.ts:211-219`). Looks the user up by `email` only, generates a token via
`randomBytes(32).toString("hex")`, stores it at `this.resetKey(email)` (`auth:reset:<email>`,
confirmed by reading `resetKey` at line 270) with TTL `passwordResetTtlSeconds` (900s default,
`configuration.ts:161`), and returns `{ sent: true }` unconditionally — **whether or not a user
with that email exists**, by design (anti-enumeration for the public caller).

**New `AdminService.triggerPasswordReset` calls this method verbatim, zero modification:**

```ts
async triggerPasswordReset(ctx: AdminRequestContext, targetUserId: string): Promise<{ sent: true }> {
  const user = await this.users.findOne({ where: { id: targetUserId } });
  if (!user) throw new NotFoundException("User not found");
  if (!user.email) {
    throw new UserHasNoEmailException(); // see §D
  }

  await this.enforceTriggerRateLimit(targetUserId); // see §E

  const result = await this.authService.forgotPassword(user.email); // 100% reused, unchanged

  await this.audit.record({ /* see §F */ });

  return result; // { sent: true } — Admin never sees a token or password
}
```

No new Redis key shape, no new token generation, no new TTL config — **100% of the reset
mechanism is the exact function a self-service user already triggers.** This satisfies BA's
AC4 exactly ("The underlying Redis key/TTL/token-generation logic is 100% reused... no
duplicate implementation").

**Response shape (AC1):** the route returns exactly `{ sent: true }`, nothing else — verified
by inspection above, no token/password field exists anywhere in this call chain for the Admin
to ever receive.

---

## D. Exact error handling — user has no email (BA §6)

**New exception class**, following this codebase's existing per-condition-exception pattern
(`TooManyRequestsException`, `AvatarTooLargeException`, `AvatarInvalidTypeException` in
`apps/api/src/common/exceptions/`):

```ts
// apps/api/src/admin/exceptions/user-has-no-email.exception.ts
import { BadRequestException } from "@nestjs/common";

export class UserHasNoEmailException extends BadRequestException {
  constructor() {
    super({
      code: "USER_HAS_NO_EMAIL",
      message: "This user has no email on file (registered via phone/OTP) — a password reset cannot be sent.",
    });
  }
}
```

- **Status: 400** (not 422 — matches this codebase's existing convention of using 400 for
  "the request as given cannot be fulfilled given this resource's current state," the same
  status class `AuthService.changePassword`'s "wrong current password" case already uses,
  per that method's own comment about `apiFetch`'s 401-handling trap — 400 is deliberately
  chosen there and here to avoid any interaction with either app's global 401-interceptor
  logic).
- **Response body** (via the existing `HttpExceptionFilter`'s object-response branch, no filter
  change needed): `{ error: { code: "USER_HAS_NO_EMAIL", message: "...", requestId } }` —
  a **specific, distinguishable** error, not a generic 400 or a silent `{ sent: true }` no-op.
  Satisfies BA's AC2 and §6's "backend enforcement, not just a UI nicety" requirement exactly:
  the check runs in `AdminService.triggerPasswordReset` itself, before any rate-limit check or
  call to `forgotPassword`, so a hidden/bypassed frontend button can never reach a state where
  the backend silently does nothing or 500s.
- **Ordering:** email-null check runs **before** the rate-limit check (§E) — a request that
  can never succeed shouldn't consume the target user's rate-limit budget.

---

## E. Rate limiting — exact mechanism

**Per-target-user, not per-admin**, per BA §8's explicit requirement ("scoped to the *target
user*, not the acting Admin"). Confirmed the existing `MutationRateLimitGuard` is the **wrong**
tool here even though it's this project's most obvious rate-limit precedent: it keys on
`req.user?.userId` (`mutation-rate-limit.guard.ts:36`), which is the *consumer* JWT's
`AuthenticatedUser` — never populated on an Admin-authenticated request (`req.adminUser` is a
different property, set by `AdminAuthGuard`, not `JwtAuthGuard`). Attaching that guard here
would silently no-op (line 37: `if (!userId) return true`) — false protection, worse than none
because it would look like a rate limit exists.

**Correct precedent, actually matching this shape: the inline `RateLimitService.
checkAndIncrement` pattern already used by `AuthService.requestOtp`/`AuthService.login`**
(`auth.service.ts`, keyed `auth:otp-rate:request:<phone>` / `auth:login-rate:<email>` — i.e.
keyed on the **target identifier being acted on**, not the caller). This feature's rate limit
is structurally identical: "no more than N actions against this target in a window," regardless
of caller. Implemented as a private method on `AdminService`, called from
`triggerPasswordReset` before invoking `forgotPassword`:

```ts
private async enforceTriggerRateLimit(targetUserId: string): Promise<void> {
  const limits = this.config.get("adminPasswordResetTriggerRateLimit", { infer: true });
  const result = await this.rateLimit.checkAndIncrement(
    `admin:password-reset-trigger:${targetUserId}`,
    limits.limit,
    limits.windowSeconds
  );
  if (!result.allowed) {
    throw new TooManyRequestsException(result.retryAfterSeconds); // reused as-is, 429
  }
}
```

- **Key: `admin:password-reset-trigger:<targetUserId>`** — deliberately keyed on the target
  `User.id`, not `AdminUser.id`, so it satisfies BA §8's "an Admin should still be blocked from
  hammering the SAME user repeatedly, even from different sessions [or different Admins]"
  requirement by construction (the counter lives on the target, shared across every caller).
- **New config** (`AppConfig`, `configuration.ts`, same env-driven pattern as every other rate
  limit): `adminPasswordResetTriggerRateLimit: { limit: number; windowSeconds: number }`, env
  vars `ADMIN_PASSWORD_RESET_TRIGGER_LIMIT` (default `3`) / `
  ADMIN_PASSWORD_RESET_TRIGGER_WINDOW_SECONDS` (default `3600`) — matches BA §8's proposed
  default exactly (3/hour), and matches the naming/shape convention of `otpRateLimit`/
  `loginRateLimit`/`mutationRateLimit` already in that file. Confirmed as a delegated technical
  default (Appendix F style), not a product decision, same caveat BA already stated.
- **Exceeded response:** `429`, body `{ error: { code: "RATE_LIMITED", message: "Too many
  requests. Try again in <n>s.", requestId }, retryAfterSeconds: <n> }` — `TooManyRequestsException`
  reused completely unmodified (no new exception class needed here, unlike §D).
- **No new infrastructure:** same Redis fixed-window `INCR`/`TTL`/`EXPIRE` mechanism
  `RateLimitService` already implements and every other rate limit in this codebase already
  depends on.

---

## F. Audit — exact `AuditService.record(...)` shape

Called once, only on a successful trigger (i.e. after `forgotPassword` returns, not before —
matches BA's own §7 sequence: "loads the user, confirms email is non-null, calls
forgotPassword, **writes an audit-log entry**, and returns"). If the no-email check or the
rate-limit check throws first, no audit row is written for that attempt — consistent with how
`admin.service.ts`'s existing `*_VIEW` audit calls only ever fire on the success path, never on
a 404.

```ts
await this.audit.record({
  actorUserId: ctx.adminUserId,
  actorType: "ADMIN",
  action: "ADMIN_USER_PASSWORD_RESET_TRIGGERED",
  resourceType: "user",
  resourceId: targetUserId,
  requestId: ctx.requestId,
  ipAddress: ctx.ipAddress,
  userAgent: ctx.userAgent,
});
```

- Exactly matches BA §7's proposed shape and the field-for-field convention used by every
  existing call in `admin.service.ts` (`AuditEntry` interface, `audit.service.ts:6-18`).
- **`metadata` is deliberately omitted entirely** (not set to `null` with a comment — simply
  never passed) — no field on this call ever carries the target's email address, the reset
  token, or any derivative of either. This satisfies the Slice 09 secret-scanning precedent
  BA cited directly: `AuditEntry`'s own doc-comment already states the house rule ("Never put
  passwords, OTPs, tokens, or API keys in here — §35"); this call simply never gives it
  anything to scan in the first place, which is stronger than "trust the scanner to catch it."
- `familyId` is omitted (`User` is not family-scoped; matches how `ADMIN_USER_VIEW` also omits
  it in `admin.service.ts:121-130`).
- Satisfies BA's AC3 exactly: one successful trigger → exactly one audit row.

---

## G. API contract — full route definition

```
POST /api/v1/admin/users/:id/trigger-password-reset
```

- **Guards:** `AdminAuthGuard` (controller-level, unchanged) +
  `@RequireAdminRole(AdminRole.PLATFORM_SUPPORT)` (method-level override).
- **Path param:** `id` — target `User.id` (uuid). A malformed uuid is already caught centrally
  by `HttpExceptionFilter.isInvalidInputQueryError` (Postgres `22P02` → `400 BAD_REQUEST,
  "Invalid identifier"`) — no new handling needed, same as every other `:id` route.
- **Body:** none.
- **Success:** `200 { data: { sent: true }, meta: { requestId } }`.
- **Errors:**
  | Condition | Status | `code` |
  |---|---|---|
  | Target user not found | 404 | `NOT_FOUND` |
  | Target user `email IS NULL` | 400 | `USER_HAS_NO_EMAIL` |
  | > 3 triggers/hour for this target | 429 | `RATE_LIMITED` (+ `retryAfterSeconds`) |
  | Caller role < `PLATFORM_SUPPORT` | 403 | `FORBIDDEN` |
  | No/invalid Admin bearer token | 401 | `UNAUTHORIZED` |

**Ordering inside the service method (matters for correctness):** not-found check → no-email
check → rate-limit check → `forgotPassword` call → audit write → return. This ordering means a
request that will fail on a cheaper check never touches Redis or decrements the target's rate
budget unnecessarily, and the audit row (which asserts "an email was actually queued") is never
written for a request that didn't actually reach `forgotPassword`.

---

## H. Sequence diagram

```mermaid
sequenceDiagram
    participant Admin
    participant Ctrl as AdminController
    participant Guard as AdminAuthGuard
    participant Svc as AdminService
    participant DB as Postgres (users)
    participant RL as RateLimitService (Redis)
    participant Auth as AuthService.forgotPassword
    participant ResetRedis as Redis (auth:reset:<email>)
    participant Audit as AuditService

    Admin->>Ctrl: POST /admin/users/:id/trigger-password-reset
    Ctrl->>Guard: verify JWT + role >= PLATFORM_SUPPORT
    Guard-->>Ctrl: OK
    Ctrl->>Svc: triggerPasswordReset(ctx, id)
    Svc->>DB: SELECT * FROM users WHERE id = :id
    alt user not found
        DB-->>Svc: none
        Svc-->>Ctrl: 404 NOT_FOUND
    else user.email IS NULL
        DB-->>Svc: user (email=null)
        Svc-->>Ctrl: 400 USER_HAS_NO_EMAIL
    else email present
        DB-->>Svc: user (email set)
        Svc->>RL: checkAndIncrement("admin:password-reset-trigger:<id>", 3, 3600)
        alt over limit
            RL-->>Svc: allowed=false
            Svc-->>Ctrl: 429 RATE_LIMITED
        else within limit
            RL-->>Svc: allowed=true
            Svc->>Auth: forgotPassword(user.email)
            Auth->>ResetRedis: SET auth:reset:<email> <token> EX 900
            Auth-->>Svc: {sent:true}
            Svc->>Audit: record(ADMIN_USER_PASSWORD_RESET_TRIGGERED, resourceId=id)
            Svc-->>Ctrl: {sent:true}
            Ctrl-->>Admin: 200 {data:{sent:true}}
        end
    end
```

---

## I. Frontend contract — `apps/admin/app/users/[id]/page.tsx`

Current state (verified live): the `UserDetail` interface declares `id`/`phone`/`displayName`/
`createdAt`/`families` — **no `email` field**, even though `GET /admin/users/:id`'s backend
response (`toPublicUser(user)` spread, `admin.service.ts:131`) already includes `email` today
(it's just not declared in the frontend TS interface or rendered). This is the one small,
additive frontend change needed beyond the button itself.

**Concrete changes, all confined to this one file:**

1. Extend `UserDetail` interface: add `email: string | null;`.
2. Add local state: `const [resetState, setResetState] = useState<"idle" | "sending" | "sent" | "error">("idle");` and `const [resetError, setResetError] = useState<string | null>(null);`.
3. **Placement:** directly below the existing `GIA ĐÌNH (...)` block (after line 72, still
   inside the same `<Card>`), as its own bordered section — matches the existing internal
   section-divider pattern (`borderTop`, `paddingTop`) already used for the families block at
   line 48. This keeps the screen "read-only everywhere else... a small, isolated addition, not
   a redesign," per BA §5.
4. **Conditional rendering on `user.email`:**
   - **`user.email` is non-null:** render a button, label **"Gửi email đặt lại mật khẩu"**.
   - **`user.email` is null:** render the same slot as static, non-interactive explanatory text
     (BA §6's suggested copy): *"Người dùng này đăng ký bằng số điện thoại, không có email để
     gửi liên kết đặt lại mật khẩu."* — not a disabled button (a disabled button invites a
     "why is this greyed out" support question; explanatory text answers it directly, and BA
     explicitly left the exact visual treatment to this step).
5. **Click handler:**
   ```ts
   async function onTriggerReset() {
     if (!confirm(`Gửi email đặt lại mật khẩu cho ${user.displayName ?? user.email}?`)) return;
     setResetState("sending");
     try {
       await adminApiFetch(`/admin/users/${user.id}/trigger-password-reset`, { method: "POST" });
       setResetState("sent");
     } catch (err) {
       setResetState("error");
       setResetError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
     }
   }
   ```
   Native `confirm()`, matching `apps/web/app/family/page.tsx:84`'s exact pattern BA cited (a
   consequential-but-not-destructive action, same treatment as that codebase's other
   confirm-gated actions).
6. **Feedback states:**
   - `resetState === "sent"` → inline success text: *"Đã gửi email đặt lại mật khẩu."* (BA §5
     step 5's exact proposed copy), replacing the button (a second click would need a fresh
     page load/reset of local state — acceptable, matches this app's lack of a Toast component,
     same finding UI/UX already recorded for `accept-invitation`).
   - `resetState === "error"` → renders `resetError` via the existing inline error-text style
     (matches `ErrorState`'s message styling, or a simple inline `<p style={{color:
     "var(--color-status-error)"}}>`). Because `ApiClientError.message` already carries the
     backend's human-readable `message` field, the `USER_HAS_NO_EMAIL` and `RATE_LIMITED` cases
     render distinct, correct copy automatically — **no special-casing by `code` is required in
     the frontend for correctness**, though the screen may optionally branch on
     `err.code === "RATE_LIMITED"` to append `"Thử lại sau ít phút."` for a friendlier retry hint
     (a UI polish detail, not a functional requirement).
   - The no-email static-text branch (step 4) is independent of `resetState` — it is derived
     purely from `user.email`, shown before any click ever happens, satisfying BA's "hidden or
     disabled" requirement as "replaced with explanatory text" (a third valid interpretation BA
     left open, chosen here since it is the most informative for the Admin without adding a new
     visual pattern).

---

## J. Non-functional / extensibility notes

- **No schema migration.** Confirmed by BA §9 and independently re-verified here: this feature
  adds zero columns/tables — reuses `User.email` (already nullable, already indexed unique) and
  the existing `auth:reset:<email>` Redis key shape as-is.
- **Family isolation: N/A**, matches BA §9 — `User` is not family-scoped.
- **Extensibility:** if the Owner later wants Option B/C (temp password / admin-initiated token
  delivery) as a *separate*, later feature, nothing in this design blocks it — `AdminService`
  would gain an additional, differently-named method/route (e.g.
  `POST /admin/users/:id/force-temp-password`), entirely independent of
  `triggerPasswordReset`. This design does not attempt to make that hypothetical easier or
  harder; it simply doesn't foreclose it.
- **Not solved here, restated per BA §6:** a phone/OTP-only user (no `email`, no `passwordHash`)
  has no Admin-initiated recovery path at all under this feature — genuinely out of scope, not
  silently implied as covered by the `USER_HAS_NO_EMAIL` error (that error correctly rejects the
  attempt; it does not offer an alternative, because none exists in this design).

---

## K. New external dependencies / breaking changes

**None.** No new vendor/service/library. `AuthService.forgotPassword` is called completely
unmodified — its signature, behavior, and every downstream effect (Redis key, TTL, "always
`{sent:true}`" anti-enumeration shape) are untouched. `AdminModule` gains one new import
(`AuthModule`, already a stable, exported, non-circular module). No existing route's
request/response contract changes. `AdminController`'s controller-level `@RequireAdminRole
(PLATFORM_VIEWER)` default is unaffected for every other route — only the one new method
carries a stricter, explicit override.

## L. Open items for Owner

None genuinely blocking. BA's two explicitly-flagged "SA to decide" items (§11: exact rate-limit
mechanism, exact route path) are both resolved above (§E, §G) using existing infrastructure and
BA's own proposed path verbatim. The one structural limitation BA already surfaced and locked as
accepted (§6: phone/OTP-only users are unreachable by this feature, by design) is restated in
§J, not reopened — no new Owner decision is needed to proceed to Backend.

**Status:** Documentation only, zero code changed. Per this task's explicit instruction, not
proceeding to Backend/Frontend/Tester — that remains the orchestrating session's call with the
Owner.

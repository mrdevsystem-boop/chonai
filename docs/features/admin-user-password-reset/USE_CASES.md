# USE_CASES.md — `admin-user-password-reset`

**Feature:** Admin-triggered password reset for a regular (consumer) user —
Admin clicks an action on a user's Admin detail screen that fires the
**existing** consumer forgot-password flow on that user's behalf. The Admin
never sees a password or a reset token.

**Status:** BA use-case documentation, Owner decision locked. Not yet designed
(UI/UX), not yet architected (SA), not yet built. This document formalizes
the "new-work half" of Item 2 from `docs/features/admin-content-management-review/REVIEW.md`
(Admin's own account self-service reset — the other half — is already fully
built and needs no further work; see that review's §3.1).

**Owner decision locked in (2026-09-14):** Option A from the review —
**Admin triggers the existing consumer `/auth/forgot-password` flow on the
user's behalf.** The Admin never sees a password or a token; this is purely
"resend/trigger reset link for this user." Options B (force-generate temp
password) and C (Admin-initiated-but-still-channel-delivered token) are
explicitly not chosen and out of scope.

---

## 1. Scope

In scope:
- A new action (button) on the Admin User Detail screen
  (`apps/admin/app/users/[id]/page.tsx`) — proposed label "Gửi email đặt lại
  mật khẩu" (Send password reset email) — visible only when the target user
  has the channel this flow actually requires (see §6, exception flow).
- A new Admin-authenticated backend route that, when called, executes
  **exactly** the same logic `AuthService.forgotPassword(email)` already runs
  for a self-service consumer request (`apps/api/src/auth/auth.service.ts:211-`) —
  generates a reset token, stores it in Redis (`auth:reset:<email>`, same key
  shape, same TTL config `passwordResetTtlSeconds`), and (once a real email
  provider exists) sends the same reset email a user would get by requesting
  it themselves. No new token/email logic is proposed — this feature is a new
  **caller** of existing logic, not new reset logic.
- An audit-log entry for every trigger (§7).

Out of scope:
- The Admin ever seeing, setting, or being shown a password or a raw reset
  token (Option A's defining property — explicitly not Option B/C).
- Any new password-reset mechanism, schema field, or token shape — reuses
  100% of the existing `auth:reset:<email>` Redis-backed flow as-is.
- Any change to the *consumer's own* self-service forgot-password page/flow
  (`apps/web/app/auth/forgot-password/page.tsx` and its backend) — this
  feature only adds a second **caller** of `AuthService.forgotPassword`, from
  the Admin side, alongside the existing consumer-initiated caller.
- Resetting a password for a user who has no email at all (see §6 — this
  flow structurally cannot help that population; flagged, not silently
  worked around).
- Admin accounts' own password reset — already fully built
  (`admin-auth.controller.ts`), untouched by this feature.

## 2. Actors

- **Admin** (role minimum per §7) — initiates the trigger, viewing a specific
  user's detail page.
- **Regular (consumer) user** — the target of the reset; receives the same
  reset-token delivery the existing self-service flow already provides (in
  local dev: Redis-only, no real email provider configured, exactly as today).

## 3. Preconditions

- Admin is authenticated via `AdminAuthGuard`, viewing
  `GET /admin/users/:id`'s detail page for a specific user.
- The target user has a non-null `email` (see §6 — this is a hard
  precondition, not just a recommendation, given how the existing flow is
  built).

## 4. Investigation — what channel does the existing flow actually use?

Read `apps/api/src/auth/auth.controller.ts`, `auth.service.ts`, and the
`User` entity directly to confirm rather than assume:

- `AuthService.forgotPassword(email: string)` (`auth.service.ts:211`) looks
  the user up **by `email` only** (`this.users.findOne({ where: { email } })`)
  — it has no phone/SMS/OTP path at all. This is the AUTH-V1 (email+password)
  flow specifically, added 2026-08-23 "alongside the existing phone/OTP
  endpoints" (`auth.controller.ts`'s own header comment) — it is a distinct
  identity path, not a general "reset this user's credential by any means"
  capability.
- The `User` entity (`user.entity.ts`) has **both** `phone` (nullable) and
  `email` (nullable) — "phone/OTP users have none [email]" per the entity's
  own inline comment on the `email` column. This confirms a real, structural
  population gap: **a phone/OTP-registered user has no email at all**, so
  this Admin-triggered flow **cannot reach them by construction** — not a
  hypothetical edge case, but an expected, common state for any user who
  registered via the phone/OTP path rather than AUTH-V1 email+password.
- Separately: a phone/OTP-only user also has no `passwordHash` set in the
  first place (OTP login doesn't use a password), so "resetting their
  password" is not just undeliverable but conceptually inapplicable — there
  is no password to reset for that account type. This is worth stating
  plainly to avoid the Admin UI implying a capability that cannot exist for
  that user segment.

**Conclusion, stated plainly rather than worked around:** this feature, as
specified by the Owner's chosen Option A, only ever applies to users who
registered through the AUTH-V1 email+password path. A phone/OTP-only user
cannot be targeted by this flow at all, by the existing system's own design —
not a bug in this feature, but an inherent scope boundary inherited from
which identity path the underlying `forgotPassword` logic serves.

## 5. Main flow

**UC-ADMINPWRESET-01 — Admin triggers a password reset for a user**
1. Admin opens a user's detail page (`/users/[id]` in Admin).
2. If the user has a non-null `email` (see §6), the Admin sees a "Gửi email
   đặt lại mật khẩu" button/action.
3. Admin clicks it (with a confirm step — native `confirm()`, matching this
   codebase's existing destructive/consequential-action pattern, e.g.
   `docs/design.md`'s accept-invitation decline flow).
4. Backend (new route, e.g. `POST /admin/users/:id/trigger-password-reset`)
   loads the user, confirms `email` is non-null, calls the **existing**
   `AuthService.forgotPassword(user.email)` unchanged, writes an audit-log
   entry (§7), and returns a generic success response — the same
   "always `{sent: true}`, whether or not registered" shape the existing
   endpoint already uses, though for this Admin-initiated case the user's
   existence/email is already known (the Admin is looking at their profile),
   so the account-enumeration protection reasoning that drives that generic
   response for the *public* endpoint doesn't independently apply here — no
   change to `forgotPassword` itself either way.
5. Admin sees a confirmation ("Đã gửi email đặt lại mật khẩu.").
6. The user receives the reset email/token exactly as if they had requested
   it themselves — no new delivery mechanism.

**Acceptance criteria:**
- AC1: The Admin's session/response never contains the reset token or the
  user's new password at any point — verified by inspecting the new
  endpoint's response shape (should mirror `{sent: true}`, nothing else).
- AC2: Calling this endpoint for a user with `email = null` is rejected
  (see §6) rather than silently no-op'ing or erroring unhelpfully.
- AC3: A successful trigger produces exactly one audit-log row (§7).
- AC4: The underlying Redis key/TTL/token-generation logic is 100% reused
  from `AuthService.forgotPassword` — no duplicate implementation.

## 6. Exception flow — user has no email

- **Trigger:** Admin views a user whose `email` column is `null` (a
  phone/OTP-registered user, per §4).
- **Handling:** The "Gửi email đặt lại mật khẩu" action is either hidden
  entirely or shown disabled with explanatory copy (UI/UX's call — this doc
  specifies the *behavior*, not the exact visual treatment) — e.g. "Người
  dùng này đăng ký bằng số điện thoại, không có email để gửi liên kết đặt
  lại mật khẩu" (This user registered by phone number; there is no email to
  send a reset link to).
- **Backend enforcement, not just a UI nicety:** the new endpoint itself must
  reject a request for a user with `email = null` (e.g. 400/422 with a clear
  error), not rely solely on the button being hidden — the standing
  discipline in this codebase is that the API is the actual authorization/
  validation boundary, the UI hiding a button is a convenience, not a
  control (matches how every other guard in this app is enforced
  server-side first).
- **Not solved by this feature, stated plainly:** there is currently no
  Admin-initiated way to help a phone/OTP-only user regain access to their
  account if they're otherwise locked out (no password exists for that
  identity path in the first place, so "reset" doesn't apply the same way).
  If the Owner wants Admin support tooling for that population, it would be
  a structurally different feature (likely something in the OTP domain, not
  password reset) — explicitly out of scope here, not silently implied as
  covered.

## 7. Authorization rules

- Requires `AdminAuthGuard` + `RequireAdminRole`. **Proposed minimum role:
  `PLATFORM_SUPPORT`** — deliberately lower than Feature A's proposed
  `PLATFORM_ADMIN` minimum, because this is exactly the kind of
  operational/help-desk action the `PLATFORM_SUPPORT` tier's name already
  implies ("a real support/system-administration capability," per C15's own
  approval text anticipating this tier would eventually back a real
  mutation) — unlike Feature A's content-authoring capability, which affects
  what every product user sees by default and warrants the stricter tier.
  This is a **proposed technical default for SA/Owner confirmation**, same
  caveat as Feature A §7 — no canonical doc specifies a role minimum for a
  capability that didn't exist before this feature.
- **This is the SECOND exception to Admin's read-only posture** (separate
  from Feature A's `AiSuggestedPrompt` exception) — and it is scoped
  **narrowly**: the Admin is not directly mutating a user's `passwordHash`
  (unlike Option B, explicitly not chosen) or even generating/handling a
  token (unlike Option C, also not chosen). The only thing the Admin's
  action actually does is **call the exact same trigger a user could already
  call on themselves** — the mutation surface added to the Users resource is
  "an email got queued," not "a credential got changed." This narrower
  framing should be reflected in how SA scopes the implementation (e.g. this
  does not need `UsersService`/`AdminService`'s read-only class comment
  rewritten to say Users are no longer read-only in general — only that this
  one specific, narrow trigger exists).
- **Audit logging is mandatory**, per this project's standing convention
  that every Admin mutation gets an audit-log row (`FINAL_AI_CODING_HANDOFF.md`
  §32, `admin.service.ts`'s own pattern for every existing `*_VIEW` action).
  Proposed shape, matching `AuditService.record(...)`'s existing signature
  exactly as used throughout `admin.service.ts`:
  ```
  actorUserId: <admin's adminUserId>
  actorType: "ADMIN"
  action: "ADMIN_USER_PASSWORD_RESET_TRIGGERED"
  resourceType: "user"
  resourceId: <target user's id>
  requestId / ipAddress / userAgent: from the request context, same as every existing call
  ```
  This is the **second** ever non-`*_VIEW` admin audit action (after Feature
  A's CRUD actions) — same significance noted there applies here.

## 8. Rate-limiting consideration

**Should an Admin be able to spam this for one user?** No — repeatedly
triggering a password-reset email at a user is a real nuisance/abuse vector
even when initiated by a trusted Admin (compromised Admin session, fat-finger
repeated clicks, or a genuinely malicious insider). A rate limit is
warranted.

**Proposed technical default**, modeled on this codebase's existing
per-purpose rate-limit precedents (`configuration.ts`: `loginRateLimit` = 5,
`otpRateLimit.requestLimit` = 3, `aiRateLimit` = 20/hour) rather than reusing
the generic `mutationRateLimit` (60/60s), which is far too permissive for an
action that emails someone:

- **Proposed: 3 triggers per target user per hour**, regardless of which
  Admin triggers them (scoped to the *target user*, not the acting Admin —
  the harm is "this user gets spammed," which doesn't diminish if a
  different Admin does the spamming). Mirrors `otpRateLimit.requestLimit`'s
  exact value (3) as the closest existing precedent for "an action that
  sends something to a user and shouldn't be repeatable in a tight loop."
- Config-only, env-driven (e.g. `ADMIN_PASSWORD_RESET_TRIGGER_LIMIT` /
  `..._WINDOW_SECONDS`), same pattern as every other rate limit in
  `configuration.ts` — not a canonical/product decision, a delegated
  technical default per Appendix F, explicitly labeled as such here for SA
  to confirm or adjust.

## 9. Non-functional requirements

- Family isolation: N/A — this action targets a `User` directly, not scoped
  to a family.
- VI-only copy: the button label, confirm dialog, and success/error messages
  must be Vietnamese-only, matching every other Admin UI string in this
  codebase (e.g. `settings/change-password/page.tsx`'s existing Vietnamese
  copy).
- No new schema migration is required — this feature adds a new route/audit
  action only; it reuses `User.email`, `passwordResetTtlSeconds`, and the
  existing `auth:reset:<email>` Redis key shape as-is.

## 10. Explicit out-of-scope list

1. Option B (Admin force-generates a temp password) and Option C
   (Admin-initiated but still channel-delivered token) — not chosen, not
   built.
2. Any capability for the population of users with no `email` (§6) — a
   structurally different problem, not solved here.
3. Any change to the consumer-facing forgot-password/reset-password pages or
   their backend logic — reused as-is, not modified.
4. Admin's own account password reset — already built, untouched.
5. Any general reopening of C16 for Users beyond this one narrow, specifically
   scoped trigger action (§7).

## 11. Open items for SA (not resolved here, non-blocking to this doc)

- Exact new route path/method (`POST /admin/users/:id/trigger-password-reset`
  proposed, not finalized).
- Whether the rate-limit counter (§8) should be implemented via the same
  Redis-backed mechanism `OtpRateLimitGuard`-equivalent logic already uses,
  or a new lightweight guard — SA's call, no new infrastructure should be
  needed either way.
- Exact button placement/visual treatment on `users/[id]/page.tsx` (UI/UX's
  call — this doc specifies only that it must be conditionally
  visible/enabled based on `email` non-null, per §6).

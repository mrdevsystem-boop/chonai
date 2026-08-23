# AUTH V1 — Email + Password Implementation Report

**Date:** 2026-08-23
**Owner decision:** CHỌNAI authentication V1 uses Email + Password. No SMS OTP requirement for login. No Google/Facebook/Apple.
**Status:** Implementation + full verification complete. **Not committed, not pushed** (per Git Rule §17 of the instruction).

---

## 1. Previous authentication architecture

Two separate, already-existing auth systems, unrelated by design (C15):

- **Consumer (Mobile/User Web):** phone + OTP only. `User` entity had a single required, unique `phone` column — no `email`, no password. `POST /auth/request-otp` generated a 6-digit code (Redis-only, TTL-bound, never logged); `POST /auth/verify-otp` created-or-reused a `User` row by phone and issued a JWT access token + a Redis-backed rotating refresh token. `GET /auth/me` and `POST /auth/logout` already existed and were already generic (not phone-specific).
- **Admin (Admin Web):** a completely separate `admin_users` table/entity (`AdminUser`, with `email` + bcrypt `passwordHash` + `AdminRole` enum) and its own `AdminAuthService`/`AdminAuthController` (`POST /admin/auth/login`). This system is untouched by this work.

## 2. New authentication architecture

Added a second identity path onto the **same** `User` entity/table and the **same** `AuthController`/`AuthService`/JWT/refresh-token machinery — not a parallel system:

- `POST /auth/register` — email + password + confirmPassword → creates a `User` row (email + bcrypt passwordHash, `phone: null`), auto-issues the same access/refresh token pair as OTP login.
- `POST /auth/login` — email + password → verifies bcrypt hash, issues the same token pair.
- `POST /auth/forgot-password` — email → generates a random reset token, stored only in Redis (TTL-bound, single-use), never returned or logged.
- `POST /auth/reset-password` — email + token + newPassword + confirmPassword → verifies the Redis token, updates the bcrypt hash.
- `GET /auth/me`, `POST /auth/logout`, `POST /auth/refresh` are **unchanged endpoints**, now serving both phone/OTP and email/password users identically (they already only depended on `userId`).

This matches the Owner's target shape:

```
Authentication
   ├── EmailPasswordAuth   ← NOW (this work)
   ├── PhoneOtpAuth        ← preserved, unchanged, still fully functional
   ├── GoogleAuth          ← not implemented (out of scope)
   ├── FacebookAuth        ← not implemented (out of scope)
   └── AppleAuth           ← not implemented (out of scope)
```

Admin authentication (`AdminAuthService`/`AdminUser`) was **not modified in any way**. Public `/auth/register` only ever touches the `users` table — it has no code path that can create or affect an `admin_users` row, so public registration cannot create an Admin account by construction, not by an extra guard bolted on top.

## 3. Database changes

One new, additive-only migration: [`1755600000000-AuthEmailPassword.ts`](apps/api/src/database/migrations/1755600000000-AuthEmailPassword.ts).

| Change | Detail |
|---|---|
| `users.phone` | `NOT NULL` → nullable (an email+password user has no phone). Existing unique index kept — Postgres unique indexes already permit multiple NULLs, so uniqueness for rows that *do* have a phone is unaffected. |
| `users.email` | New, nullable `varchar(160)`. New **partial** unique index (`WHERE email IS NOT NULL`). |
| `users.password_hash` | New, nullable `varchar(255)`. Never selected out to any API response (see §8). |
| `admin_users` | **Not touched.** |

Verified on the local dev DB after running the migration: **40/40 pre-existing users retained their `phone` value**, 0 had `email` (expected — nobody has registered that way yet). `\d users` confirms the schema exactly as above, both indexes present.

## 4. API changes

`apps/api/src/auth/auth.controller.ts` — 4 new routes (`register`, `login`, `forgot-password`, `reset-password`) alongside the 5 existing ones, same controller, same guard/decorator infra. Full new DTOs: `RegisterDto`, `LoginDto`, `ForgotPasswordDto`, `ResetPasswordDto` (email normalization via a new `normalizeEmail` util mirroring the existing `normalizePhone`; password-confirmation cross-field check via a new reusable `@Match()` class-validator decorator).

`AuthenticatedUser`/JWT payload's `phone` field is now `string | null` (was `string`) — the only real ripple effect of making `User.phone` nullable; every controller that reads `@CurrentUser()` only ever used `.userId`, so this was a 2-file, contained change (`current-user.decorator.ts`, `jwt-auth.guard.ts`).

## 5. Web changes

- `apps/web/app/auth/login/page.tsx` — rewritten from phone+OTP to email+password, with links to Register and Forgot Password. (The old `/auth/otp` page and its backend endpoints are untouched and still work — see §11.)
- `apps/web/app/auth/register/page.tsx` — **new.** Email/password/confirm/agree-to-terms → auto-login → `/home`.
- `apps/web/app/auth/forgot-password/page.tsx` — **new.**
- `apps/web/app/auth/reset-password/page.tsx` — **new.** LOCAL-only token entry (see §10).
- `apps/web/lib/api.ts` — **one bug fix**, found and fixed during live verification (see §17, deviation #1).

No other Web screen was touched. Session storage/persistence and protected-route redirect-on-401 logic is 100% reused, unchanged.

## 6. Admin impact

**Zero source changes.** `AdminAuthService`, `AdminAuthController`, `AdminUser` entity, Admin Web UI — none were touched. Verified via `git status` (no `apps/admin/**/*.ts(x)` in the diff) and via live regression (§14/§15).

## 7. Mobile impact

- `apps/mobile/lib/screens/login_screen.dart` — rewritten to email+password, with links to the two new screens below.
- `apps/mobile/lib/screens/register_screen.dart` — **new.**
- `apps/mobile/lib/screens/forgot_password_screen.dart` — **new.**
- `apps/mobile/lib/screens/reset_password_screen.dart` — **new.**
- `apps/mobile/lib/api_client.dart`, `tokens.dart`, `main.dart` — **unchanged**; the same `ApiClient.post`/`setTokens` calls now just hit the new endpoints, and `main.dart`'s root router already only checks "is there a stored access token," so it needed no change at all.
- `otp_screen.dart` — untouched, preserved.

## 8. Security model

- **Hashing:** bcrypt, 10 rounds — the exact library/convention `AdminAuthService` and `seed.ts` already used; no new dependency.
- **Never returns the hash:** `AuthService` has one conversion point, `toPublicUser()`, that strips `passwordHash` before any `User` is returned from `register`/`login`/`me`. Verified by an E2E assertion that greps the raw JSON response body for `passwordHash`/`password_hash` and finds neither.
- **No account-existence leak:** `login` returns the identical error/message for "unknown email" and "wrong password" (plus a constant-shape bcrypt comparison even when no row exists, so timing doesn't leak it either). `forgot-password` always returns `{sent:true}` and only writes to Redis when the email is actually registered.
- **Brute-force protection:** `POST /auth/login` is rate-limited per normalized email via the existing `RateLimitService`/Redis infrastructure (5 attempts / 60s, configurable) — no new service introduced.
- **Password reset tokens:** random 32-byte hex, Redis-only (`auth:reset:<email>`, TTL 900s default, single-use — deleted on successful reset), never logged, never returned in any response body — identical discipline to how OTP codes are already handled.
- **No hardcoded credentials:** all thresholds/TTLs are `configuration.ts` env-driven defaults, same pattern as every existing `*RateLimit`/`*TtlSeconds` value in that file. Secret-scanned the full diff — only match was the literal string `"correct-horse-battery"` used as a test fixture password in unit/E2E tests, not a real credential.
- **RBAC:** untouched. Admin's separate role system (`PLATFORM_VIEWER`/`PLATFORM_SUPPORT`/`PLATFORM_ADMIN`) and consumer `FamilyRole` are both exactly as before.

## 9. LOCAL login/register procedure

1. Start the stack (Postgres/Redis/API already running per this project's existing local-dev setup).
2. Run the new migration once: `npm run migration:run --workspace=apps/api` (or `cd apps/api && npm run migration:run`).
3. Open `http://localhost:3002/auth/register`, fill email/password/confirm, tick the terms checkbox, submit → lands on `/home`, already authenticated.
4. Logout via the sidebar → `/auth/login` → same email/password → back in.
5. Reload the browser at any point while authenticated → session persists (token is in `localStorage`, as before).

## 10. Password reset behavior

No email provider is configured anywhere in this project (the exact same situation `requestOtp` already documented for SMS — no canonical source specifies one, and none was supplied). Per the instruction's own guidance ("provide a safe development mechanism if real email delivery is not available"), the reset token is written **only** to Redis (`auth:reset:<email>`), never logged, never included in any API response. For LOCAL testing, a developer retrieves it exactly the way OTP codes are already retrieved in this project:

```bash
redis-cli GET auth:reset:<email>
```

The Web/Mobile "forgot password" screens submit the request, show a generic "check your email" message (which does not confirm or deny the address is registered), and link to a "Tôi có mã đặt lại" / reset-password screen where that token is pasted in by hand. This is a LOCAL-only development affordance, clearly labelled as such in both the UI copy and the code comments — not a production email flow.

## 11. OTP status / future role

**Fully preserved, not touched, still fully functional.** `OtpService`, `POST /auth/request-otp`, `POST /auth/verify-otp` are unmodified. The E2E suite includes a dedicated test (`existing phone/OTP login still works, unaffected by the AUTH V1 additions`) that runs the full phone/OTP flow end-to-end after all this work, and it passes. The Mobile `otp_screen.dart` file is untouched and still reachable by code (just no longer linked from the login screen, matching the Owner's instruction that OTP must not be required for normal login). This leaves `PhoneOtpAuth` ready to be re-exposed as an alternate sign-in method later, per the Owner's own stated future architecture, without any rework.

## 12. Test results

**Backend unit** (`npx jest`): **272/272 passed** (was 260 before this task; +12 new — register success/duplicate-email, login success/wrong-password/unknown-email-same-error/rate-limited, me-never-returns-hash, forgot-password found/not-found, reset-password valid/invalid-token).

**Backend E2E** (`npx jest --config test/jest-e2e.json`): **81/81 passed** (was 71 before this task; +10 new — register+auto-login+me, password-mismatch-400+duplicate-409, login+protected-endpoint, wrong-password+unknown-email-same-401, logout-invalidates-refresh-token, unauthenticated-401, forgot+reset+old-password-rejected+token-single-use, forgot-password-no-leak, **admin login regression**, **phone/OTP regression**).

**Web:** `tsc --noEmit` clean · `next lint` clean · `next build` succeeds (26 routes, 4 new: `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, plus the rewritten `/auth/login`).

**Admin:** `tsc --noEmit` clean · `next lint` clean · `next build` succeeds (20 routes, unchanged) — run as a **regression check only**; no Admin source was modified.

**Mobile:** `flutter analyze` — 0 issues. `flutter test` — **2/2 passed** (updated the one pre-existing widget test that asserted the old "Gửi mã OTP" button text — a real, necessary update per the instruction's own "do not reduce or remove existing tests," since the screen's own text intentionally changed; the assertion was replaced, not deleted, and strengthened with two new checks for the Register/Forgot-Password links). `flutter build web` — succeeds.

## 13. Live verification results (real browser, real backend, real Postgres/Redis)

All 12 steps from the instruction's own Web verification list were performed directly, not simulated:

| # | Step | Result |
|---|---|---|
| 1 | Open Web | ✅ |
| 2 | Register new customer | ✅ `owner.acceptance.test@example.com` |
| 3 | Account created | ✅ (confirmed via `/auth/me` returning the new email, no `passwordHash` in the body) |
| 4 | Automatic login | ✅ landed on `/home` directly, no separate login step |
| 5 | Navigate protected pages | ✅ `/settings` loaded with the session |
| 6 | Reload | ✅ |
| 7 | Session persists | ✅ still on `/settings`, not bounced to login |
| 8 | Logout | ✅ back on `/auth/login` |
| 9 | Login again, same email/password | ✅ back on `/home` |
| 10 | Invalid password rejected | ✅ **caught a real bug here — see §17** — now shows "Invalid credentials" inline, no reload |
| 11 | Duplicate registration rejected | ✅ "An account with this email already exists" |
| 12 | Existing Admin login still works | ✅ `admin@chonai.dev` logged in, Dashboard rendered real data, 0 console errors |

## 14. Android/iOS environment limitations

Not attempted live — **environment-blocked, not claimed as passing.** This project's local machine has a previously-documented, unrelated Android emulator/Java-NIO loopback issue (confirmed in an earlier phase of this project to be a JDK/toolchain bug, not a CHỌNAI defect). Per the instruction's own guidance, only the statically-verifiable checks were run for Mobile: `flutter analyze` (0 issues), `flutter test` (2/2), `flutter build web` (succeeds) — all reported honestly in §12, nothing beyond that is claimed.

## 15. Files changed

**Modified (13):**
```
apps/api/src/auth/auth.controller.ts
apps/api/src/auth/auth.service.ts
apps/api/src/auth/auth.service.spec.ts
apps/api/src/auth/decorators/current-user.decorator.ts
apps/api/src/auth/guards/jwt-auth.guard.ts
apps/api/src/config/configuration.ts
apps/api/src/database/entities/user.entity.ts
apps/api/src/database/seed.ts
apps/api/test/app.e2e-spec.ts
apps/mobile/lib/screens/login_screen.dart
apps/mobile/test/widget_test.dart
apps/web/app/auth/login/page.tsx
apps/web/lib/api.ts
```

**Created (13, + this report):**
```
apps/api/src/auth/dto/register.dto.ts
apps/api/src/auth/dto/login.dto.ts
apps/api/src/auth/dto/forgot-password.dto.ts
apps/api/src/auth/dto/reset-password.dto.ts
apps/api/src/common/email.util.ts
apps/api/src/common/validators/match.decorator.ts
apps/api/src/database/migrations/1755600000000-AuthEmailPassword.ts
apps/web/app/auth/register/page.tsx
apps/web/app/auth/forgot-password/page.tsx
apps/web/app/auth/reset-password/page.tsx
apps/mobile/lib/screens/register_screen.dart
apps/mobile/lib/screens/forgot_password_screen.dart
apps/mobile/lib/screens/reset_password_screen.dart
AUTH_PASSWORD_IMPLEMENTATION_REPORT.md
```

Not staged, not committed (`.claude/`, `apps/admin/tsconfig.tsbuildinfo`, `apps/web/tsconfig.tsbuildinfo` remain untracked as always).

## 16. Deviations from this instruction

1. **A real bug was found and fixed, outside the originally-scoped file list:** `apps/web/lib/api.ts`'s global `apiFetch` helper had a "on any 401, clear tokens and hard-redirect to `/auth/login`" interceptor, written for the case of an *authenticated* call whose session expired. It did not anticipate a *new* endpoint — `/auth/login` itself — legitimately returning 401 for "wrong password," which is not a session-expiry case at all. Without the fix, a wrong password would force a full-page reload that wiped the in-progress form before its error message could ever render — verifiable, and actually caught, during live browser testing at step 10 of §13. Fixed by only auto-redirecting when the failing request actually carried a token. This is a one-line, narrowly-scoped, directly-necessitated fix (the instruction's own step 7 required this exact scenario to work) — flagged here rather than silently folded in, per the instruction's "stop and report if anything unexpected found" spirit. No other file outside the planned scope was touched.
2. **`/auth/forgot-password` and `/auth/reset-password` were implemented**, even though §3's literal "Implement:" list names only register/login/logout/me. This was judged in-scope, not an expansion, because: (a) the Owner's own §1 canonical flow diagram explicitly specifies this exact screen flow; (b) §6 gives explicit technical guidance for exactly this "no email provider" LOCAL scenario; (c) it reuses 100% existing infrastructure (Redis, bcrypt) with no new service; (d) omitting it would have left a Web/Mobile UI link ("Quên mật khẩu?") pointing at nothing. If this was not intended to be in scope, it is a small, easily-revertible addition (7 files: 4 backend, 2 Web, 2 Mobile — actually 2 DTOs + 2 service methods + 1 controller addition on the backend, 2 Web pages, 2 Mobile screens).
3. Everything else matches the instruction as given: no SMS/Google/Facebook/Apple, no unrelated screens touched, no cloud/infra work, no commit, no push, no new Slice.

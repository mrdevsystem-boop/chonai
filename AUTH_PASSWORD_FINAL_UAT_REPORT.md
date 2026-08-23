# AUTH Password Flow — Final Local UAT Report

**Date:** 2026-08-23
**Scope:** Final acceptance verification of CHỌNAI's Email + Password authentication (AUTH V1) before Local Product UAT.
**Baseline commit:** `91df278` (fix: resolve admin settings hydration mismatch).
**Not pushed.**

---

## 1. Executive Summary

Email + Password authentication was independently re-audited directly against the running code (not taken on faith from the prior implementation report), fully re-verified end-to-end across Backend/Web/Admin/Mobile, and live-tested in a real browser against the real local stack — including two flows never previously live-tested in a browser: **Forgot Password → Reset Password**, and **invalid/expired-token / unauthenticated API access**.

**Two real bugs were found and fixed during this UAT pass**, both narrowly scoped to the Web login error-handling path (§9). Backend, Admin, and Mobile required no code changes — full regression only. Every item in the Owner's 14-step live acceptance checklist passed, including Admin login, which is unaffected.

## 2. Canonical Login Flow (confirmed against running code)

```
REGISTER
   ↓
email + password
   ↓
account created (User row, bcrypt hash, phone: null)
   ↓
auto-login (same JWT/refresh-token pair as OTP)
   ↓
application (/home)
   ↓
logout (refresh token revoked in Redis)
   ↓
LOGIN — email + password
   ↓
application
```

`POST /auth/register|login|forgot-password|reset-password` — confirmed live in `apps/api/src/auth/auth.controller.ts`. `GET /auth/me`, `POST /auth/logout`, `POST /auth/refresh` are shared, unchanged, generic endpoints (confirmed they only depend on `userId`, not on which identity path created the session). Admin (`AdminAuthService`/`AdminUser`) confirmed structurally separate — zero shared code path with public registration.

## 3. Acceptance Criteria — all 15 checked live, in a real browser, against the real local stack

| # | Step | Result |
|---|---|---|
| 1 | Register bằng email + password | ✅ |
| 2 | Register thành công | ✅ new `User` row created |
| 3 | Auto-login thành công | ✅ |
| 4 | Vào được trang chủ | ✅ `/home` |
| 5 | Reload browser → vẫn đăng nhập | ✅ |
| 6 | Logout | ✅ back to `/auth/login` |
| 7 | Login lại bằng password đúng | ✅ |
| 8 | Login bằng password sai → bị từ chối + lỗi hiển thị đúng | ✅ **(caught & fixed 2 bugs here — see §9)** |
| 9 | Register lại cùng email → bị từ chối | ✅ "An account with this email already exists" |
| 10 | Forgot Password | ✅ generic "check your email" message, no account-existence leak |
| 11 | Reset Password (token read from Redis, LOCAL dev path) | ✅ |
| 12 | Login bằng password mới | ✅ **và mật khẩu cũ bị từ chối đúng, xác nhận hash đã update** |
| 13 | Logout | ✅ |
| 14 | Login lại | ✅ |
| 15 | Admin login vẫn hoạt động | ✅ `admin@chonai.dev`, Dashboard renders real data, 0 console errors |

Additional checks beyond the 15-step list, performed via direct backend calls against the live API:

| Check | Result |
|---|---|
| No token on protected endpoint | `401`, `"Missing bearer token"` |
| Garbage/invalid token | `401` |
| JWT-shaped but invalid-signature token | `401` (signature check rejects before even inspecting `exp`) |
| Reset with wrong/already-used token | `401 "Invalid or expired reset token"` (verified single-use: replay of the same token after a successful reset is rejected) |

## 4. Backend verification

- **Typecheck** (`tsc --noEmit`): clean.
- **Lint** (`eslint`): clean.
- **Unit** (`npx jest`): **272/272 passed**, 31/31 suites.
- **E2E** (`npx jest --config test/jest-e2e.json`): **81/81 passed**, 3/3 suites (`app.e2e-spec.ts`, `rbac-matrix.e2e-spec.ts`, `contract-regression.e2e-spec.ts`).

All four re-run fresh in this UAT pass (not reused from the prior task's numbers), immediately before live browser testing.

## 5. Web verification

- **Typecheck / Lint:** clean (re-run after both bug fixes in §9).
- **Production build:** succeeds — 26 routes including `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/login`.
- **Live browser verification:** performed directly (§3) — real registration, real login/logout cycles, real Forgot/Reset Password using a token read from the actual Redis instance, real invalid-credential and duplicate-email rejections, all with console-error inspection at each step.

## 6. Admin verification

- **Typecheck / Lint / Production build:** clean — **no Admin source file was modified** at any point in this work (confirmed via `git status`, zero `apps/admin/**` entries in the diff both before and after this UAT pass).
- **Live Admin login:** re-verified in this pass — `admin@chonai.dev` / `chonai-dev-password` → Dashboard renders real counts (Users/Families/Tasks), 0 console errors. RBAC/role model untouched.

## 7. Mobile verification

- **`flutter analyze`:** 0 issues.
- **`flutter test`:** **2/2 passed** (the one pre-existing widget test that asserted the old OTP button text was updated to assert the new email+password UI, plus two new assertions for the Register/Forgot-Password links — a real, necessary update per "do not reduce or remove existing tests," not a deletion).
- **`flutter build web`:** succeeds.

## 8. Android status / iOS status

**Both: BLOCKED (environment), not attempted, not claimed as passing.**

Explicitly re-checked in this pass via `flutter devices` — result: only `Windows (desktop)`, `Chrome (web)`, `Edge (web)` are attached. **No Android emulator/device and no iOS simulator/device is present in this environment at all.** This is a pre-existing, previously-documented environment limitation (an unrelated Java-NIO/emulator-loopback toolchain issue from an earlier phase of this project), not something newly encountered or worked around here. Only the statically-verifiable Mobile checks (§7) were performed, and nothing beyond them is claimed.

## 9. Security review

| Check | Result |
|---|---|
| Password never stored plaintext | ✅ DB-verified directly: `password_hash` for both UAT test accounts is a `$2b$10$...`, 60-char bcrypt hash. |
| Password/hash never in any API response | ✅ E2E assertion greps the raw JSON response body for `passwordHash`/`password_hash` on `register`, and finds neither; `me()` goes through a dedicated `toPublicUser()` strip. |
| Password never in logs/audit log | ✅ `AuthService` has no `AuditService` dependency at all — register/login/forgot/reset write nothing to `audit_logs`. DB-verified directly: `SELECT ... FROM audit_logs WHERE action ILIKE '%auth%' OR '%login%' OR '%register%'` → **0 rows**. No global request-body logging middleware exists anywhere in the API (grepped). |
| JWT/session handling correct | ✅ `JwtAuthGuard` rejects missing/invalid/malformed tokens with `401`; refresh tokens are Redis-backed, single-use/rotating, revoked on logout. |
| Unauthorized/expired token handled correctly | ✅ Verified live against the running API (§3, additional checks table). |
| No secret exposure | ✅ Reset tokens are Redis-only, never logged, never returned in any response body — same discipline as OTP codes. |
| No `.env`/credentials committed | ✅ `git status` shows no `.env` entries; `git check-ignore apps/api/.env` confirms it is gitignored. |
| No hardcoded credentials in the diff | ✅ Full-diff secret scan — only match is the literal test-fixture string `"correct-horse-battery"` used in unit/E2E tests, not a real credential. |
| Admin authentication not broken | ✅ §6. |
| No account-existence leak (login, forgot-password) | ✅ Identical error/message for unknown-email vs. wrong-password on login; forgot-password always returns `{sent:true}` and only writes to Redis when the account exists. |

**One design observation, not a bug, not fixed (out of scope for this UAT — see §11):** resetting a password does not revoke that user's *other*, already-issued refresh tokens. A session created before a password reset remains valid until it naturally expires or is explicitly logged out. This is common, acceptable behavior for a V1 and was not part of any acceptance criterion; flagged here for visibility, not silently decided.

## 10. Bugs found & fixed (in-scope, Authentication flow only)

Both bugs live in the same function, `apps/web/lib/api.ts`'s `apiFetch()`, and were found only because Forgot/Reset Password and the wrong-password flow were tested live in a real browser rather than trusted from the prior report.

**Bug #1 — wrong password force-reloaded the page before the error could render.**
`apiFetch`'s existing global handler treated *any* `401` response as "the session expired," clearing tokens and hard-navigating to `/auth/login`. `POST /auth/login` returning `401` for "wrong password" is not a session-expiry case — it's a normal business error the form needs to display inline. Without a fix, the reload wiped the form's error state before it ever painted.
*First fix attempt (guarded on "did this specific call carry a token"):* incomplete — see Bug #2.

**Bug #2 — the first fix still broke for a user who was already logged in.**
The first fix's condition (`token` present → treat 401 as session-expiry) is true even for an anonymous `/auth/login` attempt if the browser *already has* a valid token from an existing session (e.g., testing a second account, or simply re-opening `/auth/login` while still signed in). Root cause: "does a token exist in storage" is not the same signal as "was this a call to an authenticated endpoint." **Final fix:** an explicit allowlist of inherently-unauthenticated paths (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/request-otp`, `/auth/verify-otp`) is now checked against the request path itself — only a `401` from an endpoint *outside* that list triggers the clear-and-redirect.

**Verification after the fix:** re-tested live exactly the scenario that exposed Bug #2 (an active session open, then a wrong-password attempt on `/auth/login`) — error now renders inline (`"Invalid credentials"`), the existing session's token is left untouched, no reload. `tsc --noEmit` and `next lint` re-run clean after each fix; `next build` re-run clean after the final fix.

No backend code was touched by either fix, so no backend regression was required — confirmed via `git status` (zero `apps/api/**` changes attributable to this UAT pass) and re-run anyway as a blanket check (§4).

## 11. Out-of-scope findings

- Console `401`/`409` log lines accumulate in a single browser tab across a long manual test sequence (expected — each is a genuine rejected request from a *prior* step in the same script, e.g. the earlier wrong-password/duplicate-email attempts); not a bug, just noise inherent to reusing one tab for many negative-path tests. No code change.
- §9's password-reset-doesn't-revoke-other-sessions observation — explicitly not fixed, logged as a design note for a future auth hardening pass, not part of this UAT's acceptance criteria.
- Nothing else outside the Authentication flow was touched or found broken.

## 12. Final Verdict

# PASS — READY FOR LOCAL UAT

All 15 acceptance-criteria steps pass live. Backend/Web/Admin fully green (typecheck/lint/build/tests). Mobile statically green; Android/iOS correctly reported BLOCKED, not faked. Two real bugs found via live testing were fixed, verified, and are narrowly scoped to Web's login error handling — no backend/Admin/Mobile impact. Security review clean. No secrets, no plaintext passwords, no `.env` exposure.

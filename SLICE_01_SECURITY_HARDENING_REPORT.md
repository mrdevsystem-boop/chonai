# Slice 01 — Security Hardening Report

**Status:** Patch complete, verified live. Scope strictly limited to the 3 items identified in the Slice 01 acceptance audit (OTP logging, OTP rate limiting, security headers/CORS) plus their required tests. **No Slice 02 domain (Calendar, Checklist, Shopping, Deal Radar, Business, AI Memory) was implemented. No approved API/DB contract was changed — only a new error case (`429 RATE_LIMITED`) was added to two existing endpoints; their success-path request/response shapes are unchanged. No cloud provider was chosen. No design files or `docs/CHONAI_CODING_PACK/` files were touched.**

---

## 1. Changes made

### 1.1 OTP logging — removed
`auth.service.ts`'s `requestOtp` no longer logs the OTP code anywhere (it previously did `console.log(\`[dev-only] OTP for ${phone}: ${code}\`)`). The code is written **only** to Redis by `OtpService` (key `auth:otp:<phone>`, TTL-bound), which is not a log — it's the same store used to verify the code. A repo-wide grep for `OTP` confirmed this was the only location that ever logged the raw value; no replacement secret-bearing log was introduced.

**Local dev flow without logging the secret:** a developer can read the code themselves via `redis-cli GET auth:otp:<phone>` (inspecting the app's own datastore, not the app logging a secret). Automated tests do the equivalent via the Redis client directly (see §4).

### 1.2 OTP rate limiting — implemented
New `RateLimitService` (`apps/api/src/common/rate-limit.service.ts`): a generic Redis fixed-window counter (`INCR` then `EXPIRE` on the first hit in a window). Applied to both `POST /auth/request-otp` and `POST /auth/verify-otp` in `AuthService`, keyed per phone number. Exceeding the limit throws a new `TooManyRequestsException` → HTTP `429`, body `{ error: { code: "RATE_LIMITED", message, requestId } }`, with a `Retry-After` header.

### 1.3 Security headers / CORS — added
`main.ts` now calls `app.use(helmet())` (standard secure headers: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, etc. — see live-verified header dump in §6) and `app.enableCors({ origin: config.corsOrigins, credentials: true })`, with `corsOrigins` defaulting to this repo's own local dev origins (`http://localhost:3000`, `http://localhost:3001`). No wildcard origin (incompatible with `credentials: true` anyway). No production/cloud configuration was created.

---

## 2. Files changed

**Modified:**
- `apps/api/src/auth/auth.service.ts` — removed OTP log; added rate-limit checks to `requestOtp`/`verifyOtp`
- `apps/api/src/auth/auth.module.ts` — registered `RateLimitService`
- `apps/api/src/auth/auth.service.spec.ts` — updated for the new constructor param; added rate-limit unit tests
- `apps/api/src/config/configuration.ts` — added `otpRateLimit` and `corsOrigins` config
- `apps/api/src/common/filters/http-exception.filter.ts` — added `429`→`RATE_LIMITED` mapping and `Retry-After` header passthrough
- `apps/api/src/main.ts` — added `helmet()` and `enableCors()`
- `apps/api/package.json` — added `helmet` dependency
- `apps/api/.env.example` — documented new env vars
- `apps/api/test/app.e2e-spec.ts` — replaced console-log scraping with a direct Redis read; added OTP-not-logged and rate-limit e2e tests
- `docs/DECISIONS.md` — one-line cross-reference to this report

**Created:**
- `apps/api/src/common/rate-limit.service.ts`
- `apps/api/src/common/rate-limit.service.spec.ts`
- `apps/api/src/common/exceptions/too-many-requests.exception.ts`
- `SLICE_01_SECURITY_HARDENING_REPORT.md` (this file)

No migration files, no entity files, no other module's controller/service, no frontend (Web/Admin/Mobile) files, and no `docs/CHONAI_CODING_PACK/**` file were touched.

---

## 3. Security decisions

| Decision | Value | Status |
|---|---|---|
| OTP request limit | 3 requests / 60s per phone | **Technical default, not a product decision** — no canonical document specifies an exact value. Configurable via `OTP_REQUEST_RATE_LIMIT`/`OTP_REQUEST_RATE_WINDOW_SECONDS`. |
| OTP verify (brute-force) limit | 5 attempts / 300s per phone | **Technical default.** Window matches the existing `OTP_TTL_SECONDS` default (300s) so it naturally aligns with one OTP's lifetime. 5 attempts against a 6-digit (1,000,000-value) code is a negligible guess-success probability. Configurable via `OTP_VERIFY_RATE_LIMIT`/`OTP_VERIFY_RATE_WINDOW_SECONDS`. |
| Rate-limit algorithm | Fixed-window `INCR`+`EXPIRE` | Simplest correct approach for Slice 01's local-dev scope; documented known simplification (non-atomic INCR/EXPIRE pair) in code comments — acceptable because both calls run synchronously with no I/O between them on the same connection. |
| CORS origins | `http://localhost:3000,http://localhost:3001` | **Local-dev-only default**, configurable via `CORS_ORIGINS`. Not a production/infra choice. |
| Helmet | Library defaults, unmodified | No app-specific CSP customization was needed for Slice 01's JSON-only API. |

No product/business value was invented silently — every number above is labeled a technical default in code comments and in `.env.example`, consistent with how C12 is already handled in this codebase.

---

## 4. Redis rate-limit keys/TTL

| Key pattern | Set by | TTL | Behavior when exceeded | HTTP response |
|---|---|---|---|---|
| `auth:otp-rate:request:<phone>` | `POST /auth/request-otp` | 60s (from first request in the window) | No OTP is generated/stored; request is rejected before touching `OtpService` | `429`, `{"error":{"code":"RATE_LIMITED","message":"Too many requests. Try again in <n>s.","requestId":"..."}}`, header `Retry-After: <n>` |
| `auth:otp-rate:verify:<phone>` | `POST /auth/verify-otp` | 300s (from first attempt in the window) | Code is never checked against Redis; request rejected first | Same shape, `429` |

**Live-verified** (not just asserted): triggering a real request created `auth:otp-rate:request:+84955555555` with value `1` and `TTL 60` exactly. The e2e suite drove one phone number to exactly the configured limit and confirmed the next call returns `429` with a present, positive `Retry-After` header.

---

## 5. Tests

### Added/updated
- `apps/api/src/common/rate-limit.service.spec.ts` (**new**, 4 tests): allows up to limit, blocks over limit, sets TTL only once per window, tracks keys independently.
- `apps/api/src/auth/auth.service.spec.ts` (**updated**, +4 tests): `requestOtp`/`verifyOtp` call the rate limiter with the correct key/limit/window; both throw `TooManyRequestsException` and skip the downstream OTP operation when the limiter reports exceeded.
- `apps/api/test/app.e2e-spec.ts` (**updated**, +3 tests): OTP code never appears in `console.log`/`console.error` output; hitting the real endpoint up to the limit then once more returns `429 RATE_LIMITED` with `Retry-After`; a fresh, unthrottled phone number still completes the full OTP login flow.

### Results (all executed this session, live)

| Suite | Result |
|---|---|
| `npm run lint --workspace=apps/api` | **Clean, 0 errors** |
| `npm run typecheck --workspace=apps/api` | **Clean, 0 errors** |
| Unit tests (`jest`, excl. e2e) | **34/34 PASS** (5 suites — auth, otp, tasks, families, **rate-limit [new]**) |
| E2E tests (`jest --config test/jest-e2e.json`, live Postgres+Redis) | **5/5 PASS**: OTP-never-logged ✓, login flow ✓, unauthenticated-rejected ✓, **rate-limit-exceeded-returns-429 ✓ [new]**, **fresh-phone-still-works ✓ [new]** |
| Live manual verification (curl) | Helmet headers present (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, etc.); CORS headers correct (`Access-Control-Allow-Origin: http://localhost:3000`, `Access-Control-Allow-Credentials: true`, `Vary: Origin`) |

### Verification confirmations (per the request)
- **PostgreSQL unchanged except through existing migrations:** confirmed — `migrations` table still shows exactly `InitSlice01Schema1755000000000`; `\dt` still shows exactly the same 9 tables. This patch is Redis/HTTP-layer only; no entity or migration was touched, so none was needed.
- **Redis keys follow documented TTL behavior:** confirmed live (§4) — `auth:otp-rate:request:<phone>` had TTL exactly 60 immediately after creation; pre-existing `auth:otp:<phone>` and `auth:refresh:<token>` TTL behavior (from the original Slice 01 report) is unaffected by this patch.
- **No secrets appear in logs:** confirmed by the new e2e test capturing all `console.log`/`console.error` output during a real `request-otp` call and asserting the actual code string is absent; also manually re-confirmed via repo-wide grep that no other OTP-logging call site exists.

---

## 6. Remaining security limitations (not in scope for this patch, not silently fixed)

- **Rate limiting is per-phone only**, not per-IP or globally. An attacker rotating phone numbers is not slowed. Adding IP-based limiting was not requested and would need its own product/security decision about acceptable false-positive behavior for shared NATs.
- **Fixed-window algorithm allows a burst at the window boundary** (e.g., up to `2×limit` requests across a boundary crossing). A sliding-window or token-bucket algorithm would close this; not implemented, as it exceeds "minimum approved rate-limiting protection" for Slice 01.
- **No CAPTCHA or device-attestation layer** — out of scope, not mentioned in any canonical document.
- **Helmet uses library defaults** — no environment-specific CSP tuning was done (Slice 01's API is JSON-only, so the default policy is low-risk, but this hasn't been reviewed against a real frontend's asset-loading needs in a non-local environment).
- **CORS origins are local-dev hardcoded defaults** — must be reconfigured (`CORS_ORIGINS`) before any staging/production deployment; this file does not do that, per the "no production/cloud configuration" instruction.
- **The two live-discovered functional bugs from the original Slice 01 acceptance pass (TypeORM `In()`, BullMQ jobId) are unrelated to this patch and were already fixed before this hardening pass began** — mentioned here only for completeness, not re-touched.
- **Non-atomic task-creation / notification-enqueue** (noted in the acceptance report as an observation) remains unaddressed — out of scope for a security-only patch.

---

**STOP condition honored: only the 3 requested hardening items (+ their tests) were implemented. No Slice 02 work was started.**

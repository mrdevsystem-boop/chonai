# Slice 01 — Security Follow-Up Report (P1-1, P1-2)

**Status:** Both P1 findings from `SLICE_01_SECURITY_HARDENING_REPORT.md`'s final review fixed and verified live. Scope strictly limited to these two items and their tests. **No Slice 02 domain was implemented. No P2 items (IP-based limiting, CAPTCHA, sliding window, production CORS/cloud) were touched. No migration was created — the existing schema already supported the fix. `docs/CHONAI_CODING_PACK/` was not modified.**

---

## P1-1: Phone Normalization

### Root cause
No canonical phone representation existed anywhere in the codebase. The validation regex (`/^\+?[0-9]{8,15}$/`) accepted both `+84900000001` and `84900000001` as distinct, independently-valid strings, and that raw string was used verbatim as the Redis key for `auth:otp:<phone>`, `auth:otp-rate:request:<phone>`, `auth:otp-rate:verify:<phone>`, and as the `users.phone` lookup/creation value. Toggling the leading `+` produced a completely independent rate-limit bucket, bypassing the limit.

### Canonical phone representation (implementation decision)
No canonical document specifies a phone format — `family-os-mvp-spec/docs/API.md` and `DATABASE.md` are silent on it. This is therefore documented as an **implementation decision**, not a product decision (same status as C12 and the rate-limit defaults), grounded in the only two pieces of evidence in this repo:
- `docs/CHONAI_CODING_PACK/01_DESIGN/Mobile.dc.html`'s OTP screen displays phone numbers as `+84 90 xxx xx88` — a `+`-prefixed, country-coded shape.
- Every phone number already in this machine's local dev database (seed data + prior test runs) was already stored as `+84900000001` — leading `+`, digits only, no separators.

**Rule (`apps/api/src/common/phone.util.ts`):** strip everything except digits, then prepend a single `+`. `+84 900 000 001`, `84900000001`, and `+84-900-000-001` all normalize to `+84900000001`.

This does **not** change the approved API request shape — clients may still send the phone with or without a leading `+`, with or without separators; normalization happens server-side before the value is ever used as an identity key. No response shape changed either.

### Implementation
Applied via `class-transformer`'s `@Transform(({value}) => normalizePhone(value))` on the `phone` field of:
- `RequestOtpDto` (`POST /auth/request-otp`)
- `VerifyOtpDto` (`POST /auth/verify-otp`)
- `InviteMemberDto` (`POST /families/:familyId/invitations`) — included because the review's own stated goal was "`users.phone` lookup/creation must use the canonical representation," and invite-by-phone is exactly such a lookup; leaving it inconsistent would have reintroduced the same class of bug one layer over.

Because NestJS's global `ValidationPipe` already runs with `transform: true` (`main.ts`, pre-existing), the transform executes before `@Matches` validation and before the value ever reaches a controller or service — `AuthService`, `OtpService`, `RateLimitService`, and `FamiliesService` needed **no changes**; they already receive an already-canonical phone string. The `@Matches` regex was tightened from `/^\+?[0-9]{8,15}$/` to `/^\+[0-9]{8,15}$/` (now requiring the `+` that the transform guarantees) as a defense-in-depth check, not a client-facing input restriction.

### Affected Redis keys
- `auth:otp:<phone>`
- `auth:otp-rate:request:<phone>`
- `auth:otp-rate:verify:<phone>`

All three now always use the canonical form, regardless of the format the client actually sent.

### Data compatibility
Inspected the live local dev database (read-only): all 6 `users.phone` rows are already in canonical form (`+84900000001` … `+84999999999`) — none required migration. **No migration was created or needed**; this is a code-level fix at the request-validation boundary, and no existing row needed rewriting. If a genuinely non-canonical row existed in some other environment, a future login with that number would create a new user rather than matching the old row — flagged here as a real but currently-inapplicable consideration, not fixed (out of scope: no destructive backfill was performed or proposed).

### Tests added
- `apps/api/src/common/phone.util.spec.ts` (6 tests) — pure-function coverage of the normalization rule.
- `apps/api/src/auth/dto/request-otp.dto.spec.ts` (9 tests) — runs the *actual* `plainToInstance` → `validate()` pipeline NestJS's ValidationPipe uses, proving 4 equivalent input formats all normalize to `+84900000001` and pass validation, for both DTOs, plus a negative case.
- `apps/api/test/app.e2e-spec.ts` (+2 tests) — **live, real-HTTP** proof: one test sends `otpRequestLimit` requests for the same logical number in a *different format every time* (`+84988888888`, `84988888888`, spaced, dashed) and confirms the next request in yet another format is already `429`-blocked, and that the OTP itself landed under the one canonical Redis key. A second test requests an OTP as `+84999999999` and verifies it using `84 999 999 999` — proving login itself is forgiving of formatting.

### Live verification (this session, real server, not just tests)
- `POST /auth/request-otp {"phone":"84977000111"}` → `auth:otp:+84977000111` created (canonical); `auth:otp:84977000111` confirmed **absent**.
- Three subsequent requests for the same number in three different formats (no-plus, `+`-with-spaces, `+`-with-dashes) all incremented **one** counter (`auth:otp-rate:request:+84977000111` reached `4` after a 4th, blocked, request) — a 4th request in yet another format correctly received `429 RATE_LIMITED`.
- Existing seeded user `+84900000001` (Minh/Owner) still logs in as the **same** `user.id` as before (`7eb5a342-...`) — normalization didn't fracture existing identities, since that row was already canonical.

---

## P1-2: Rate-Limit TTL-Loss Race

### Root cause
The original implementation only ever attempted to set a TTL once, gated on `count === 1` (the key's first hit): `INCR` then, conditionally, `EXPIRE`. These are two separate Redis round trips (the removed code comment's claim that they ran "with no I/O between them" was itself inaccurate). If the `EXPIRE` call failed or never completed for any reason — not only a process crash, but any transient Redis error — the key was left holding a count with **no TTL**, and because the `count === 1` guard can only ever be true once per key's life, it would **never** get a TTL again: a permanent, ever-growing counter that locks that phone number out forever, while still reporting a `retryAfterSeconds` that falsely implied the block was temporary.

### Implementation
Removed the special-cased "first hit" branch entirely. `RateLimitService.checkAndIncrement` now checks the key's TTL on **every** call (not only the first) and repairs it immediately if missing:

```ts
const count = await this.redis.incr(key);
let ttl = await this.redis.ttl(key);
if (ttl < 0) {
  await this.redis.expire(key, windowSeconds);
  ttl = windowSeconds;
}
```

This guarantees the invariant, not just makes it likely: even if a repair itself fails on one call (simulated in tests, see below), the very next call for that key — which will happen, since that's the only way the counter keeps growing — checks and repairs it again. No Lua scripting, no new Redis data structure, and no new infrastructure dependency were introduced; this uses the same three plain commands (`INCR`, `TTL`, `EXPIRE`) the original version already used, just sequenced to actually guarantee the property instead of assuming it.

**Existing behavior preserved exactly:** request-OTP remains 3/60s, verify-OTP remains 5/300s — both still sourced from `configuration.ts`'s `otpRateLimit`, still documented as technical defaults, not product decisions. Neither value nor the config wiring was touched.

### Redis TTL behavior (verified)
| Scenario | Before this fix | After this fix |
|---|---|---|
| First hit on a new key | TTL set once, correctly | TTL set, correctly (unchanged outcome) |
| `EXPIRE` fails/never runs on that first hit | Key permanently has no TTL; counter never resets; `retryAfterSeconds` lies | Next call detects `ttl < 0` and repairs it — key gets a real TTL and resumes normal fixed-window behavior |
| Every call thereafter | No further TTL checks | One extra `TTL` read per call (self-healing check) — negligible cost, not a hot path |

### Tests added (`rate-limit.service.spec.ts`, rewritten)
- Normal first request — allowed, TTL assigned.
- Subsequent requests within the limit — allowed, remaining decrements, **no redundant `EXPIRE` call** once a valid TTL already exists (confirms the self-heal check doesn't blindly re-`EXPIRE` every time, only when actually needed).
- Limit exceeded — blocked, positive `retryAfterSeconds`.
- TTL exists immediately after the first hit.
- Key isolation between independent keys.
- **Concurrent requests:** 10 simultaneous `checkAndIncrement` calls (`Promise.all`) on one brand-new key with `limit=3` produce exactly 3 allowed and 7 blocked, with a valid positive TTL visible afterward — no double-count, no lost update.
- **EXPIRE failure/recovery (the P1-2 scenario directly):**
  - A key pre-seeded to simulate the *old* bug's exact end state (a count with no TTL, as if a prior `EXPIRE` had already been lost) is repaired on the very next call.
  - A live-simulated single transient `EXPIRE` failure (mocked to throw once) is confirmed to surface as a rejected call (fails safely, not silently) — but the key it left behind (counted, no TTL) is proven **not permanent**: the next call detects and repairs it, and the counter continues to function correctly afterward, still correctly reaching its limit rather than being stuck or silently bypassed.

### Live verification (this session, real server)
Manually forced the exact failure state into live Redis (`SET key 2` + `PERSIST` → confirmed `TTL = -1`, i.e. a "permanently locked" key exactly as P1-2 described), then issued one real `POST /auth/request-otp` for that phone. Result: `TTL` immediately became `60` — the running server repaired it, not just the test suite.

---

## Tests executed this session (all live, not asserted)

| Suite | Result |
|---|---|
| `npm run lint --workspace=apps/api` | Clean |
| `npm run typecheck --workspace=apps/api` | Clean |
| Unit tests (`jest`, excl. e2e) | **53/53 pass** — 7 suites: `phone.util` [new], `request-otp.dto` [new], `rate-limit` [rewritten], `families`, `tasks`, `auth`, `otp` |
| E2E tests (live Postgres + Redis) | **7/7 pass** — the 5 pre-existing (login, unauthenticated-401, OTP-not-logged, rate-limit-429, fresh-phone-works) plus 2 new phone-normalization tests |
| Live curl regression | All 8 items below confirmed |

**Regression checklist (per your request):**
1. OTP request works — ✓ live curl.
2. OTP verification works — ✓ live curl, existing seeded user (`+84900000001`) logs in as the same pre-existing `user.id`.
3. Equivalent phone formats share the same rate-limit bucket — ✓ live curl, 3 different formats → one counter → 4th blocked.
4. Rate-limit TTL remains correct — ✓ live curl, fresh key shows `TTL=60` immediately.
5. A failed EXPIRE cannot permanently lock a phone — ✓ live curl, manually-forced TTL-less key repaired to `TTL=60` on the next real request.
6. Existing users can still authenticate correctly — ✓ same `user.id` as before this pass.
7. No raw OTP appears in logs — ✓ `grep` over the live server's log file for OTP-shaped output returned nothing.
8. Existing RBAC still works — ✓ live curl, MEMBER-role user still receives `403 FORBIDDEN` attempting to invite (unchanged from before this pass).

**Database:** confirmed unchanged — `migrations` table still shows exactly `InitSlice01Schema1755000000000`; `\dt` still shows exactly the same 9 tables; all 6 existing `users.phone` rows unchanged (already canonical, nothing rewritten).

---

## Files changed

**Modified:**
- `apps/api/src/common/rate-limit.service.ts` — P1-2 fix
- `apps/api/src/common/rate-limit.service.spec.ts` — rewritten with the required scenarios
- `apps/api/src/auth/dto/request-otp.dto.ts` — P1-1 fix
- `apps/api/src/auth/dto/verify-otp.dto.ts` — P1-1 fix
- `apps/api/src/families/dto/invite-member.dto.ts` — P1-1 fix (consistency, same `users.phone` lookup concern)
- `apps/api/test/app.e2e-spec.ts` — added phone-normalization e2e tests

**Created:**
- `apps/api/src/common/phone.util.ts`
- `apps/api/src/common/phone.util.spec.ts`
- `apps/api/src/auth/dto/request-otp.dto.spec.ts`
- `SLICE_01_SECURITY_FOLLOWUP_REPORT.md` (this file)

**Migrations changed:** none. None were required — this is a request-validation-boundary and Redis-logic fix only; no entity or schema was touched.

No other file (frontend, other backend modules, `docs/CHONAI_CODING_PACK/`) was modified.

---

## Remaining P2 findings (unchanged, not touched in this pass)

Carried forward from `SLICE_01_SECURITY_HARDENING_REPORT.md` §6, untouched per your explicit "do not fix P2 items" instruction:
- Rate limiting is per-phone only, not per-IP.
- Fixed-window algorithm still allows a boundary burst (unrelated to the TTL-loss race just fixed — this is a different, accepted characteristic of fixed-window limiting in general).
- No CAPTCHA/device attestation.
- Helmet uses library defaults, not environment-tuned.
- CORS origins are local-dev hardcoded defaults.
- `429 RATE_LIMITED` behavior still undocumented in `API.md`.
- `apps/web`'s default dev port (3000) still collides with the API's own default port (3000) — pre-existing, unrelated to this pass.

---

## Final status

**P1-1: RESOLVED** — verified by 15 new automated tests (unit + DTO-pipeline + e2e) and independent live curl verification against the running server, showing three differently-formatted requests for the same number share one Redis bucket and one OTP record, with no regression to existing users.

**P1-2: RESOLVED** — verified by rewritten `rate-limit.service.spec.ts` (including a concurrency test and two dedicated failure/recovery tests reproducing the exact bug) and independent live verification: a manually-forced "permanently locked, no TTL" key was repaired to a correct 60s TTL by the running server on its very next real request.

---

**STOP condition honored: only P1-1 and P1-2 were addressed. No Slice 02 work was started. No P2 items were implemented. `docs/CHONAI_CODING_PACK/` was not modified. No migration was created.**

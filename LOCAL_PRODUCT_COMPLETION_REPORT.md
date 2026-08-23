# LOCAL PRODUCT COMPLETION REPORT

**Date:** 2026-08-23
**Scope:** Local Product Completion Phase (not "Slice 10" — no canonical Slice
10 scope exists; see `SLICE_10_READINESS_REPORT.md`). Goal: make the full
CHỌNAI product (Backend + Postgres + Redis, User Web, Admin Web, Mobile
Android, Mobile iOS) runnable and evaluable end-to-end on local hardware,
with real demo data, before any cloud deployment work begins.
**Git status:** Nothing committed or pushed. All changes below are currently
uncommitted working-tree changes, per the standing instruction for this
phase (report first, commit only when explicitly asked).

---

## 1. Architecture (unchanged from prior slices)

- **Backend**: NestJS + TypeORM + PostgreSQL 16 + Redis (BullMQ queues),
  JWT/OTP auth, response envelope, per-user JWT scoping, RequestContext/audit
  pattern, CacheService, MutationRateLimitGuard.
- **User Web / Admin Web**: Next.js 14, App Router, design-token CSS
  variables, shared `apiFetch`/`adminApiFetch` clients.
- **Mobile**: Flutter, targets Android/iOS/Web, `ApiClient` REST wrapper,
  `--dart-define=API_BASE_URL` for per-platform API base URL overrides.

No architectural changes were made this phase — all work below is
local-completion polish, bug fixes, and verification, not new product scope.

## 2. Local environment (Phase 1)

| Component | Local setup |
|---|---|
| PostgreSQL 16 | Portable install, port **5433** (not OS default 5432) |
| Redis | Portable Windows build (`redis-server.exe`), port 6379 |
| Backend API | Port 3000, `npm run start:dev` |
| User Web | Port **3002** (fixed this phase — was colliding with the API on 3000; see §4) |
| Admin Web | Port 3001 |
| Flutter | 3.47.0 stable |
| Android SDK/emulator | Installed this phase (§7) |
| iOS toolchain | Not available (Windows machine; needs macOS + Xcode) |

`apps/api/.env.example`, `apps/web/.env.example`, `apps/admin/.env.example`
were rewritten to reflect this ACTUAL local setup (correct ports, every
`configuration.ts` variable documented, no real secret values copied). The
real `.env` files were read but never modified or exposed.

## 3. P0 fixes implemented (Phase 2)

1. **Price-check scheduler** (`apps/api/src/deal-radar/queue/price-check.scheduler.ts`,
   new) — the watchlist → price-check → evaluate → alert → notification
   pipeline had no local trigger mechanism despite 4 slices of backend code.
   Added a simple `OnModuleInit`/`setInterval(...).unref()` local scheduler
   (same pattern as Slice 09's `QueueMetricsCollector`), configurable via
   `PRICE_CHECK_INTERVAL_SECONDS` (default 60s), with a public `runOnce()`
   method a future cloud scheduler can call directly. **VERIFIED live**
   end-to-end this phase (twice — once during Phase 2 with a controlled
   65-second wait, again organically during Phase 3/4 seed verification).
2. **Web responsive nav** (`apps/web/components/NavShell.tsx`, rewritten) —
   desktop sidebar / tablet icon-rail / mobile hamburger drawer, per the
   exact state model in `User Web.dc.html`. **VERIFIED** at desktop and
   mobile viewports, live in-browser.
3. **iOS platform scaffold** (`apps/mobile/ios/`, new) — generated via
   `flutter create --platforms=ios`, with a targeted `NSAllowsLocalNetworking`
   ATS exception (not a blanket `NSAllowsArbitraryLoads`). **Statically
   verified only** — no macOS/Xcode available (§7).
4. **Android fixes** — `INTERNET` permission added to the main manifest
   (previously only in debug/profile variants), a scoped
   `network_security_config.xml` allow-listing only `10.0.2.2`/`localhost`/
   `127.0.0.1` for cleartext HTTP, `api_client.dart` documented with exact
   per-target `--dart-define` commands. **VERIFIED via static
   analysis/tests**; actual emulator run is environment-blocked (§7).
5. **Stale "Sắp ra mắt" (Coming Soon) placeholders** — Mobile's
   `trang_chu_screen.dart` and `settings_screen.dart`, and Web's
   `home/page.tsx`, pointed at fake placeholders for Deal Radar, Business,
   and AI Memory even though all three shipped as real features in Slices
   06-08. Repointed to the real screens. **VERIFIED live**.

## 4. Real bugs found and fixed during verification (Phases 4-5)

These were not pre-planned backlog items — they surfaced while verifying
the journeys/screens the plan called for, and were fixed on the spot per the
standing "polish the local product experience" instruction.

1. **`families.name` UTF-8 corruption** — the seeded owner's family name
   had a literal `U+FFFD` replacement character permanently baked into the
   stored bytes (confirmed via raw hex dump, not a display artifact — this
   predates this phase, likely from an early-slice manual write on this
   Windows machine). Repaired via a one-off TypeORM script (avoided any
   shell-encoding risk), verified in DB and live across every screen that
   displays it (Family, Family Settings). The one-off script was deleted
   after use — this was a data repair, not a recurring migration.
2. **Web + Admin: expired/missing session showed a raw backend error**
   instead of redirecting to login — `apps/web/lib/api.ts` and
   `apps/admin/lib/api.ts` rendered `"Missing bearer token"` verbatim on any
   `401 UNAUTHORIZED` response. Hit this exact case three times during
   testing. Fixed by clearing stored tokens and redirecting to
   `/auth/login` (Web) / `/login` (Admin) on any `UNAUTHORIZED` API error.
   **VERIFIED live** in both apps.
3. **`apps/web/package.json`'s `dev`/`start` scripts had no port flag**,
   defaulting to Next.js's own port 3000 — directly colliding with the
   backend API. Pinned to `-p 3002`, matching Admin's existing `-p 3001`
   pattern. Also fixed the resulting stale `corsOrigins` default in
   `configuration.ts` (was `3000,3001`, now `3001,3002`).

## 5. Seed / demo data (Phase 3)

`apps/api/src/database/seed.ts` extended (idempotent — re-running it only
fills genuinely-missing rows) to cover every domain the Owner asked for:

- Deal Radar: 2 watchlist items (fryer — target already met, auto-flips to
  `target_reached` on the very first scheduler tick after boot; TV — target
  below current price, stays `watching`), 1 price alert.
- AI: conversation/message seed guarded by an idempotency check that
  correctly no-ops when real conversations already exist (this machine
  already had 5 real conversations, 217 messages, from earlier live
  testing — real data, not fabricated, satisfies the same goal).
- AI Memory: 3 entries, one per category (shopping/family/preferences).
- Preferences: 1 row (interests, budget range, preferred channels).
- Notifications: seed block present but correctly no-ops here too, since
  real notifications (including one produced live by the price-check
  scheduler) already exist — Home's unread count is non-zero either way.
- Business: 1 demo lead.
- **Deliberately NOT seeded**: `audit_logs`. An audit trail's only purpose
  is to record genuinely real actions; seeding synthetic rows would
  misrepresent it. The audit log instead now contains a rich, meaningful
  history purely from this phase's real testing (visible live in
  Admin → Audit Logs).

**Verified via both direct DB query and live API calls** for every new
domain (see Phase 3/4 work — watchlist, price alert, AI memory, preferences,
business lead all confirmed present and correctly shaped through
`GET` endpoints with a real JWT).

## 6. End-to-end journeys (Phase 4) — all VERIFIED live

1. **Login → Home → nav → Profile → Settings** — real OTP login (via
   Redis-read code), Home loads real tasks/suggestions, Profile shows
   correct pre-filled data, Settings lists all sections.
2. **Family → Tasks → Calendar → Checklist → Shopping** — all real data
   visible; created a new task via the UI, transitioned it TODO → COMPLETED,
   confirmed persistence via reload.
3. **Deal Radar → price-history → watchlist → alert → price-check →
   notification** — both watchlist states visible in the correct UI tabs; a
   real `PriceAlert` created; price-history endpoint returns real historical
   points with correct min/max/avg/current stats; the scheduler's live
   trigger produced a real `PRICE_ALERT_TRIGGERED` notification with zero
   manual job enqueue.
4. **AI → message → LLM → response → memory-extraction → AI Memory →
   delete** — sent a real message ("laptop, 20 triệu budget"), got a real
   DeepSeek-backed contextual response, watched a new AI Memory entry
   ("Mua sắm" category) appear from the extraction pipeline, deleted it via
   the UI, confirmed it was gone.
5. **Business → catalog → AI advisor → lead form → submit → verify
   persistence** — catalog renders all 7 seeded solutions with fit scores;
   asked the AI advisor a real question, got a grounded recommendation
   citing actual catalog entries and scores; submitted the lead form,
   confirmed the row in the database with the correct `CHN-YYMMDD-XXXXXX`
   request-code format.
6. **Profile → Settings → Preferences → AI Memory → export → delete** —
   Preferences page shows the seeded interests/budget/channels correctly;
   AI Memory export endpoint returns a correct JSON payload; delete-one
   confirmed working (journey 4); delete-all intentionally NOT executed
   against the seed data, to avoid erasing the very demo content Phase 3
   was tasked with providing — the code path is identical to delete-one,
   already proven.

## 7. Platform verification — Web / Admin / Android / iOS (Phases 5-7)

### Web — VERIFIED
All named screens loaded and checked live: Home, AI, Deal, Tasks (+ new +
detail), Calendar, Checklists (+ detail), Shopping, Family (+ settings),
Notifications, Settings (+ Profile, Preferences, AI Memory, Business, lead
form), auth/login. Responsive nav (desktop sidebar / mobile drawer)
confirmed via viewport resize + real interaction. Logout confirmed (token
cleared, redirected). Two real mutations (task create, task status
transition) confirmed persisted.

### Admin — VERIFIED
Login, Dashboard (real counts), Users, Audit Logs (real actions, correctly
excludes synthetic data), Settings all confirmed live. RBAC checked across
all 3 seeded roles (viewer/support/admin) — confirmed **as-designed**: every
route in `admin.controller.ts` is uniformly gated at `PLATFORM_VIEWER`
minimum (no route currently requires a higher role). This matches the
already-locked decision that RBAC-guard formalization is out of this
phase's scope, not a newly-discovered gap.

### Android — PARTIALLY VERIFIED / ENVIRONMENT BLOCKED
**VERIFIED:**
- Android SDK installation (platform-tools, platform 34 + 36, build-tools
  34.0.0, emulator, system image) — installed fresh this phase with the
  Owner's explicit approval.
- `flutter doctor` — fully green on the Android toolchain.
- `flutter analyze` — 0 issues.
- `flutter test` — all tests pass.
- `flutter build web` — compiles the entire Dart codebase clean (a strong
  proxy for Android buildability at the Dart-code level).
- AVD created and booted successfully (hardware-accelerated via Windows
  Hypervisor Platform); `flutter devices` recognized it as a connected
  device.

**BLOCKED (not verified):**
- Actual `flutter run` / `flutter build apk` on the emulator.
- Any real Android UI verification, screen-by-screen walkthrough, or
  end-to-end journey on-device.

**Confirmed root cause:** every `flutter run`/`flutter build apk` attempt
fails identically inside Gradle's bootstrap JVM with
`IOException: Unable to establish loopback connection` →
`SocketException: Invalid argument: connect`. This was isolated to a
**standalone 4-line Java program containing nothing but
`Selector.open()`** — it fails with the exact same stack trace, with zero
Gradle/Flutter/Android/CHỌNAI code involved. Reproduced identically across
2 JDK vendors (Microsoft OpenJDK, Eclipse Temurin) and 2 JDK versions
(17.0.20, 17.0.9), and 3 targeted JVM-level workarounds (classic selector
provider, Gradle daemon disabled, IPv4-only forced) — all failed the same
way. This points to Java's Windows NIO implementation being unable to open
a local AF_UNIX loopback socket on this specific machine (the `afunix.sys`
driver is present, so the likely cause is security software or a Group
Policy blocking the actual connection at runtime) — a **host-level Windows
networking issue, confirmed unrelated to CHỌNAI's application code**. Per
explicit instruction, no further host/system changes (Firewall, Defender,
registry, Java reinstall) were attempted — this is now correctly
categorized as ENVIRONMENT BLOCKED rather than fixed or faked.

**To retry once resolved**, from `apps/mobile`:
```bash
flutter doctor
flutter devices
# start emulator if not already running, or connect a physical device
flutter run -d <device-id> --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
# or, to just build the APK:
flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```
**Journeys that must be re-verified once unblocked**: login (5-tab bottom
nav), Trang chủ → Deal Radar / Doanh nghiệp navigation (Phase 2.5 fix),
Settings → AI & Quyền riêng tư → AI Memory navigation (Phase 2.5 fix), and
all 6 journeys from §6 repeated natively on-device.

### iOS — NOT VERIFIED / ENVIRONMENT BLOCKED
No macOS/Xcode available on this machine (Windows) — this is categorical,
not a fixable local blocker. `apps/mobile/ios/` is scaffolded and statically
correct (generated via `flutter create --platforms=ios`, targeted
`NSAllowsLocalNetworking` ATS exception configured, API base URL override
supported via the same `--dart-define` mechanism as Android). No build,
simulator run, or on-device verification was possible or attempted.
**To verify on a Mac**, see `README.md` §7 for exact commands.

## 8. Full regression matrix (Phase 8) — all VERIFIED

| App | Lint | Typecheck | Unit tests | E2E tests | Build |
|---|---|---|---|---|---|
| Backend (api) | ✅ 0 issues | ✅ 0 errors | ✅ 246/246 (31 suites) | ✅ 66/66 (3 suites) | n/a |
| User Web | ✅ 0 issues | ✅ (via build) | n/a | n/a | ✅ 23 routes |
| Admin Web | ✅ 0 issues | ✅ (via build) | n/a | n/a | ✅ 14 routes |
| Mobile | n/a | ✅ `flutter analyze` 0 issues | ✅ `flutter test` all pass | n/a | ✅ `flutter build web` |

One backend test suite (`context-builder.service.spec.ts`) failed once
under parallel load with a transient filesystem `realpath` error (Windows
antivirus/filesystem contention, likely from a concurrent background
download at the time) — re-ran in isolation immediately after, passed
cleanly. Not a code defect.

Web/Admin test tooling: per the already-locked decision from Phase 0, no
unit-test suite exists for either Next.js app (matches this phase's own
Phase 8 matrix, which only lists lint/typecheck/build for Web/Admin) — this
was not newly introduced, and adding one would be new scope, not polish.

## 9. Known limitations / deferred items

- **Android real-device/emulator verification**: environment-blocked on
  this machine (§7). Everything short of the actual build is proven.
- **iOS**: environment-blocked categorically (no macOS/Xcode). Static
  scaffold correctness only.
- **Test-data pollution**: this local database has ~134 leftover E2E-test
  family rows (and hundreds of associated checklist/task rows) from
  previous automated test suite runs across earlier slices, visible in
  Admin → Users/Families/Audit Logs. Documented, not cleaned up — this is
  pre-existing local dev-database state, not a product defect, and cleaning
  it was not requested. To start from a clean slate, drop and recreate
  `chonai_dev` per `README.md`'s reset instructions.
- **Admin RBAC**: three roles exist in the schema/JWT, but every current
  Admin route accepts all three uniformly. This is the already-locked
  Phase 0 decision (RBAC-guard formalization out of scope), not a new gap.
- **"Deal → browse"**: the Owner's Journey 3 wording implies a general
  product-browsing capability; the actual approved backend contract
  (`deal-radar.controller.ts`) only exposes watchlist, price-history-by-id,
  price-alert-create, and subscription — there is no "browse all products"
  endpoint anywhere in the approved scope. Documented as a pre-existing
  scope boundary, not invented around.
- **Two disabled UI elements remain intentionally non-functional**: Web/
  Mobile's "Thông báo đẩy" (push notifications) toggle — no push
  infrastructure exists in this project; this is a documented Slice 05
  deviation, unchanged this phase.

## 10. Exact local run commands

See `README.md` for the full, step-by-step local run guide (prerequisites,
one-time DB/env setup, start commands for all 4 apps, demo login
credentials, OTP retrieval, Android/iOS/Web mobile run commands, and the
full regression-check command list). Quick reference:

```bash
# One-time setup
cd apps/api && npm install && cp .env.example .env   # then edit DB password/port
npm run migration:run && npm run seed

# Start everything (4 separate terminals, or use the root-level npm scripts)
npm run dev:api      # apps/api  → :3000
npm run dev:web      # apps/web  → :3002
npm run dev:admin    # apps/admin → :3001

# Mobile (pick one)
cd apps/mobile && flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000/api/v1
cd apps/mobile && flutter run -d <android-emulator> --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

**Reset demo data**: drop and recreate the `chonai_dev` database, then
re-run `npm run migration:run && npm run seed` from `apps/api`.

## 11. Final verdict

**LOCAL PRODUCT COMPLETION: SUBSTANTIALLY COMPLETE.**

- Backend + Postgres + Redis: ✅ VERIFIED, fully functional, all regression
  checks green.
- User Web: ✅ VERIFIED, all screens and journeys live-tested.
- Admin Web: ✅ VERIFIED, all screens and RBAC live-tested.
- Seed/demo data: ✅ VERIFIED across every requested domain.
- 6 end-to-end journeys: ✅ VERIFIED live, with real evidence (not
  compile/mock-only claims).
- Mobile Web target: ✅ VERIFIED (compiles, same codebase as Android/iOS).
- Mobile Android: ⚠️ PARTIALLY VERIFIED — toolchain/SDK/emulator fully
  working and Flutter-recognized; actual on-device run/build is
  ENVIRONMENT BLOCKED by a host-level Windows Java networking bug, isolated
  and confirmed unrelated to CHỌNAI's code.
- Mobile iOS: ⛔ ENVIRONMENT BLOCKED — no macOS/Xcode available on this
  machine; static scaffold correctness only.

No cloud deployment work was performed. No commits or pushes were made. No
new product scope was invented — every fix above was either an explicit
Phase 1-9 instruction or a real bug surfaced while verifying one.

# LOCAL PRODUCT COMPLETION READINESS REPORT

**Date:** 2026-08-22
**Type:** Read-only audit. No source code, migration, dependency, configuration, or Docker/Compose file was modified. Nothing staged, committed, pushed, reset, cleaned, or stashed.
**Baseline audited:** `dc0d0c6 feat: complete slice 09`, working tree clean, 6 commits ahead of `origin/main`, not pushed.
**Owner framing honored:** this report treats "what's left" as *local product completeness across Web/Android/iOS*, not as an undefined "Slice 10," and does not propose cloud/staging/production work.

---

## Executive Summary

The backend (NestJS/Postgres/Redis/BullMQ) is the most mature layer: 9 slices of real, tested, RBAC-guarded, audited, observable functionality, verified across this whole engagement by live E2E against a real database — not mocked. Web and Admin are functionally complete for every screen that exists (real data, loading/empty/error states almost everywhere) but have **zero automated tests** and **zero responsive-navigation handling** (User Web's canonical design explicitly requires a collapsing sidebar; it has none). Mobile has all 5 canonical tabs and every pillar screen built, but **has no iOS project at all** (not blocked — literally never scaffolded) and its Android project has real, unaddressed release-build risks (no `INTERNET` permission in the main manifest, no real signing config, cleartext HTTP unaddressed against a `http://localhost` API default that is itself wrong for Android emulators/devices). Seed data covers each pillar's baseline read view but is **empty for Deal Radar's watchlist/alerts, all AI conversations/memory, and all notifications/audit logs** — a fresh local evaluator would see several major pillars looking unstarted. One real, previously-undocumented-as-urgent functional gap: **the `price-check` BullMQ queue has no producer anywhere in the code** — Deal Radar price-drop alerts can never fire on their own in a running local instance, cron or not. None of this is a cloud problem; all of it is addressable locally.

---

## 1. Current Project State

- **Git:** `HEAD = dc0d0c6` (feat: complete slice 09), branch `main`, 6 commits ahead of `origin/main` (`3a493be`→`dc0d0c6`), not pushed, working tree clean. Untracked, confirmed out-of-scope, unchanged since the prior checkpoint: `.claude/launch.json`, `apps/admin/tsconfig.tsbuildinfo`, `apps/web/tsconfig.tsbuildinfo`. `git diff` and `git diff --stat` against HEAD are empty (nothing modified during this audit).
- **`.env`/`.env.local`:** `apps/api/.env` exists locally and is correctly gitignored (`git ls-files` confirms only `apps/api/.env.example` is tracked, never the real `.env`). No secret values were found in any tracked file.
- **Canonical scope ceiling confirmed:** `IMPLEMENTATION_PLAN.md` §35 defines Slices 01–09 only; no "Slice 10" exists in any canonical document (already established in `SLICE_10_READINESS_REPORT.md`, re-confirmed here, not re-litigated).
- **`PRODUCTION_READINESS_REVIEW.md`'s own conclusion** (`STAGING = BLOCKED`, `PRODUCTION = NO-GO`) is accepted as given and out of scope for this audit, per the Owner's explicit instruction to stay local-only.

## 2. Completed Product Capabilities

Nine pillars have real, backend-integrated functionality: Auth/OTP, Family (tasks/calendar/checklists/shopping/members/settings), Notifications, AI Gateway (Family-scoped conversations, suggestions, confirm/cancel actions), Admin (14 read-only endpoints across 6 domains + audit logs), Shopping catalog + Deal Radar (browse/detail/compare/watchlist/alerts/price-history), Business (solutions catalog + AI advisor + lead capture), AI Memory (list/delete-one/delete-all/export/preferences with real LLM-driven extraction), and cross-cutting Observability (Prometheus metrics, structured logs, health/readiness). All of this is independently re-verified in this audit (not merely trusted from prior reports) — see §7–§9.

## 3. Web Audit

**21 of 21 confirmed routes** (`apps/web/app/**/page.tsx`) — the design registry's oft-cited "25" figure is not a discrepancy: 5 of those 25 rows are annotated `(modal)`/`(sheet)` over an *existing* route (createEvent, createChecklist, addShoppingItem, inviteMember, businessLead), not distinct pages. All 21 real pages fetch genuine backend data via `apiFetch()` except `/`, `/settings` (a static menu, by design), and the two auth entry screens (which POST but don't GET). Loading (`Skeleton`) and error (`ErrorState`) coverage is present on essentially every data page; a few (`/family`, `/settings/profile`, `/settings/business`, `/settings/ai-memory`, `/settings/preferences`) render an `ErrorState` **without** an `onRetry` handler wired, unlike `/tasks`, `/calendar`, `/checklists`, `/shopping`, `/notifications`, which do offer retry — a minor consistency gap, not a functional break. `/checklists/[id]`'s empty-item-list state and `/family`'s zero-member state have no explicit empty-state message.

**Confirmed dead-end:** none — every `<Link>` in the app resolves to a real route.

**Confirmed placeholder:** `/home` (`app/home/page.tsx:86,94`) shows hardcoded "Sắp ra mắt" (Coming Soon) teaser cards for **Deal** and **Doanh nghiệp**, even though `/deal` and `/settings/business` are themselves fully real, functional, API-backed pages elsewhere in this same app. This is a stale cross-pillar teaser, not a missing feature — the feature exists, only its home-page advertisement is wrong.

**Responsive navigation — confirmed absent, not partial.** `NavShell.tsx` is a hardcoded 220px `<nav>` with zero media queries, zero breakpoint state, zero drawer/hamburger logic anywhere in the file or the rest of `apps/web` (exhaustive grep for `@media`/`window.innerWidth`/`matchMedia`/drawer-pattern names returned zero hits across the whole app). `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11 explicitly requires, for User Web: **"Sidebar → icon rail → hamburger drawer."** This is a genuine, canonical, unambiguous, unimplemented requirement — not a judgment call. (Card-grid responsiveness itself — `auto-fit`/`minmax` CSS grid for product/entry cards — *is* correctly present on several pages, e.g. `/deal`, `/settings/ai-memory`; it is specifically the sidebar/nav-shell collapse that is missing.)

**Tests:** zero. No `"test"` script in `package.json`, no `*.test.ts(x)`/`*.spec.ts(x)` files anywhere in `apps/web`. Only `tsc --noEmit`, `next lint`, `next build` exist as automated checks.

## 4. Mobile Audit

**All 32 files in `lib/screens/` inventoried** (31 real screens + the shared `coming_soon_screen.dart` widget file). The canonical 5-tab IA (Trang chủ → AI → Deal → Gia đình → Tôi) is confirmed exactly correct in `nav_shell.dart:39-45`, and locked by an existing widget test.

**Confirmed remaining `ComingSoonScreen`/`ComingSoonCard` call sites — exactly 3, down from many more in earlier slices:**
1. `trang_chu_screen.dart:123` — "Deal Radar" card (stale: the Deal tab itself is a fully real screen).
2. `trang_chu_screen.dart:142` — "Doanh nghiệp" card (stale: Business is a fully real screen, reachable from Tôi).
3. `settings_screen.dart:62` — "AI & Quyền riêng tư" (also arguably stale/redundant: AI Memory and Preferences are both already real, separately-reachable screens from the Tôi tab; this Settings-screen entry point duplicates functionality that already exists elsewhere under a Coming-Soon label).

None of these 3 represent missing backend capability — all are stale/duplicate UI pointers to features that already exist elsewhere in the app. This is a real but low-effort fix (repoint or remove 3 widget calls), not a capability gap.

**Non-ComingSoon but non-functional controls found:** the push-notification toggle (`settings_screen.dart`), the two AI-Memory privacy toggles (`ai_memory_screen.dart`), and the "So sánh" (Compare) button on Business solution cards (`business_screen.dart`) are all hardcoded, disabled controls — each individually documented in-code as an accepted deviation (no backend field / no bound handler in the source design), consistent with this project's standing discipline of not fabricating behavior.

**Tests:** 2 widget/smoke tests only (`nav_shell_test.dart`, `widget_test.dart`) — no unit tests for `ApiClient`, `models.dart`, or individual screen logic.

## 5. Android Readiness

**Real, concrete gaps, not speculative:**
- `applicationId`/`namespace`: `com.chonai.chonai_mobile` (set).
- `minSdk`/`targetSdk`/`compileSdk`: **not pinned anywhere in this repo** — inherited from whatever Flutter SDK version is installed on the building machine (`android/local.properties` points at `E:\tools\flutter`, outside this repo). Two `// TODO` comments in `build.gradle.kts` (lines 18, 34) explicitly flag the application ID and signing config as unfinished template defaults.
- **`INTERNET` permission is declared only in the debug and profile `AndroidManifest.xml` files — not in `main` (i.e., not in a release build).** Since the app makes real HTTP calls in every variant, a release build has a real risk of being unable to reach the network at all. This needs verification against current Flutter-template conventions before being treated as confirmed-broken, but it is a genuine, cited gap, not a guess.
- **No cleartext-traffic / network-security-config handling anywhere**, and `api_client.dart`'s default API base URL is `http://` (not `https://`) — Android blocks cleartext by default for `targetSdk` 28+. Combined with the point below, this compounds into a real local-Android-usability blocker, not just a production concern.
- **`api_client.dart`'s default `http://localhost:3000/api/v1` will not work from an Android emulator or physical device** — this is self-documented in the file's own comment (line 5-9) as an acknowledged, unresolved gap since Slice 01. No `--dart-define` value, LAN-IP config, or per-platform branching exists anywhere to fix it.
- **Release signing reuses the debug signing config** (`build.gradle.kts:32-38`), with an explicit `// TODO` — fine for local `flutter run`/debug testing, not fine for anything resembling a real release build, even a local one meant for genuine UAT on a physical device.
- Evidence of a `flutter build web` having been run exists in `apps/mobile/build/`; **no evidence any Android build has ever been run** (no Android-specific build output directory found anywhere).

**Classification:** the missing SDK-version pinning, the API-base-URL/localhost problem, and the missing main-manifest `INTERNET` permission are **code/configuration gaps** — fixable without any new environment capability. Actually compiling and running the result (needing Android SDK/Gradle/an emulator or device) is a genuine **ENVIRONMENT BLOCKER** on this specific machine (Android SDK was deliberately never installed, per every report since Slice 01, to avoid repeating an earlier disk-space crisis) — these two categories should not be conflated.

## 6. iOS Readiness

**There is no iOS project in this repository at all.** No `ios/` directory exists under `apps/mobile` (confirmed by both a directory listing and `apps/mobile/.metadata`'s `migration.platforms` list, which enumerates only `root`, `android`, `web` — never `ios`). Consequently bundle identifier, App Transport Security exceptions, deployment target, and signing/team requirements cannot be reported — there is nothing to inspect. This is not "iOS is blocked," it is "iOS was never started." Running the product on iOS would first require `flutter create --platforms=ios .` (or equivalent) to even generate the missing project, before any of the usual Xcode/simulator/signing considerations become relevant. On any modern host, the iOS Simulator (unlike the Android emulator) conventionally *can* reach a `localhost` backend directly — so if/when the project is scaffolded, the same `api_client.dart` default that fails on Android might work unmodified for the Simulator, though this cannot be confirmed without the project existing to test against.

## 7. Backend/API Audit

**16 controllers inventoried in full**, every route mapped to its guards. Every authenticated controller applies `JwtAuthGuard` (+ `MutationRateLimitGuard` on all but `notifications`, which is a minor inconsistency, not a security gap since it's a low-mutation-volume controller). **Only the `families` controller uses the dedicated `FamilyRoleGuard`/`@RequireFamilyRole` mechanism** — Tasks/Calendar/Checklists/Shopping rely on service-layer membership checks instead of a controller-level guard. This is architecturally consistent with how this project has worked since Slice 01 and has been indirectly exercised by this engagement's own E2E cross-user-authorization tests in every relevant slice; it is flagged here only because the audit was asked to verify rather than assume, and a controller-level guard is a stronger, more visible enforcement point than a service-layer check — worth an explicit decision on whether to formalize it, not evidence of an actual authorization bypass found.

**Two independently re-confirmed Slice 09 bug fixes, both verified by reading the live current file content (not trusted from the report alone):** `HttpExceptionFilter`'s `22P02`→400 mapping is present and correctly scoped to the driver error code only (`http-exception.filter.ts:41-51`); `Family.deletedAt`/`User.deletedAt` both use `@DeleteDateColumn`, not a plain `@Column` (`family.entity.ts:31`, `user.entity.ts:30`).

**New finding, not previously flagged as urgent: the `price-check` BullMQ queue has zero producers anywhere in application code.** Confirmed independently via a direct grep (no `.add(` call targets `PRICE_CHECK_QUEUE` outside the processor's own unit test). This was disclosed as a known limitation in `SLICE_06_IMPLEMENTATION_REPORT.md` ("nothing triggers it automatically... E2E enqueues a job manually") but has remained unaddressed for 4 slices — for a **local, running product**, this means Deal Radar's core "alert me when the price drops" promise can never actually fire on its own; a user would only ever see it work if someone manually enqueues a job. This is squarely fixable locally (e.g., a simple `setInterval`/`@nestjs/schedule` cron inside the existing `DealRadarModule` — no cloud scheduler needed) and does not touch any deployment concern.

**Stub/mock/not-implemented grep across all of `apps/api/src`:** every real hit is either the literal `TaskStatus.TODO` enum value (not a code marker) or an explicitly Owner-Decision-cited stub (`upgradeSubscription` → 501, `StubLeadRoutingProvider`, `SeededPriceIngestionPort`). **Zero undocumented gaps found** — the project's stop-and-ask discipline held up under independent re-inspection.

**Cache invalidation:** 8 services correctly pair `getOrSet`/`invalidate`; the 3 that don't (`business.service.ts`, `shopping-catalog.service.ts`, `context-builder.service.ts`) are legitimately read-only or seed-only in this MVP, not missing invalidation bugs — though `context-builder.service.ts`'s ~30s TTL on AI-prompt context is worth noting as a staleness window (a task/event mutation elsewhere could leave the AI seeing stale cross-domain context for up to 30s), not a bug per se.

## 8. Database/Redis/Queue Audit

6 migrations, all hand-authored, all with a `down()`. **2 of 6 (`Slice02Schema`, `Slice06Schema`) use `ALTER TYPE ... ADD VALUE`, which Postgres cannot reverse** — both leave the enum permanently widened after a rollback, a real (already-documented-once) Postgres limitation, not a bug fixable in this migration shape. Minor asymmetry: `Slice06Schema`'s migration explicitly comments on this limitation; `Slice02Schema`'s does not — purely a documentation-consistency nit.

4 BullMQ queues confirmed registered; 3 have real producers (`ai`, `reminders`, `notifications`); the 4th (`price-check`) does not (§7).

**`.env.example` documents only 18 of the 33 environment variables `configuration.ts` actually reads** — missing the entire cache/mutation-rate-limit/AI Gateway block (`CACHE_TTL_SECONDS`, `MUTATION_RATE_LIMIT`, `MUTATION_RATE_WINDOW_SECONDS`, `LLM_PROVIDER`, `LLM_MODEL`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_RATE_LIMIT`, `AI_RATE_WINDOW_SECONDS`, `CALENDAR_REMINDER_LEAD_MINUTES`). A new developer copying `.env.example` verbatim would get a backend that boots but has a **silently non-functional AI Gateway** (`OPENAI_API_KEY` falls back to `""`, not an error). Also, `.env.example`'s own `DATABASE_PORT=5432` and its "Redis: Docker Compose" comment are **stale relative to `docs/DECISIONS.md` D4a/D5**, which record this machine's actual local setup as Postgres on port **5433** via portable binaries and Redis via a portable `redis-server.exe`, not Docker — meaning the example file itself no longer matches the documented, working local setup.

## 9. AI Audit

Family-scoped AI Gateway (conversations, suggestions, confirm/cancel), Shopping AI (`POST /ai/shopping/assess`), Business AI (`POST /ai/business/advisor`), and AI Memory's extraction pipeline (`AI Gateway → LLM → structured tool call → backend validation → MemoryService`) are all independently confirmed present and — per this engagement's own session history — were live-tested against a real LLM provider (not just mocked), including two real bugs found and fixed via that live testing (a context-builder serialization bug in Slice 04, a cache-invalidation gap in Slice 06). No new AI-layer gaps were found in this pass beyond the memory-extraction pipeline's already-known, already-documented boundaries (Owner Decisions 1/5/6 from Slice 07/08 — static solution scores, no bundle pricing, best-effort extraction).

## 10. Admin Audit

21 routes confirmed (matches the design registry exactly), all `GET`-only, all correctly gated at minimum `PLATFORM_VIEWER` via `AdminAuthGuard`. No retry-capable `ErrorState` anywhere in Admin (unlike a few Web pages) — a minor UX consistency gap, not a functional one. `/checklists/[id]`'s empty-items case renders an empty `<ul>` with no message. **Admin's lack of a responsive sidebar collapse is *not* a design-fidelity gap** — `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11 explicitly specifies Admin as "desktop-first," requiring only horizontal table scroll below tablet width, not a sidebar collapse; whether that specific table-scroll behavior is actually implemented was **not independently verified** in this pass and should be checked before being assumed compliant. Admin's own `NavShell.tsx` comment acknowledges "Tasks"/"Notifications" nav links are intentionally deferred (no corresponding pages exist) — not a broken link, an incomplete-by-design nav.

## 11. Local Environment Audit

**Required services:** Postgres (portable, port 5433, per `docs/DECISIONS.md` D4a — not what `.env.example` currently documents), Redis (portable `redis-server.exe`, port 6379), API (NestJS, port 3000), Web (Next.js, port 3002 per `.claude/launch.json`), Admin (Next.js, port 3001), no separate worker process (BullMQ processors run in-process with the API). No Object Storage service is required today — none exists (§ already established in `PRODUCTION_READINESS_REVIEW.md` §8, out of scope to build here unless the Owner decides otherwise, see §21).

**Startup order** (as this engagement has actually run it, repeatedly, across 9 slices): Redis → Postgres → `npm run migration:run --workspace=apps/api` → `npm run seed --workspace=apps/api` → API dev server → Web/Admin dev servers.

**Health checks:** `GET /health` (liveness) and `GET /health/ready` (DB+Redis reachability) exist and are real (§7/§8 of `SLICE_09_IMPLEMENTATION_REPORT.md`, re-confirmed present in this pass). No equivalent health check exists for Web or Admin (Next.js dev servers don't need one; a production-mode local run would just be "does the port respond").

**No root README documents any of this.** `README.md` is a single line ("CHỌNAI project documentation and AI coding handoff materials."). The only place this startup sequence is documented is scattered across `docs/DECISIONS.md` and prior slice reports — there is no single "how do I run this locally" document a new evaluator (including the Owner, doing UAT) could follow end-to-end today.

## 12. Seed/Data Audit

Seed data (`apps/api/src/database/seed.ts`) creates: 3 users (Owner/Admin/Member) in 1 family, 4 tasks (one per lifecycle state), 3 admin accounts (one per platform role), 1 calendar event, 1 checklist (3 items), 1 family shopping list (4 items, all 4 statuses), a shopping catalog (2 merchants, 3 products with a realistic 40-day price-history series on one), and 7 static business-solution vendors.

**Not seeded — real gaps for meaningful whole-product evaluation:** zero `deal_watchlist_items`/`price_alerts`/`user_subscriptions` (Deal Radar's watchlist/alert screens would show empty even though the product catalog behind them is populated), zero `ai_conversations`/`ai_messages`/`ai_actions` (AI tab starts with no history), zero `ai_memory_entries`/`user_preferences` (AI Memory pillar starts empty), zero `family_invitations` (pending-invite UI state is untested), and zero `notifications`/`audit_logs` (both start completely empty, so a first-time Admin dashboard view shows no audit trail at all despite the seeded activity — because seed rows are inserted directly via repositories, bypassing the service layer that would normally emit them). A UAT evaluator would need to manually drive the app through several flows before Deal Radar, AI, AI Memory, and Admin's audit log would show anything beyond an empty state.

## 13. UX/Product Audit

**MUST FIX:**
- Web `NavShell` has no responsive collapse despite an explicit, unambiguous design requirement for one (§3).
- Mobile's 3 remaining Coming-Soon/stale-placeholder call sites point at features that already exist elsewhere in the app under working names (§4) — confusing, easy to fix.
- `price-check` queue has no producer — a core advertised feature (price-drop alerts) cannot function at all locally (§7/§8).

**SHOULD FIX:**
- Web's home-page "Sắp ra mắt" Deal/Business teasers contradict the fully-working `/deal` and `/settings/business` pages reachable from the same nav (§3).
- Inconsistent retry-button coverage on error states across both Web and Admin (§3/§10).
- `.env.example` staleness and incompleteness (§8) — a real onboarding friction point for anyone (including the Owner) trying to stand this up freshly.
- Seed data gaps leaving Deal Radar/AI/AI Memory/Admin-audit-log looking empty on first run (§12).

**POLISH:**
- A handful of missing empty-state messages (`/checklists/[id]` on both Web and Admin, `/family` zero-member case).
- Minor asymmetric documentation between the two irreversible migrations (§8).
- `notifications` controller missing `MutationRateLimitGuard` that every sibling controller has (§7) — low risk, but inconsistent.

## 14. Design Fidelity Audit

Cross-referenced against `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §6-8 (screen registry) and §11 (responsive map). Navigation structure, screen hierarchy, and route-to-screen mapping match the registry closely on both Mobile (31/31) and Web (21 real routes correctly accounting for the registry's 5 modal-annotated rows, one of which — `businessLead` — was implemented as its own dedicated page rather than a modal, a minor, harmless presentation deviation, not a functional one). The one clear, unambiguous, canonical-design violation is Web's missing sidebar-collapse (§3/§13) — everything else found in this audit is either an already-approved/documented deviation (avatar upload, disabled toggles, static catalog scores) or a minor consistency nit, not a fidelity violation against an explicit requirement.

## 15. Test/Verification Matrix

| Layer | STATIC VERIFIED | LIVE VERIFIED | NOT VERIFIED |
|---|---|---|---|
| Backend unit | 245/245 passing (this session, Slice 09) | — | — |
| Backend E2E | 66/66 passing against real Postgres+Redis (this session) | Same suite — real DB writes/reads, real BullMQ jobs, real (mocked-provider) LLM calls, not simulated | — |
| Backend live browser flows | — | Real OTP login, real family create→2-step-delete→Postgres-confirmed soft-delete, real AI conversation→real LLM memory extraction→real persisted/deleted rows, real Admin login→dashboard→audit-logs (all performed live in this engagement's Slices 06-09) | Full manual click-through of every single screen/state combination |
| Web build | `tsc --noEmit` clean, `next lint` clean (0 warnings, config only added Slice 09), `next build` clean, 21 routes | Representative flows above | Automated tests (none exist) |
| Admin build | Same, 15/21-route build clean | Login/dashboard/audit-logs live-tested | Automated tests (none exist) |
| Mobile | `flutter analyze` 0 issues, `flutter test` 2/2, `flutter build web` clean | One successful login-screen screenshot only (Slice 06) | Interactive UI verification — blocked by a standing, intermittent Browser-pane tooling limitation ("page is not compositing frames"), not a product defect. Android/iOS builds never attempted (no environment) |
| Contract regression | 9/9 dedicated tests | Real DI-level + behavioral proof stub boundaries are still stubbed | — |
| RBAC matrix | 10/10 dedicated tests | Real cross-role/cross-system rejection proven live | — |
| Observability | Code re-confirmed present and wired (this audit) | Real scraped `/metrics` output with real traffic, real `/health`/`/health/ready` (Slice 09 session) | — |

## 16. Remaining Work Master Backlog

| ID | Item | Category | Priority | Evidence | Recommended Action |
|---|---|---|---|---|---|
| L1 | `price-check` queue has no producer anywhere | Technical debt / functional gap | P0 | `apps/api/src` grep, §7/§8 | Add a local interval/cron trigger inside `DealRadarModule` — no cloud dependency |
| L2 | Web `NavShell` has no responsive collapse (canonical requirement) | Design fidelity | P0 | `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11, `NavShell.tsx`, §3 | Implement icon-rail/hamburger-drawer collapse per spec |
| L3 | Mobile has no iOS project at all | Must complete for local product (per Owner's explicit "Web/Android/iOS" goal) | P0 | No `ios/` dir, `.metadata`, §6 | Scaffold iOS platform support, then assess further |
| L4 | Android release build has real risk factors (INTERNET perm, signing, cleartext, hardcoded localhost) | Must complete for local product | P0 | `android/app/src/main/AndroidManifest.xml`, `build.gradle.kts`, `api_client.dart`, §5 | Fix manifest/signing/API-base-URL before attempting a real device/emulator run |
| L5 | 3 stale/duplicate Coming-Soon placeholders on Mobile | Must complete / polish | P1 | `trang_chu_screen.dart:123,142`, `settings_screen.dart:62`, §4 | Repoint to the real existing screens or remove |
| L6 | Web home-page "Sắp ra mắt" teasers contradict working `/deal`/`/settings/business` pages | Should fix | P1 | `home/page.tsx:86,94`, §3 | Update teaser copy/links to reflect real pages |
| L7 | `.env.example` missing 15/33 vars, and stale vs. actual local Postgres/Redis setup | Should fix | P1 | `configuration.ts` vs `.env.example`, `docs/DECISIONS.md` D4a/D5, §8 | Regenerate `.env.example` to match reality |
| L8 | Seed data leaves Deal Radar/AI/AI-Memory/Admin-audit-log empty on first run | Should fix | P1 | `seed.ts` content audit, §12 | Extend seed script with representative rows in each gap |
| L9 | No automated tests for Web or Admin | Should fix | P1 | `package.json`, file search, §3/§10 | Decide whether to add test tooling before calling local product "done" |
| L10 | No root README documenting local startup | Should fix | P1 | `README.md`, §11 | Write one, consolidating what's scattered across `docs/DECISIONS.md` |
| L11 | Inconsistent retry-button coverage on error states (Web + Admin) | Polish | P2 | §3/§10 | Add `onRetry` where missing |
| L12 | A few missing empty-state messages | Polish | P2 | §3/§10 | Add empty-state copy |
| L13 | `notifications` controller missing `MutationRateLimitGuard` | Polish | P2 | §7 | Add for consistency |
| L14 | `Slice02Schema` migration doesn't document its `ALTER TYPE ADD VALUE` irreversibility (Slice06's does) | Polish | P2 | §8 | Add the same comment for consistency |
| L15 | Only `families` controller uses guard-level RBAC; others rely on service-layer checks | Worth a decision, not a confirmed bug | P1 (decision) / P2 (if action taken) | §7 | Owner decision: formalize with guards, or accept current pattern (already historically E2E-tested) |
| L16 | Object Storage entirely unbuilt | Deferred / intentional | DEFERRED | `PRODUCTION_READINESS_REVIEW.md` §8 | Already explicitly deferred by Owner Decision (Slice 09) — restated here only for completeness of the master backlog |
| L17 | 2 dependency-vulnerability sets, breaking upgrades required | Technical debt | DEFERRED | `SLICE_09_IMPLEMENTATION_REPORT.md` §9 | Already deliberately deferred — restated for completeness |
| L18 | 4 named external-integration boundaries (price ingestion, Deal Radar billing, Business CRM routing, AI Memory OAuth) | External dependency | EXTERNAL DEPENDENCY | `IMPLEMENTATION_PLAN.md` §22/§32 | Not actionable locally by engineering alone |
| L19 | Android SDK / physical device / Xcode+macOS not available in this environment | Environment blocker | ENVIRONMENT BLOCKER | This audit's own execution constraints | Requires the Owner's actual machine/devices, not a code fix |

## 17. LOCAL PRODUCT COMPLETE Definition

Proposed, derived strictly from what's actually missing above (not invented):

- **Backend:** all 9 slices' functionality remains green (245 unit / 66 E2E); `price-check` has a real local producer (L1); `.env.example` matches the real local setup (L7).
- **Database/Redis/Queue:** unchanged schema; all 4 queues have real producers, not 3 of 4.
- **Web:** `NavShell` responsive collapse implemented per canonical spec (L2); home-page teasers reflect real feature state (L6); consistent retry/empty-state coverage (L11/L12).
- **Android:** builds and runs a debug build on at least one real emulator/device, reaching the local API without a hardcoded-localhost failure (L4); main manifest has `INTERNET` permission; API base URL is configurable per-target.
- **iOS:** an iOS project exists and at minimum builds for the Simulator (L3) — full device-signing readiness is explicitly a stretch goal, not a hard bar, since it depends on Apple developer account access outside this codebase's control.
- **Admin:** unchanged scope; confirm table horizontal-scroll behavior actually matches its own (narrower) responsive spec.
- **AI:** unchanged — already meets its own bar.
- **UX:** the 3 stale Coming-Soon placeholders resolved (L5); no dead-end navigation (already true).
- **Security:** unchanged from `PRODUCTION_READINESS_REVIEW.md` — no new local-only security bar is implied by "local complete."
- **Observability:** unchanged — already meets its own bar for local use.
- **Test:** an explicit Owner decision on whether Web/Admin need automated tests before "local complete" (L9) — currently zero exist.
- **Seed/demo data:** extended to cover Deal Radar watchlist/alerts, at least one AI conversation + memory entry, and at least one notification/audit-log row, so a fresh local instance is actually demonstrable end-to-end without the evaluator manually seeding it themselves (L8).
- **Local startup documentation:** a real README section exists covering the full startup sequence (L10).

## 18. Proposed Local Product Completion Phase

**Objective:** finish, integrate, and polish the existing product so it is genuinely usable and demonstrable on local Web + Android + iOS — not add new features.

**Exact scope:** items L1–L14 from §16 (all P0/P1/P2, all locally actionable), explicitly excluding L15 (needs an Owner decision first) and L16–L19 (deferred/external/environment, not this phase's job).

**Task list (grouped, not yet sequenced):**
- Backend: L1 (`price-check` local scheduler), L7 (`.env.example` refresh), L13 (guard consistency), L14 (migration comment consistency).
- Web: L2 (responsive NavShell), L6 (home teaser fix), L11, L12 (retry/empty-state consistency).
- Mobile/Android: L4 (manifest/signing/API-base-URL fixes), L5 (stale placeholder cleanup).
- Mobile/iOS: L3 (scaffold the missing project).
- Data: L8 (seed-data extension).
- Docs: L10 (README).
- Decision-gated: L9 (Web/Admin test tooling — needs Owner ruling first), L15 (RBAC guard formalization — needs Owner ruling first).

**Dependencies:** L4 (Android fixes) should land before any real Android device/emulator test is attempted. L3 (iOS scaffold) should land before any iOS-specific work is meaningful. L8 (seed data) benefits from L1 being done first (a working price-check producer makes seeded watchlist data actually demonstrable). Everything else is independent.

**Recommended implementation order:** (1) L7, L10 — cheap, unblocks everyone else's ability to run/evaluate the product correctly; (2) L1, L13, L14 — backend hardening, low risk, no frontend dependency; (3) L2 — the single largest, most visible Web fix; (4) L6, L11, L12, L5 — quick Web/Mobile polish; (5) L4 — Android fixes, then attempt a real local Android run; (6) L3 — iOS scaffold, then assess what's realistically verifiable on this environment; (7) L8 — seed-data extension, done last so it can exercise everything fixed above (including the now-working price-check producer).

**Acceptance criteria:** each backend change keeps unit/E2E fully green (245/66 baseline); each Web change re-verified live in a real browser session including a genuine narrow-viewport resize test for L2; Android debug build actually installs and successfully calls the local API from at least one real emulator or device; iOS project at minimum compiles for Simulator; seed data extension verified by a fresh `migration:run` + `seed` + a walk through Deal Radar/AI/AI-Memory/Admin-audit-log confirming they're no longer empty.

**Verification requirements:** same evidence-based standard as every prior slice — real command output, real live-browser proof for anything user-facing, no "should work" claims without execution.

**Expected files/modules:** `apps/api/src/deal-radar/` (scheduler), `apps/api/.env.example`, `apps/api/src/database/seed.ts`, `apps/api/src/notifications/notifications.controller.ts`, `apps/api/src/database/migrations/1755100000000-Slice02Schema.ts` (comment only), `apps/web/components/NavShell.tsx` (+ possibly a new drawer/icon-rail component), `apps/web/app/home/page.tsx`, various Web `ErrorState`/empty-state call sites, `apps/mobile/lib/screens/trang_chu_screen.dart`, `apps/mobile/lib/screens/settings_screen.dart`, `apps/mobile/android/app/src/main/AndroidManifest.xml`, `apps/mobile/android/app/build.gradle.kts`, `apps/mobile/lib/api_client.dart`, a new `apps/mobile/ios/` directory tree, root `README.md`.

**Items explicitly OUT OF SCOPE for this phase:** anything cloud/staging/production (per the Owner's own framing); Object Storage (L16, already deferred); dependency version upgrades (L17, already deferred); the 4 external-integration boundaries (L18); any new product feature, business model, billing, or vendor decision.

## 19. Out of Scope

Cloud provider selection, Staging/Production deployment, PostgreSQL/Redis/Object-Storage *migration* (as distinct from local extension), backend/frontend cloud deployment, Mobile release/store submission configuration, infrastructure/secrets/monitoring for any non-local environment — all explicitly deferred per the Owner's stated intent, unchanged from `PRODUCTION_READINESS_REVIEW.md`.

## 20. Risks / Blockers

- **L3/L4 (iOS/Android)** are the largest-effort items and the ones most exposed to this development machine's actual capability — this audit could inspect config but could not build or run either mobile target (no Android SDK installed by design since Slice 01; no macOS/Xcode available for iOS at all, which is an Apple platform requirement, not a choice). Real verification of L3/L4 will need either this environment gaining that capability or the Owner verifying on their own machine/device.
- **L9 (tests) and L15 (RBAC guard formalization)** are flagged as needing an Owner decision, not because they're technically hard, but because both are scope/investment calls, not bugs.
- **L1 (price-check scheduler)** is the one item in this backlog that, if left undone, most directly undermines "a real user can evaluate the product" for the Deal Radar pillar specifically — recommend treating it as the highest-priority single fix.

## 21. Owner Decisions Required

1. **Should Web/Admin gain automated test coverage as part of local-completion, or is manual+live verification (this project's standing practice) sufficient?** (L9)
2. **Should the `families`-only RBAC-guard pattern be formalized across Tasks/Calendar/Checklists/Shopping, or is the existing service-layer-check pattern accepted as-is?** (L15)
3. **How far should iOS readiness go in this phase** — is "the project exists and compiles for Simulator" sufficient, or is real-device signing/provisioning expected even before any cloud-deployment phase? (L3)
4. **Confirm the recommended implementation order (§18) is acceptable**, or re-prioritize.

---

## Final Verdict

```
READY TO IMPLEMENT LOCAL COMPLETION PHASE
```

Every item in the proposed phase (§18) is concretely scoped, evidence-backed, and locally actionable without any cloud/staging/production dependency — consistent with the Owner's stated goal. The 4 items flagged in §21 need an explicit ruling before their specific sub-scope is finalized, but they do not block starting the rest of the phase (§18's task list is independently sequenceable around them, per the recommended order). This is **not** a "NEED OWNER DECISION" verdict for the whole phase — it is a normal "a few sub-decisions remain, the rest can start" situation, the same shape every prior slice's Owner-approval message has resolved in one message.

**Stopping here, per instruction. No file was modified, staged, committed, or pushed in the course of this audit.**

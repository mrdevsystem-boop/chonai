# SLICE 05 — IMPLEMENTATION REPORT

**Scope:** Cross-Pillar Shell Screens (approved-data only) — Mobile `trangChu`/`toi`/`settings`/`profile` + moving `home` into Gia đình; Web `/home` extension + `/settings` + `/settings/profile`; Admin `/settings`; Backend `PATCH /users/me` (C3, `displayName`/`avatar` only).
**Status:** Implemented and verified against the required standard for the parts that could be — real Postgres, real Redis, real API, real E2E, real browser sessions (Web + Admin) including a real end-to-end `PATCH /users/me` round trip from the UI. **Mobile's new screens could not be live-browser-verified in this environment** (see §8, Known Issues) — that gap is reported honestly, not glossed over. **This report was corrected on 2026-08-20 after Product/Architecture Owner review found the Mobile nav shell was missing the canonical "Deal" tab — see §3a.**
**Date:** 2026-08-20 (implementation) / 2026-08-20 (correction)

---

## 1. Owner decisions this slice implements

- **Decision A (Mobile IA, Option 2 — literal canonical IA):** `trangChu` (top-level, cross-pillar hub) and `home` (Family daily overview) are two separate screens. `home`'s content now lives under "Gia đình", not as the top-level Trang chủ tab.
- **Decision B (Backend):** `PATCH /users/me`, scope strictly limited to `displayName` and `avatar`. No migration (both columns already existed on `users`).
- **Cross-pillar data rule:** Deal Radar, Business (Doanh nghiệp) remain PARTIALLY READY — every reference to them in this slice is an honest "Sắp ra mắt" placeholder using the approved `Card` styling, never fabricated data.

## 2. Backend — `PATCH /users/me`

New module `apps/api/src/users/` (`users.controller.ts`, `users.service.ts`, `users.module.ts`, `dto/update-me.dto.ts`), registered in `app.module.ts`. `JwtAuthGuard` + `MutationRateLimitGuard`; target user is always the JWT's own `sub` (via `@CurrentUser()`) — no `:id` param exists, so "own-user" authorization is structural, not a separate check, matching the existing `GET /auth/me` pattern. `UpdateMeDto` whitelists exactly `displayName` (1–120 chars) and `avatar` (URL string or empty-string-to-clear); no other field is ever accepted. Every update writes a `USER_PROFILE_UPDATE` audit row (`fieldsChanged` list only — never the new values themselves, verified by a dedicated test). No DB migration — `displayName`/`avatar` already existed on `User` entity.

## 3. Mobile navigation (canonical IA correction)

**Before:** 4 tabs — Trang chủ (`HomeScreenBody`, actually the daily-overview `home` screen) / AI / Gia đình / **Thông báo** (a Slice 01/02 deviation — never part of the canonical 5-tab bar).
**After:** 4 tabs — **Trang chủ** (new `TrangChuScreen`, real cross-pillar hub) / AI / **Gia đình** (now includes the `home` daily-overview content at the top, above the existing 5 hub links) / **Tôi** (new `ToiScreen`, profile hub). "Thông báo" is removed as a top-level tab — reachable from Tôi instead, matching `Mobile.dc.html`'s `is.toi` block.

## 3a. CORRECTION (2026-08-20) — the "4-tab" statement above was wrong

**The original mistake:** the first version of this report (and the shipped code) stated *"'Deal' (the canonical 5th tab) is deliberately NOT added... adding the tab now would mean shipping Slice 06 material"* and implemented only **4 tabs** (Trang chủ / AI / Gia đình / Tôi). That reasoning was drawn from a single bullet in `IMPLEMENTATION_PLAN.md`'s Slice 05 block (the **Frontend** line, which lists `trangChu`/`toi`/`settings`/`profile` for Mobile but doesn't name `dealRadar`) — without cross-checking it against the rest of the same Slice 05 block.

**The canonical requirement, confirmed by the Product/Architecture Owner and verified directly against three independent canonical sources:** the Mobile bottom nav is exactly **5 tabs, in this order**:

| # | Tab | Screen key | Route |
|---|---|---|---|
| 1 | Trang chủ | `trangChu` | `/` |
| 2 | AI | `ai` | `/ai` |
| 3 | Deal | `dealRadar` | `/deal` |
| 4 | Gia đình | `home` (landing screen; calendar/tasks/checklists/shopping/family nest under it) | `/family` |
| 5 | Tôi | `toi` | `/toi` |

Sources: `Mobile.dc.html`'s `SECTION_MAP` + `chrome:"tab"` tags on `trangChu`/`ai`/`dealRadar`/`home`/`toi`; `FINAL_AI_CODING_HANDOFF.md:121` — *"Bottom navigation: **Trang chủ · AI · Deal · Gia đình · Tôi** (5 tabs)"*; `CHONAI_DESIGN_TO_CODE_PACKAGE.md:174` — *"**Mobile:** 5-tab bottom nav — Trang chủ(trangChu) · AI(ai) · Deal(dealRadar) · Gia đình(...) · Tôi(...)"*; and — the one this session had already read but not re-checked closely enough — `IMPLEMENTATION_PLAN.md`'s own Slice 05 **Deliverables** line (nine lines below the Frontend bullet that caused the error): *"Fully navigable **5-tab** Mobile shell and User Web sidebar IA, with **Deal**/Business/Shopping/AI-Memory sections **visibly present but honestly marked not-yet-implemented** until Slices 06–08 land."*

**The correction applied:** added a 3rd destination, "Deal" (`dealRadar`, conceptual route `/deal`), to `nav_shell.dart`, between AI and Gia đình. It renders a new `DealRadarScreen` (`apps/mobile/lib/screens/deal_radar_screen.dart`) — a heading plus the existing `ComingSoonCard` widget, showing "Sắp ra mắt" / "Theo dõi giá và săn deal sẽ sớm ra mắt." **No Deal API, price ingestion/tracking, persistence, billing, Pro subscription, external integration, new DB schema, or new backend module was added** — this is a navigation/shell-only correction, and no backend/API/DB file was touched by it (confirmed via `git status` immediately before and after — only `nav_shell.dart`, the new `deal_radar_screen.dart`, and `nav_shell_test.dart` changed).

`Mobile home`/Family-daily-overview nesting under Gia đình (Decision A's `trangChu`/`home` split) was independently re-verified against the same canonical sources and confirmed **correct as originally implemented** — no change was needed there.

**Test fixed:** `nav_shell_test.dart` previously asserted the incorrect 4-tab state (which is why it didn't catch this) — rewritten to assert the exact 5-tab order via the `NavigationDestination` widgets' labels (`['Trang chủ', 'AI', 'Deal', 'Gia đình', 'Tôi']`), that "Deal" maps to `selectedIndex == 2` and renders the `DealRadarScreen` coming-soon content, and that every `selectedIndex` transition (0→2→3→4→1→0) is correct.

New screens (post-correction): `deal_radar_screen.dart` (the §3a correction — coming-soon only), `trang_chu_screen.dart` (search bar placeholder — decorative, no search feature is in scope; AI-suggestion chips via `GET /ai/suggestions`; a real "Gia đình" reminder card from `GET /tasks?due=today` + `GET /calendar/events?range=today`; Deal/Doanh nghiệp coming-soon cards), `toi_screen.dart` (avatar+name via `GET /auth/me`; real links to Gia đình/Thông báo/Cài đặt; coming-soon links for AI Memory/Preferences/Doanh nghiệp), `settings_screen.dart` (Xem hồ sơ, disabled "Thông báo đẩy" switch — no push infra exists, static Ngôn ngữ/Giao diện rows, coming-soon "AI & Quyền riêng tư", real Logout), `profile_screen.dart` (editable `Tên` → `PATCH /users/me`, read-only `Số điện thoại`), `coming_soon_screen.dart` (shared honest-placeholder widget). `family_hub_screen.dart` rewritten from `StatelessWidget` to `StatefulWidget` to host the moved-in `home` overview (today's tasks + unread count, unchanged reads). `home_screen.dart` now only holds the top-level `HomeScreen` route wrapper (its old `HomeScreenBody` was moved into `FamilyHubScreen`, not duplicated).

## 4. Web — `/home` extension, `/settings`, `/settings/profile`

Web's `home` was always meant to serve both the daily-overview and cross-pillar-teaser roles (no `trangChu`/`home` split on Web — that split is Mobile-only, per Decision A). `app/home/page.tsx` extended with: `AISuggestion` chips (`GET /ai/suggestions`, tapping navigates to `/ai`), `EventRow`s for today's events (`GET /calendar/events?range=today`), and Deal/Doanh nghiệp coming-soon `Card`s — unchanged tasks/notifications reads preserved. New `app/settings/page.tsx` and `app/settings/profile/page.tsx` (same field set and real `PATCH /users/me` call as Mobile). `components/NavShell.tsx` gained a "Cài đặt" sidebar link.

## 5. Admin — `/settings`

New `app/settings/page.tsx`: avatar + "Admin" label + role, red-outlined Logout — matches `Admin Web.dc.html`'s `is.settings` block exactly (a static, fully read-only screen). `components/NavShell.tsx` gained a "Settings" link.

**Flagged deviation:** `CHONAI_DESIGN_TO_CODE_PACKAGE.md`'s manifest lists `GET /auth/me` as this screen's read, but that route requires a **user** JWT (`JwtAuthGuard`), not an **admin** JWT (Admin uses a separate token/guard system, C15) — and no `GET /admin/auth/me` endpoint exists. Building one is outside Slice 05's approved backend scope ("otherwise existing APIs/reads only"). Resolved by following the raw mockup exactly instead (it needs no live profile fetch) — the admin JWT's `role` claim is decoded client-side for display only (`getCurrentAdminRole()` in `lib/api.ts`, same never-trusted-for-auth pattern as Web's existing `getCurrentUserId()`), not silently built around with a new endpoint.

## 6. Other flagged deviations (documented, not silently resolved)

- `Mobile.dc.html`'s `trangChu` block references a `GET /home/summary` endpoint. It is absent from the reconciled `CHONAI_DESIGN_TO_CODE_PACKAGE.md` manifest and has no matching `OPEN_ISSUES.md` entry (checked "C19" — nothing found) — treated as a stale, unreconciled raw-mockup reference. `TrangChuScreen` composes the same content from already-approved reads instead (`GET /ai/suggestions`, `GET /tasks?due=today`, `GET /calendar/events?range=today`), consistent with the Owner's explicit backend-scope constraint.
- "Thông báo đẩy" (push notifications) renders as a disabled `Switch`/checkbox on both Mobile and Web Settings — no real push infrastructure exists in this project. Shown per the approved layout, never wired to fake behavior.
- No avatar-upload flow exists in this project (no object storage); Mobile/Web Profile screens show initials-only avatars. The API still accepts an `avatar` URL string (per `UpdateMeDto`), just not exposed as an editable field in this UI.
- "AI & Quyền riêng tư" (Settings, Mobile+Web) is a coming-soon stub, not a real screen — no canonical spec exists yet for what it should contain beyond a nav entry point.

## 7. Real bug found and fixed during verification

`apps/mobile/lib/api_client.dart`'s `ApiClient.request` called `jsonDecode(res.body)` unguarded. A non-JSON or empty response body (surfaced by Flutter's test-harness `HttpClient` stub, which always returns an empty `400` body) threw an uncaught `FormatException` instead of the catchable `ApiException` every screen already handles — this would have crashed the whole widget tree on any malformed server response in production too, not just in tests. Fixed by wrapping the decode in try/catch and translating a parse failure into `ApiException('INVALID_RESPONSE', ...)`. Caught by the new `nav_shell_test.dart` smoke test; `flutter analyze` and the full `flutter test` suite re-confirmed clean afterward. Same category as the two real bugs Slice 04's live verification found — not asserted from a passing compile alone.

## 8. Known issues (reported honestly, not resolved by assumption)

- **Mobile screens were not live-browser-verified — this limitation is unchanged by the §3a correction.** No Android/iOS emulator is available in this environment (pre-existing, noted since Slice 01). This session attempted to verify the new screens by serving the `flutter build web` output and driving it with the Browser-pane tooling: login and OTP entry worked once Flutter's accessibility-semantics overlay was enabled, but every subsequent element's reported bounding box was degenerate (`(0,0)`), so scripted taps could not reach them, and `computer{action:"screenshot"}` failed because the Browser pane was not actively displayed (`"the Browser pane is not displayed, so the page is not compositing frames"`) — a hard requirement this session's environment did not satisfy. This applies to the new Deal tab too: its coming-soon content has not been visually confirmed in a real browser/device, only via `flutter test`'s widget-tree assertions. Verification for Mobile therefore rests on `flutter analyze` (0 issues), `flutter test` (2/2, including the corrected nav smoke test asserting the exact 5 canonical tab labels/order and index-switching behavior), and `flutter build web` (clean compile, both before and after the §3a correction) — real evidence, but not the same live-UI standard applied to Web/Admin. Flagging this rather than claiming full parity. **It is also worth noting explicitly: this same live-verification gap is precisely why the missing-Deal-tab error in the original implementation went undetected until the Owner's manual/documentary review — a purely static-evidence verification pass (analyze/test/build) cannot catch an IA/navigation-completeness defect that a real look at the running UI would have caught immediately.**
- **Web/Admin have no ESLint configuration in this repo** (pre-existing gap — `next lint` prompts to create one from scratch, which was not done). Verification relies on `tsc --noEmit` + a production `next build` instead of a lint pass.
- **Two dev-server processes were found orphaned from a prior session** (`nest start --watch`, PIDs 33848/30152, running since 2026-08-19 23:40, together ~2000s CPU). Not stopped — the Owner has not yet responded to a request for confirmation, and they did not affect this slice's correctness.
- **Mid-session, the portable Postgres and Redis dev instances stopped unexpectedly** (no clean-shutdown entry in either's log — likely an environment/power event, not anything this session's commands targeted) and were restarted (`pg_ctl start -D E:\pgdata\chonai`, `redis-server.exe`), along with the API dev server. All regression evidence below was captured **after** that restart, on a fresh full re-run.

## 9. Test results

**Backend unit (Jest):**
```
Test Suites: 21 passed, 21 total
Tests:       169 passed, 169 total
```
162 baseline + 7 new (`users.service.spec.ts`: displayName-only update, avatar-only update, avatar-clear-via-empty-string, field-whitelisting, no-op-on-missing-fields, not-found, audit-metadata-never-leaks-new-values).

**Backend E2E (Jest + Supertest, live Postgres+Redis):**
```
Test Suites: 1 passed, 1 total
Tests:       29 passed, 29 total
```
21 baseline + 8 new (`PATCH /users/me`: unauthenticated-rejected, displayName update visible via `GET /auth/me`, avatar set+clear, two validation-rejection cases, field-whitelisting including a spoofed `role`/`phone` in the request body, own-user JWT scoping between two different users, audit-log row visible via Admin). Re-run twice — once mid-session (29/29), once after the infra restart (29/29) — both fully green, plus one transient unrelated-suite failure (a jest worker killed by unrelated system activity) that reproduced clean in isolation and in the final full run.

**Mobile (`flutter analyze` / `flutter test` / `flutter build web`) — re-run after the §3a correction:**
```
flutter analyze:  No issues found!
flutter test:     2 passed (existing login-screen test + corrected nav_shell_test.dart, now asserting
                   the exact 5-tab order [Trang chủ, AI, Deal, Gia đình, Tôi] and the Deal tab's
                   coming-soon content)
flutter build web: √ Built build\web
```

**Backend/Web/Admin regression, re-confirmed after the §3a correction to verify it introduced no backend/API/DB change (per the Owner's explicit verification requirement):**
```
Backend unit:  169/169 (unchanged)
Backend E2E:   29/29 (unchanged)
Web tsc --noEmit:   clean (unchanged)
Admin tsc --noEmit: clean (unchanged)
```
`git status` immediately before and after the correction confirms only `apps/mobile/lib/nav_shell.dart` (modified), `apps/mobile/lib/screens/deal_radar_screen.dart` (new), and `apps/mobile/test/nav_shell_test.dart` (rewritten) changed — no `apps/api/`, `apps/web/`, or `apps/admin/` file was touched by this correction.

**Web / Admin (`tsc --noEmit` / `next build`):** both clean; Web's build output includes `/settings` and `/settings/profile`; Admin's includes `/settings`.

## 10. Live verification (Web + Admin)

Real OTP login (OTP read directly from Redis, same technique as the E2E suite — the app never logs it), a real family created via the live API, then:
- **Web `/home`:** renders the extended teaser sections — "DEAL DÀNH CHO BẠN" / "DOANH NGHIỆP" coming-soon cards alongside the unchanged tasks-today empty state and "Xem tất cả nhiệm vụ" link.
- **Web `/settings/profile`:** entered a real display name, clicked Lưu → **"Đã lưu."**, reloaded the page → the name persisted (confirmed via a fresh `GET /auth/me`), i.e. a genuine end-to-end `PATCH /users/me` round trip from the UI, not a mocked call.
- **Web `/settings`:** all rows render as specified (disabled push toggle, static Ngôn ngữ/Giao diện, coming-soon AI & Quyền riêng tư, real Logout link to `/settings/profile`).
- **Admin `/settings`:** logged in as `admin@chonai.dev`, page shows avatar + "Admin" + **PLATFORM_ADMIN** (decoded from the real admin JWT) + Logout; clicking Logout actually cleared the session and redirected to `/login`.

## 11. Files changed

```
Modified:
  apps/admin/components/NavShell.tsx
  apps/admin/lib/api.ts
  apps/api/src/app.module.ts
  apps/api/test/app.e2e-spec.ts
  apps/mobile/lib/api_client.dart          (bug fix, §7)
  apps/mobile/lib/nav_shell.dart           (§3a correction: added the Deal tab)
  apps/mobile/lib/screens/family_hub_screen.dart
  apps/mobile/lib/screens/home_screen.dart
  apps/web/app/home/page.tsx
  apps/web/components/NavShell.tsx

Added:
  .claude/launch.json                       (dev-server preview config, this session's tooling only)
  apps/admin/app/settings/page.tsx
  apps/api/src/users/                       (controller, service, module, dto)
  apps/mobile/lib/screens/coming_soon_screen.dart
  apps/mobile/lib/screens/deal_radar_screen.dart  (§3a correction)
  apps/mobile/lib/screens/profile_screen.dart
  apps/mobile/lib/screens/settings_screen.dart
  apps/mobile/lib/screens/toi_screen.dart
  apps/mobile/lib/screens/trang_chu_screen.dart
  apps/mobile/test/nav_shell_test.dart
  apps/web/app/settings/page.tsx
  apps/web/app/settings/profile/page.tsx
```
No database migration. No new dependencies. Working tree confirmed free of build artifacts (`build/`, `.dart_tool/`, `tsconfig.tsbuildinfo` all excluded/removed) before this report was written.

## 12. Constraints honored

Worked only within Slice 05 scope; Slice 06 not started. Not committed — **awaiting Product/Architecture Owner review and explicit approval of this report before any commit.**

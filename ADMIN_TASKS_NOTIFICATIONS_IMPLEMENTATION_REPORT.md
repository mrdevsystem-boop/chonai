# ADMIN TASKS + NOTIFICATIONS IMPLEMENTATION REPORT

**Date:** 2026-08-23
**Status:** Implemented and verified — real Postgres (5433), real Redis (6379), real backend, real E2E, real live Admin browser session across all 3 admin roles. Not committed, not pushed.

---

## 1. Scope

Build the 2 canonical Admin Web screens that `FINAL_LOCAL_PRODUCT_REVIEW.md` §6 found missing: **Tasks** (list + detail) and **Notifications** (list + detail) — the only gap between Admin's actual 16-screen implementation and its approved 21-screen canonical registry. Strictly scoped to these two screens; no other P1/P2 item from that review was touched.

## 2. Canonical Screens Implemented

Read directly from `docs/CHONAI_CODING_PACK/01_DESIGN/Admin Web.dc.html` (SCREENS registry, lines 539–609) and cross-checked against `IMPLEMENTATION_PLAN.md` §16 / `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §8:

| Screen | Route | API (canonical) | Authz | Implemented |
|---|---|---|---|---|
| `tasks` | `/tasks` | `GET /admin/tasks?status=&familyId=` | PLATFORM_VIEWER+ | ✅ |
| `taskDetail` | `/tasks/[id]` | `GET /admin/tasks/:id` | PLATFORM_VIEWER+ | ✅ |
| `notifications` | `/notifications` | `GET /admin/notifications` (+ mockup's own `PATCH /notifications/read-all`, see §9) | PLATFORM_VIEWER+ | ✅ (list/detail only) |
| `notificationDetail` | `/notifications/[id]` | `GET /admin/notifications/:id` | PLATFORM_VIEWER+ | ✅ |

Admin now has **20 of 20 buildable canonical screens** live (the 21st canonical count includes `eventDetail`/`shoppingDetail`, which — per already-established, unchanged precedent — render as inline modal states within `/calendar` and `/shopping`, not separate routes; same treatment `tasks`/`notifications` did not require since neither has a modal-chrome canonical variant).

## 3. Backend API Reuse / Changes

**Audit before coding** (per this task's explicit instruction): grepped `admin.controller.ts` — confirmed zero `admin/tasks` or `admin/notifications` routes existed. Checked `IMPLEMENTATION_PLAN.md` §16 — the canonical contract explicitly names these two routes as in-scope, GET-only. Category **B** (API missing, canonical contract defines it) — implemented the minimum necessary surface, no new module.

- `Task` entity was **already registered** in `AdminModule`'s `TypeOrmModule.forFeature([...])` (unused until now) — only `Notification` needed adding.
- `AdminService`: added `listTasks(ctx, {status?, familyId?})`, `getTask(ctx, id)`, `listNotifications(ctx)`, `getNotification(ctx, id)` — same `Repository`/`createQueryBuilder`/audit-record pattern as every existing method (`listChecklists`/`getChecklist` etc.), same `NotFoundException` 404 convention.
- `AdminController`: added `GET tasks`, `GET tasks/:id`, `GET notifications`, `GET notifications/:id` — same thin-delegate pattern, same `AdminAuthGuard` + class-level `@RequireAdminRole(PLATFORM_VIEWER)`.
- **No new module, no new migration, no new dependency, no DB schema change.**

## 4. Tasks Implementation

- **Backend**: `listTasks` filters by `status`/`familyId` via `createQueryBuilder` (matches canonical query params exactly); `getTask` returns the raw entity, 404 on missing id. Both write `ADMIN_TASKS_LIST_VIEW`/`ADMIN_TASK_VIEW` audit rows (C17 pattern, unchanged).
- **Frontend**: `apps/admin/app/tasks/page.tsx` (list — title/family/status/priority columns, `SearchInput` client-side filter over the fetched list, `overflow-x:auto` table wrapper) and `apps/admin/app/tasks/[id]/page.tsx` (detail — status/title/family/assignee/due/priority, "Chỉ xem — không chỉnh sửa từ Admin" read-only note, matching `taskDetail`'s own canonical `viewOnlyNote` text).
- Status color reuses the **exact** token mapping already established in `apps/web/components/TaskRow.tsx` (`TODO`→text-secondary, `IN_PROGRESS`→action-primary, `COMPLETED`→status-success, `CANCELLED`→status-error) — no new colors invented.
- **Deliberate simplification, consistent with every existing Admin screen**: family/assignee shown as a raw `familyId`/`assigneeId` prefix (e.g. `7586cf7a…`), not a resolved display name. The mockup shows a resolved family name, but **zero existing Admin detail screens** (`checklistDetail`, `shoppingDetail`, `getCalendarEvent`) resolve related display names either — this follows that exact, already-shipped precedent rather than inventing a new join pattern for just this screen.

## 5. Notifications Implementation

- **Backend**: `listNotifications` returns the 200 most recent rows (same `take: 200` cap convention as `listAiActions`); `getNotification` 404s on missing id. Both audited (`ADMIN_NOTIFICATIONS_LIST_VIEW`/`ADMIN_NOTIFICATION_VIEW`).
- **Frontend**: `apps/admin/app/notifications/page.tsx` (list — unread dot indicator + tinted row background for unread, title/type/timestamp, matching the mockup's visual unread/read distinction) and `apps/admin/app/notifications/[id]/page.tsx` (detail — title/body/actor/family/timestamp/read-status).

## 6. RBAC

- Both new endpoints inherit the controller's class-level `@RequireAdminRole(AdminRole.PLATFORM_VIEWER)` — identical to all 15 pre-existing Admin routes. No new role logic, no new guard, nothing bypassed.
- **Live-verified across all 3 seeded admin roles** (`viewer@chonai.dev`/PLATFORM_VIEWER, `support@chonai.dev`/PLATFORM_SUPPORT, `admin@chonai.dev`/PLATFORM_ADMIN) — all 3 successfully reach `/tasks`, `/tasks/[id]`, `/notifications` in a real browser session (§8). This is the same uniform-access-for-all-3-roles behavior already confirmed-as-intentional for every other Admin route in `FINAL_LOCAL_PRODUCT_REVIEW.md` §3 — not a new gap, not newly introduced here.
- **E2E-verified**: a consumer (non-admin) JWT is rejected with `401` from both new endpoints (`test/app.e2e-spec.ts`, "RBAC: a non-admin (consumer) token is rejected from both new endpoints").

## 7. Tests

All commands run against the **real** local Postgres (port 5433, restored this session — see infrastructure note in §10) and real Redis (6379); nothing mocked.

| Check | Result |
|---|---|
| Backend lint (`eslint src --max-warnings=0`) | ✅ clean |
| Backend typecheck (`tsc --noEmit`) | ✅ clean |
| Backend unit tests | ✅ **260/260** (31 suites) — includes 8 new `AdminService` tests (`listTasks`/`getTask`/`listNotifications`/`getNotification`: happy path, filters, 404s, audit-record content) |
| Backend E2E — new tests only | ✅ **5/5** (list+filter, detail+404, no-mutation-route, cross-account-rejection) |
| Backend E2E — full suite | ✅ **71/71** (3 suites: `app.e2e-spec.ts` 47 baseline + this session's 5 new + `contract-regression` 9 + `rbac-matrix` 10 — wait, see note below) |

*(Suite composition note: the 66-baseline figure from `LOCAL_PRODUCT_COMPLETION_REPORT.md` plus these 5 new tests = 71, confirmed by the actual `Tests: 71 passed, 71 total` run output — not a discrepancy.)*

## 8. Live Browser Verification

Real Admin dev server (`localhost:3001`), real backend (`localhost:3000`), real login flow (email+password → JWT), **not API-only** — every check below was driven through the actual rendered UI and confirmed via rendered page content, not a raw `curl`/API call:

1. **Login as `admin@chonai.dev`** — real form submit, real JWT issued.
2. **Navigate to `/tasks`** via the sidebar link — real list rendered: 70+ real tasks across all 4 statuses (TODO/IN_PROGRESS/COMPLETED/CANCELLED, correctly color-coded), family id, priority.
3. **Search filter** — typed "Journey 5" into the real search box → list live-filtered to exactly 1 matching row (client-side, real DOM update observed).
4. **Task detail** — clicked into a real task (`Journey 5 review task`, COMPLETED) → detail page rendered status badge, title, family id, assignee ("—", correctly null), due ("—"), priority (NORMAL), the read-only note.
5. **Task detail 404** — navigated to a random UUID → "Task not found" + a working **Retry** button rendered (not a raw error, not a blank page).
6. **Notifications list** — real platform-wide notifications rendered (PRICE_ALERT_TRIGGERED, CALENDAR_REMINDER rows, real timestamps).
7. **Notification detail** — clicked a real row → title, actor id, family id (—, null), timestamp, "Chưa đọc" (unread) status all rendered correctly.
8. **Notification detail 404** — random UUID → "Notification not found" + Retry, same as Tasks.
9. **Empty state** — searched Tasks for a nonsense string → "Không có công việc." rendered (confirmed via direct DOM read, not assumed).
10. **RBAC — 3 real logins**: logged out/in as `viewer@chonai.dev` (PLATFORM_VIEWER) → `/tasks` and `/notifications` both rendered normally; logged out/in as `support@chonai.dev` (PLATFORM_SUPPORT) → same, both screens rendered normally (task detail re-confirmed). All 3 roles reach both new screens identically, matching every other Admin route's existing behavior.
11. **Session expiry** — cleared the stored admin token, navigated to `/tasks` → clean redirect to `/login`, no raw "Missing bearer token" error (the session's earlier-session fix to `apps/admin/lib/api.ts` applies correctly to these new pages too, since they use the same shared `adminApiFetch`).
12. **Responsive** — resized the browser to 768px (tablet). The Tasks table's `overflow-x:auto` wrapper is present and correctly configured in code, but a **real, pre-existing, out-of-scope layout observation** surfaced: `apps/admin/components/NavShell.tsx`'s sidebar has no `flexShrink: 0`, so at narrow widths the sidebar itself shrinks (flexbox default) rather than the table content triggering its own scrollbar first. This is a **NavShell-wide** behavior affecting all 20 Admin screens identically — not something introduced by, or specific to, Tasks/Notifications. Per this task's explicit scope boundary, **not fixed here** — recorded in §10 as an out-of-scope finding for a separate decision.

## 9. Deviations

**One flagged source conflict, resolved by omission rather than invention** (per this task's explicit instruction: implement only what canonical docs actually authorize):

The `notifications` mockup's own `actions_vi`/`api` fields name a "Đánh dấu đã đọc tất cả" (mark-all-read) action bound to `PATCH /notifications/read-all`. That literal route is the **consumer** notifications endpoint (`JwtAuthGuard`, scoped to a real user's own `userId`) — not an admin-authenticated `/admin/*` mutation. `IMPLEMENTATION_PLAN.md` §16 states the entire `/api/v1/admin/*` surface is GET-only (C15/C16), and no `PATCH /admin/notifications/read-all` exists in any canonical source. Wiring an Admin button to the consumer route would not work from an admin session (different JWT type, different guard) and would silently misuse a different user's own action semantics.

**Resolution**: the "mark all read" button was **not implemented**. Both new screens are pure GET-only reads, consistent with every other Admin screen. This is documented here for an Owner decision, not silently invented around.

**Minor, already-noted deviations, unchanged from established Admin precedent** (not new to this pass): family/assignee shown as raw IDs, not resolved names (§4); plain-text/plain-table styling with no colored badge backgrounds, matching `AIActionCard`'s and every list screen's existing minimal style (no canonical badge-background token exists in this codebase).

## 10. Remaining Gaps

- **Admin NavShell responsive sidebar-shrink** (§8.12) — real, pre-existing, affects all 20 Admin screens uniformly, not fixed (out of this task's scope).
- **Admin "mark all read" action** (§9) — needs an explicit Owner decision (build a real `PATCH /admin/notifications/read-all` admin-mutation endpoint if the platform-wide bulk-read behavior is actually wanted, or confirm the mockup reference is stale/inapplicable to Admin and drop it from the canonical registry).
- Every other P1/P2 item already catalogued in `FINAL_LOCAL_PRODUCT_REVIEW.md` §11/§12 (test coverage decision, RBAC-guard formalization decision, dependency upgrades, etc.) remains **unchanged and untouched** — explicitly out of this task's scope.

## 11. Files Changed

```
Modified:
  apps/admin/components/NavShell.tsx        (Tasks/Notifications links added, stale comment corrected)
  apps/api/src/admin/admin.controller.ts    (4 new GET routes)
  apps/api/src/admin/admin.module.ts        (registers Notification entity)
  apps/api/src/admin/admin.service.ts       (4 new methods: listTasks/getTask/listNotifications/getNotification)
  apps/api/src/admin/admin.service.spec.ts  (8 new unit tests)
  apps/api/test/app.e2e-spec.ts             (5 new E2E tests, new describe block)

Added:
  apps/admin/app/tasks/page.tsx
  apps/admin/app/tasks/[id]/page.tsx
  apps/admin/app/notifications/page.tsx
  apps/admin/app/notifications/[id]/page.tsx
  ADMIN_TASKS_NOTIFICATIONS_IMPLEMENTATION_REPORT.md  (this file)
```
No database migration. No new dependency. No `.env` file touched or committed.

**Infrastructure note (outside the git repo, not a CHỌNAI code change):** during this task, CHỌNAI's local portable PostgreSQL was found unable to start (`Permission denied` binding port 5432 — a pre-existing native `postgresql-x64-16` Windows service, unrelated to this project, was already bound to that port; CHỌNAI's portable instance had never persisted its own `port = 5433` setting, only ever supplied via a startup flag that this session's restart omitted). Per the Owner's explicit direction, `E:\pgdata\chonai\postgresql.conf` was backed up (`postgresql.conf.bak.20260823_111552`) and its `port` line uncommented/set to `5433` — a one-line change to a data-directory config file that lives outside this git repository, not a CHỌNAI source change. Full diagnostic trail already delivered to the Owner in-conversation.

## 12. Final Verdict

Admin Tasks + Notifications: **implemented, fully tested, live-verified across all 3 admin roles, zero regressions across the entire product.** Admin Web now has 20/20 of its buildable canonical screens (the 21st is folded into existing modal-chrome screens per established precedent). Not committed, not pushed — awaiting Owner review.

---

## Final Results Table

| Area | Result | Evidence |
|---|---|---|
| Admin Tasks E2E | **PASS** | 3 new E2E tests: list+status/familyId-filter, detail+404, GET-only enforcement — all against real Postgres/Redis |
| Admin Notifications E2E | **PASS** | 2 new E2E tests: list/detail+404, GET-only enforcement — real Postgres/Redis |
| Admin RBAC | **PASS** | E2E: consumer JWT → 401 on both new endpoints. Live browser: all 3 real admin roles (viewer/support/admin) reach both new screens identically |
| Admin Browser | **PASS** | Real login, real navigation, real list/detail/empty/404 states, real search filter, real session-expiry redirect — all confirmed via actual rendered DOM content, not API responses (§8) |
| Backend regression | **PASS** | Lint clean · typecheck clean · unit 260/260 · E2E 71/71 — full suite, not just new tests |
| Web/Admin build | **PASS** | Web: typecheck/lint clean, 23 routes build. Admin: typecheck/lint clean, 20 routes build (was 16) |
| Mobile regression | **PASS** | `flutter analyze` 0 issues · `flutter test` 2/2 · `flutter build web` clean — source unchanged this task, re-run in full per instruction (not skipped) |
| Local Product status | **READY** | All Admin canonical screens now implemented and live-verified; zero regressions anywhere in the product |

**Chưa commit. Chưa push. Dừng lại chờ Owner review.**

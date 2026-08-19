# Slice 02 — Readiness Review (Read-Only)

**Status:** Read-only review. No source code, migrations, DB, Redis, infra, or design files were modified to produce this document. Sources re-read for this review: `IMPLEMENTATION_PLAN.md` (§35 Slice 02/03, §8, §12–17), `FINAL_AI_CODING_HANDOFF.md`, `CHONAI_DESIGN_TO_CODE_PACKAGE.md`, `CHONAI_API_DB_CONTRACT.md`, `CHONAI_API_DB_FINAL_REVIEW.md`, `docs/CHONAI_CODING_PACK/01_DESIGN/*`, `family-os-mvp-spec/docs/API.md`/`DATABASE.md`/`ARCHITECTURE.md`, plus a fresh read-only inspection of the actual current repository state (file listing, live DB schema).

---

## 1. Exact Slice 02 scope

Per `IMPLEMENTATION_PLAN.md` §35, verbatim:

> **Slice 02 — Calendar, Checklists, Family Shopping List**
> **Objective:** Complete the remaining approved Family sub-domains left out of Slice 01.

Domains: **Calendar, Checklists, Shopping List** — all three are sub-domains of the single **APPROVED** Family module (`FINAL_AI_CODING_HANDOFF.md` Appendix H: "Family (Tasks/Calendar/Checklist/Shopping-list/Members)" is one READY row). This is explicitly **not** the CHỌNAI Shopping pillar (product search/AI shopping, PARTIALLY READY, gated behind `PriceIngestionPort`) — the design pack itself flags this distinction directly: Admin Web's `shopping` screen is annotated "READY (Family Shopping List, not the CHỌNAI Shopping pillar)."

Out of scope for Slice 02 (confirmed by re-reading §35's own slice boundaries): Family-scoped AI (Slice 04), cross-pillar Home/Profile shell (Slice 05), CHỌNAI Shopping/Deal Radar/Business/AI Memory (Slices 06–08), full audit-logging-on-every-mutation and Redis/queue hardening (Slice 03 — see §3 below).

---

## 2. Screens/routes involved (per `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §6–8)

| Platform | Screen ID | Route | Status |
|---|---|---|---|
| Mobile | `calendar` | `/calendar` | READY |
| Mobile | `createEvent` | `/calendar/create` (sheet) | READY |
| Mobile | `checklists` | `/checklists` | READY |
| Mobile | `checklistDetail` | `/checklists/:id` | READY |
| Mobile | `createChecklist` | `/checklists` (sheet) | READY |
| Mobile | `shopping` | `/shopping` | READY |
| Mobile | `addShoppingItem` | `/shopping` (sheet) | READY |
| User Web | `calendar` | `/calendar` | READY |
| User Web | `createEvent` | `/calendar` (modal) | READY |
| User Web | `checklists` | `/checklists` | READY |
| User Web | `createChecklist` | `/checklists` (modal) | READY |
| User Web | `checklistDetail` | `/checklists/[id]` | READY |
| User Web | `shopping` | `/shopping` | READY |
| User Web | `addShoppingItem` | `/shopping` (modal) | READY |
| Admin Web | `calendar` | `/calendar` (read-only) | READY |
| Admin Web | `eventDetail` | `/calendar` (modal, read-only) | READY |
| Admin Web | `checklists` | `/checklists` (read-only) | READY |
| Admin Web | `checklistDetail` | `/checklists/[id]` (read-only) | READY |
| Admin Web | `shopping` | `/shopping` (read-only) | READY |
| Admin Web | `shoppingDetail` | `/shopping` (modal, read-only) | READY |

**20 screens total** (7 Mobile + 7 User Web + 6 Admin Web). No screen beyond this list may be added without amending the registry (`CHONAI_DESIGN_TO_CODE_PACKAGE.md` §16).

**Navigation placement note (finding, not a blocker):** the design's actual IA nests these under the Gia đình/Family section on all three platforms — e.g. §10's Navigation Map: "**Mobile:** ... Gia đình(home/calendar/tasks/checklists/shopping/family)." Slice 01's shipped `NavShell` (both Mobile and Web) is a flat top-level list (Trang chủ/Nhiệm vụ/Gia đình/Thông báo) that does not yet reflect this nesting. Slice 02 should place Calendar/Checklists/Shopping as reachable from within the Family area (or an equivalent faithful grouping), not as three more flat top-level tabs, to stay consistent with the canonical IA rather than extending Slice 01's simplification.

---

## 3. Components/tokens involved

Per `Component Library.dc.html` / `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §4, the screens above reference: **EventRow, IconButton, DatePicker, TimePicker, MemberPicker, BottomSheet/Modal, Card, ChecklistItem, Input, ShoppingItem, Button, SearchInput**.

**Inspected current state of `apps/web/components/`, `apps/admin/components/`, `apps/mobile/lib/`** (fresh listing, this review): Slice 01 built only `Button, Input, Card, EmptyState, ErrorState, Skeleton, TaskRow, MemberRow, NotificationRow, NavShell` (Web/Admin) and inlined equivalents directly in screen files on Mobile (no separate component files there at all). **None of EventRow, ChecklistItem, ShoppingItem, DatePicker, TimePicker, MemberPicker, BottomSheet (Mobile)/Modal (Web/Admin), or SearchInput exist yet, on any platform.** Slice 02 must build all of them — this is expected new-slice work, not a gap in Slice 01 (those components were never in Slice 01's scope), but it means Slice 02 has more net-new component surface than API surface.

Tokens: no new token families are needed — `packages/design-tokens` (colors/spacing/radius/typography/dimensions) already covers everything these screens use; verified against `tokens/*.json` during Slice 01 and unchanged since.

---

## 4. API endpoints

Per `family-os-mvp-spec/docs/API.md` (**APPROVED**, re-read for this review) and `IMPLEMENTATION_PLAN.md` §35:

```
GET/POST   /calendar/events
GET/PATCH/DELETE /calendar/events/:id

GET/POST   /checklists
GET/PATCH/DELETE /checklists/:id
POST       /checklists/:id/items
PATCH/DELETE /checklists/:id/items/:itemId
POST       /checklists/:id/items/:itemId/complete

GET/POST   /shopping/lists
GET        /shopping/lists/:id
POST       /shopping/lists/:id/items
PATCH/DELETE /shopping/items/:itemId
POST       /shopping/items/:itemId/complete

GET        /admin/calendar/events(/:id)
GET        /admin/checklists(/:id)
GET        /admin/shopping(/:id)
```

**18 endpoints.** All fall under the same generic response envelope already implemented (`{data,meta:{requestId}}` / `{error:{code,message,requestId}}`) — no new envelope work needed. None of these exist in the current codebase yet (confirmed: no `calendar`, `checklists`, or `shopping` controller/module exists under `apps/api/src/`).

---

## 5. DB tables/entities

Per `family-os-mvp-spec/docs/DATABASE.md` (**APPROVED**, re-read): the full approved table list includes `calendar_events, event_members, checklists, checklist_items, shopping_lists, shopping_items` alongside the tables Slice 01 already migrated. Explicitly-named indexes already specified: `calendar_events(family_id,start_at)`, `checklist_items(checklist_id,position)`. The `Shopping` enum is already defined: `NEEDED, IN_CART, PURCHASED, CANCELLED` (B3, `IMPLEMENTATION_PLAN.md` §8: store the enum value, do not invent UI treatment for `CANCELLED`).

**Live-verified current schema** (read-only `\dt` + `migrations` table query against the local dev DB this session): exactly 9 tables exist — `users, families, family_members, family_invitations, tasks, notifications, audit_logs, admin_users, migrations`. **None of the six Slice 02 tables exist yet.** One new migration will be required; column-level detail beyond what `DATABASE.md` specifies (table names, the two named indexes, the `Shopping` enum) is not given anywhere in the canonical docs — same situation Slice 01 was in for `tasks`/`families`, resolved the same way there: implementation-level column decisions delegated to the coding agent under Appendix F, not invented product behavior.

`event_members` (calendar attendees, implied by the `MemberPicker` component on `createEvent`) has no column detail specified anywhere either — to be designed the same way `family_members` was.

---

## 6. Redis/Queue requirements

**Redis:** §35 calls for "read caches for list views (calendar range, checklist detail, shopping list) per §13's TTL rule" — i.e. optional read-through caching, not a hard requirement for functional correctness (Postgres remains the source of truth regardless). The existing `domain:entity:id`-style convention and TTL rule established in Slice 01 (`auth:*` keys) extends directly; no new Redis capability is needed, only new cache key names under the same rules.

**Queue:** §35 calls for "Calendar event reminder jobs on the existing `reminders` queue." **Finding: the `reminders` queue does not exist in code yet.** It is one of the six queue names *approved* in `FINAL_AI_CODING_HANDOFF.md` §22 (`notifications, reminders, ai, email, analytics, cleanup`), but only `notifications` was registered/implemented in Slice 01 (`NotificationsModule`'s `BullModule.registerQueue`). Slice 02 must register and implement the `reminders` queue + worker itself — this is Slice 02's own scope, not a blocker, but "the existing `reminders` queue" in §35's wording is aspirational relative to current code, not literally already there.

`BullModule.forRootAsync` (root Redis connection config for BullMQ) is already registered globally in `app.module.ts`, so adding a second named queue is a small, well-understood addition (mirrors exactly how `notifications` was added in Slice 01).

**Note on Slice 03 overlap:** §35's Slice 03 entry explicitly owns "Finalize the `domain:entity:id` key convention... add rate-limiting on mutating endpoints" as its own scope. Slice 02 should follow the existing convention pragmatically (as Slice 01 did) without over-formalizing it — full hardening remains Slice 03's job, not Slice 02's.

---

## 7. Dependencies on Slice 01

Per §35: "Dependencies: Slice 01 (auth, family membership, base backend module structure)." All satisfied — Slice 01 is closed and approved (including the P1-1/P1-2 security follow-up):
- OTP auth + JWT (`JwtAuthGuard`) — reusable as-is for every new controller.
- Family membership + `FamilyRoleGuard`/`@RequireFamilyRole` — reusable as-is; Calendar/Checklists/Shopping need only "any member" access (view + mutate), matching how Tasks was scoped in Slice 01 (no OWNER/ADMIN-only gating implied anywhere in the design for these three domains).
- `NotificationsService.enqueue` — directly reusable by the new `reminders` flow if a reminder should also surface as an in-app notification (reasonable, not contract-mandated either way).
- `AuditService` — reusable as-is for the Admin read endpoints' `*_VIEW` entries, matching the Slice 01 pattern exactly.
- Migration tooling, seed pattern, response envelope, error filter, `RateLimitService`/`normalizePhone` (not needed by this slice, but available) — all in place and unchanged.

No Slice 01 rework is required to start Slice 02.

---

## 8. External blockers

**None.** Calendar/Checklists/Shopping-list are part of the fully **APPROVED** Family module (`FINAL_AI_CODING_HANDOFF.md` Appendix H, `CHONAI_API_DB_FINAL_REVIEW.md`), unlike the CHỌNAI Shopping/Deal Radar/Business/AI Memory pillars, which remain PARTIALLY READY behind named external-integration gaps (price-data ingestion, payment processor, CRM routing, OAuth) — none of which apply here. §35 itself states "Blockers: None" for Slice 02, and this review found nothing in the canonical docs or the current repo state that contradicts that.

---

## 9. What is READY

- API contract (18 endpoints, APPROVED, `API.md`).
- DB contract (6 tables + 2 named indexes + the `Shopping` enum, APPROVED, `DATABASE.md`).
- Design (20 screens, READY, fully specified with states/API-intent/responsive behavior in `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §6–8).
- Design tokens (already generated, unchanged, sufficient).
- Auth/RBAC infrastructure to build on (`JwtAuthGuard`, `FamilyRoleGuard`).
- BullMQ root connection (only a new named queue needs registering).
- Migration tooling and pattern (TypeORM CLI, hand-authorable migration class, proven in Slice 01).
- Local dev stack: **live-checked this session** — the portable Postgres cluster (port 5433) and portable Redis are both currently reachable from this machine.

## 10. What is BLOCKED

**Nothing is blocked.** Two items are **not yet built** (expected new-slice work, distinguished here from a blocker per your framework):
- The `reminders` BullMQ queue/worker (§6 above).
- Every Calendar/Checklist/Shopping-specific UI component (EventRow, ChecklistItem, ShoppingItem, DatePicker, TimePicker, MemberPicker, BottomSheet/Modal, SearchInput) on all three platforms (§3 above).

Neither requires an external decision, a canonical-doc gap to be filled, or a product/business ruling — both are pure implementation work Slice 02 itself is scoped to do.

---

## 11. Exact files that will be created/modified

**Backend (`apps/api/src/`) — new:**
- `database/entities/calendar-event.entity.ts`, `event-member.entity.ts`
- `database/entities/checklist.entity.ts`, `checklist-item.entity.ts`
- `database/entities/shopping-list.entity.ts`, `shopping-item.entity.ts`
- `database/migrations/<timestamp>-Slice02Schema.ts`
- `calendar/calendar.module.ts`, `calendar.controller.ts`, `calendar.service.ts`, `calendar/dto/*.ts`, `calendar.service.spec.ts`
- `checklists/checklists.module.ts`, `checklists.controller.ts`, `checklists.service.ts`, `checklists/dto/*.ts`, `checklists.service.spec.ts`
- `shopping/shopping.module.ts`, `shopping.controller.ts`, `shopping.service.ts`, `shopping/dto/*.ts`, `shopping.service.spec.ts`
- `notifications/queue/reminders.constants.ts`, `reminders.processor.ts` (or a small dedicated `reminders` module — either is a reasonable, Appendix-F-delegated implementation choice)

**Backend — modified:**
- `app.module.ts` (register the three new modules + `reminders` queue)
- `database/data-source.ts` (register the new entities for the migration CLI)
- `database/seed.ts` (extend with representative Calendar/Checklist/Shopping seed rows, matching Slice 01's "one of each state" pattern)
- `admin/admin.controller.ts`, `admin/admin.service.ts` (add the three read-only Admin routes + `*_VIEW` audit entries)
- `test/app.e2e-spec.ts` (add the §35-named critical flows: Calendar Event create, Checklist item complete, Shopping-list item complete)

**User Web (`apps/web/`) — new:** `app/calendar/page.tsx` (+create), `app/checklists/page.tsx`, `app/checklists/[id]/page.tsx` (+create), `app/shopping/page.tsx` (+add item), `components/EventRow.tsx`, `ChecklistItem.tsx`, `ShoppingItem.tsx`, `DatePicker.tsx`, `TimePicker.tsx`, `MemberPicker.tsx`, `Modal.tsx`, `SearchInput.tsx`.

**Admin Web (`apps/admin/`) — new:** `app/calendar/page.tsx` (+detail modal), `app/checklists/page.tsx` (+`[id]`), `app/shopping/page.tsx` (+detail modal), plus shared `Modal.tsx`/`SearchInput.tsx` equivalents.

**Mobile (`apps/mobile/lib/`) — new:** `screens/calendar_screen.dart`, `create_event_screen.dart`, `checklists_screen.dart`, `checklist_detail_screen.dart`, `create_checklist_screen.dart`, `shopping_screen.dart`, `add_shopping_item_screen.dart`; `models.dart` extended with the new entity shapes.

**Modified across Web/Admin/Mobile nav shells:** `NavShell.tsx` (Web/Admin), `nav_shell.dart` (Mobile) — to place the new screens per the §2 navigation-nesting finding.

**Untouched (confirmed in scope terms, not to be modified):** `docs/CHONAI_CODING_PACK/**`, all Slice 01 entities/controllers other than the Admin additions above, `RateLimitService`/`phone.util.ts` (no phone fields in this slice's domains).

---

## 12. Acceptance criteria

Mirroring how Slice 01 was accepted:
1. Migration applies cleanly to a live local Postgres; all 6 new tables + 2 named indexes + `Shopping` enum present; existing 9 tables/rows untouched.
2. All 18 endpoints implemented, RBAC-gated the same way Tasks was (family-membership required; no OWNER/ADMIN-only restriction implied by the design for these domains), response-enveloped consistently with Slice 01.
3. `reminders` queue registered and demonstrably delivers a job end-to-end (producer → worker → observable effect), matching the Slice 01 `notifications` queue's proof standard (not just code review — a real enqueue/consume cycle).
4. All 20 screens implemented across Mobile/Web/Admin, using only the 35 approved components (no invented component, token, route, or API field), with the navigation-nesting finding from §2 addressed.
5. Lint, typecheck, unit tests, and E2E tests green — live, not just asserted (per this repo's now-established standard: Slice 01's two live-discovered bugs, and the P1-1/P1-2 findings, only surfaced because of live verification, not mocked tests alone).
6. B3 (`ShoppingItem CANCELLED`) stored correctly at the data layer with no invented UI/filter treatment beyond what the design specifies.
7. `docs/CHONAI_CODING_PACK/` unmodified; no Slice 03+ or CHỌNAI-Shopping/Deal-Radar/Business/AI-Memory scope introduced.

## 13. Test plan

- **Unit:** one `.spec.ts` per new service (`calendar`, `checklists`, `shopping`), covering the domain-specific logic (e.g. checklist-item completion, shopping-item status transitions including `CANCELLED`, calendar event CRUD) — same style as `tasks.service.spec.ts`/`families.service.spec.ts`.
- **Integration/E2E (live Postgres+Redis, per this repo's established practice):** the three flows §35 names by name — Calendar Event create, Checklist item complete, Shopping-list item complete — plus RBAC re-verification on the new endpoints (a non-member must be rejected, mirroring the Slice 01 `403` pattern already proven live).
- **Queue:** a live producer→worker test for the new `reminders` queue, matching how Slice 01's `notifications` queue was proven (live curl/DB-row check, not just a mocked processor test).
- **Regression:** re-run the full existing Slice 01 suite (currently 53 unit + 7 e2e, all passing) to confirm no cross-module breakage, especially since `admin.controller.ts`/`admin.service.ts` are being extended, not replaced.

## 14. Whether Slice 02 can start safely

**Yes.** Every prerequisite this review checked is satisfied: the API and DB contracts are APPROVED and unambiguous where they exist, the two genuine gaps (`reminders` queue, new UI components) are ordinary in-scope implementation work rather than external blockers, Slice 01 is closed with both P1 follow-ups resolved and live-verified, and the local dev stack (Postgres on 5433, Redis portable) is confirmed reachable right now. The one non-blocking finding worth deciding explicitly before or during implementation is the navigation-nesting question in §2 (flat tabs, as Slice 01 shipped, vs. the canonical nested-under-Gia-đình IA) — not because it blocks starting, but because it's a design-fidelity decision better made once than retrofitted.

---

**STOP condition honored: this review only. No Slice 02 code, migrations, DB/Redis state, or design files were created or modified.**

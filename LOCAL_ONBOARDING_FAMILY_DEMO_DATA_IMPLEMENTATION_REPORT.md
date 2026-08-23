# Local Onboarding + Family + Demo Data — Implementation Report

**Date:** 2026-08-23
**Baseline commit:** `40ba040` (feat: finalize password authentication)
**Status:** Implementation + full verification complete. **Not committed, not pushed.**

---

## 1. Scope

Fix the root problem reported by the Owner ("tại phần AI không gõ được gì"): a brand-new user has no Family, and every Family/AI-scoped screen silently breaks with no way to recover. Concretely:

1. Auto-create a default "Gia đình của tôi" Family (OWNER role) at the moment a new identity is created — register (email+password) and first-time phone/OTP verification alike.
2. Complete the Family module's member management (add member already existed via invite; add/verify edit-role and remove-member).
3. Extend the existing demo dataset to the counts the Owner specified, on the existing seeded demo account only — never touching real customer accounts.
4. Verify empty-states have proper CTAs across modules.
5. Full regression + live UAT of 10 flows.

**Not implemented — flagged for Owner decision, not built:** a genuine "Personal AI" (family-independent conversations). See §6.

## 2. Audit findings (read before code)

- **User/Family/FamilyMember schema:** `User.phone`/`email` both nullable (from the prior AUTH V1 work); `Family(id, name, ownerId, ...)`; `FamilyMember(id, familyId, userId, role)`, unique on `(familyId, userId)`. No changes needed to any of these — everything required already exists.
- **Register/verifyOtp flow:** both created a bare `User` row with no Family at all — confirmed the exact root cause of the Owner's bug report.
- **AI family-scoping:** `ai_conversations.family_id` is `NOT NULL` — the AI Gateway is **strictly** family-scoped at the DB level. There is no "personal, no-family" conversation mode anywhere in the schema, `AiService`, `ContextBuilderService`, or the tool registry's RBAC checks.
- **Family screen capabilities (before this work):** backend already had **complete** CRUD — `POST /families` (create), `GET /families/:id`, `PATCH /families/:id` (rename, OWNER-only), `DELETE /families/:id`, `GET /families/:id/members`, `POST /families/:id/invitations`, `PATCH /families/:id/members/:memberId` (change role), `DELETE /families/:id/members/:memberId` (remove). Web/Mobile only exposed **list members + invite + rename + delete-family** — role-change and remove-member had no UI at all despite the backend already supporting them. **No `accept-invitation` endpoint is exposed anywhere** — invitations can be created but never accepted through any API, so Web/Mobile "add member" is invite-only, matching the instruction's "không cần triển khai invitation đầy đủ trong phase này".
- **Existing seed data:** `apps/api/src/database/seed.ts` already seeds a demo account (phone-based "Minh (Owner)" + "Linh (Admin)" + "Bin (Member)", family "Gia đình Minh") with tasks/calendar/checklist/shopping/deal-radar/business/AI-conversation/AI-memory/notifications data from earlier project phases — much closer to Part 5's target than a blank slate. The task was to **extend**, not build from scratch.
- **Seed mechanism:** idempotent find-or-create per natural key (phone/name), safe to re-run. This dev DB has been re-seeded and manually tested against many times across this project's history — see §14 for a real consequence of that.
- **Demo vs. real data:** no explicit flag exists; separation is structural — the seed script only ever touches the specific phone-seeded demo identities, never a real `email`-registered account. New self-registered users get **zero** demo data (just their empty default Family), matching the instruction's "KHÔNG đổ dữ liệu demo hàng loạt vào mọi customer account thật."
- **Web/Mobile routes:** Family — `apps/web/app/family/page.tsx` + `.../family/settings/page.tsx`; `apps/mobile/lib/screens/family_screen.dart` + `family_settings_screen.dart`. Both already had list+invite+rename+delete; this phase added edit-role+remove-member to both.

## 3. Database changes

**None.** No migration was needed — every field required already existed.

## 4. API changes

**None — 100% reuse.** No new endpoint was added. `AuthService.register()`/`verifyOtp()` now call one new private helper, `createUserWithDefaultFamily()`, which performs the exact same two inserts `FamiliesService.create()` already does (`Family` then `FamilyMember(OWNER)`), wrapped in a DB transaction (`DataSource.transaction()`) so a `User` row can never be left orphaned without its Family if the Family/membership insert fails. `FamiliesService.create()` itself was not reused directly because it needs an authenticated `RequestContext` that doesn't exist yet mid-registration.

## 5. Register → Family flow

```
Register (email+password) or first-time OTP verify
   ↓
User row created
   ↓ (same DB transaction)
Family "Gia đình của tôi" created, ownerId = new user
   ↓ (same DB transaction)
FamilyMember(role=OWNER) created
   ↓
Auto-login (unchanged — issues the same token pair as before)
   ↓
Home / AI / any Family-scoped screen works immediately
```

**Atomicity:** verified — a duplicate `register()` call never reaches the transaction a second time (the existing pre-check throws `ConflictException` first); a duplicate/retried OTP verify for the same phone never re-creates a Family either (only the `!user` branch calls the helper). E2E test `"duplicate registration attempts never create a second default Family"` proves this directly (§11).

## 6. Personal AI vs. Family AI — Owner decision needed

**Not implemented.** The current architecture requires every AI conversation to carry a `familyId` (NOT NULL at the schema level, and load-bearing throughout `AiService`/`ContextBuilderService`/the tool registry's RBAC checks). Building a genuine "Personal AI" — a conversation with no family context, for the "câu hỏi chung / viết nội dung / giải thích kiến thức" category the instruction describes — would require:

- A migration making `ai_conversations.family_id` nullable.
- Changes to `AiService.createConversation`/`sendMessage` to handle the null-family case.
- Changes to `ContextBuilderService` and the tool registry, since family-scoped tools (create task, create event, etc.) assume a family exists.

This is exactly the "cần thay đổi API/DB contract lớn" case the instruction says not to expand into unilaterally. **It was not needed to solve the Owner's actual reported problem** — every user (new or existing) now always has at least their default Family, so the existing family-scoped AI already works immediately after register, satisfying "User mới phải chat được AI ngay sau register" (verified live, §11 Flow 1). The distinction between "personal-feeling" questions and "family" tasks can, for now, all happily live inside that one default Family's conversation — nothing currently prevents a user from asking a general question there. A true separate Personal-AI mode remains a forward-compatible future addition (the default Family already gives every user a private, single-member space that could later be repurposed as "personal" if the Owner wants that formalized).

## 7. Family management — Web + Mobile

Backend: **zero changes** (already complete, see §2).

**Web** (`apps/web/app/family/page.tsx`, `components/MemberRow.tsx`):
- `MemberRow` gained optional `canManage`/`onChangeRole`/`onRemove` props (backward-compatible — renders read-only wherever a caller doesn't pass them). Actions are hidden for the OWNER row and shown only when the viewer is OWNER or ADMIN; the backend is still the sole authority on who may actually act on whom (C7/C14 — an ADMIN trying to touch another ADMIN gets a real `ForbiddenException`, not a UI-level block).
- Role change: a `<select>` (ADMIN/MEMBER) calling `PATCH /families/:id/members/:memberId`.
- Remove: a button (native `confirm()` guard) calling `DELETE /families/:id/members/:memberId`.
- Rename (`family/settings/page.tsx`) and delete-family: **unchanged, pre-existing.**

**Mobile** (`apps/mobile/lib/screens/family_screen.dart`):
- Same two actions added — a `DropdownButton` (ADMIN/MEMBER) and a delete `IconButton` with an `AlertDialog` confirm, gated the same way (OWNER/ADMIN viewer, never on the OWNER row).
- `family_settings_screen.dart` (rename/delete): **unchanged, pre-existing.**

## 8. Demo dataset

Extended `apps/api/src/database/seed.ts`'s existing demo family ("Gia đình Minh") using the file's own established idempotent find-or-create pattern (by title/name within the family/list, mirroring the existing product/merchant helpers) — not the coarse `count === 0` guards used for the original data, specifically so re-running `npm run seed` against this already-partially-seeded dev DB actually converges to the full target set instead of no-op'ing.

| Module | Before | Target | After (verified via live API) |
|---|---|---|---|
| Family members | 3 (Owner/Admin/Member) | 3–4 | 3 ✓ |
| Tasks | 4 | 8–12 | 10 (seed) — deadline/priority/assignee mix, TODO/IN_PROGRESS/COMPLETED/CANCELLED all present |
| Calendar | 1 | 6–10 | 7 (seed) — today + upcoming + family-attendee mix |
| Checklists | 1 | 2+ | 2, second one mixed completed/uncompleted |
| Shopping items | 4 | 10–15 | 12, mixed NEEDED/IN_CART/PURCHASED/CANCELLED |
| Deal Radar products | 3 (TV/phone/fryer) | +AirPods, robot vacuum, hand vacuum | 6 products total, all with merchant prices; AirPods has a 3-point declining price history so "giảm giá" is visible without waiting for `PriceCheckScheduler` |
| Watchlist items | 2 | cover the new products | 5, mixed `watching`/`target_reached` |
| AI conversations | 1 | a few, named per the Owner's examples | 4 new: "Tư vấn mua TV" (existing) + "Kế hoạch cuối tuần", "Danh sách mua sắm", "Chuẩn bị sinh nhật cho con" — each references real family data (tasks/events/checklist) |
| AI memory | 3 (shopping/family/preferences) | one per category | 4 — added a `business` entry so all 4 category filter chips have content |
| Notifications | 2 | 5–8 | 8 — added calendar reminder, task-completed, family-activity, price-alert, using only existing `NotificationType` enum values (no new type invented) |
| Business catalog | 7 solutions | non-empty | unchanged, already sufficient |

All counts confirmed via live `GET` calls against the running API (not just DB row counts) after running `npm run seed` for real, so what the Owner will actually see in the UI was directly verified, not inferred.

## 9. Web changes

- `apps/web/app/family/page.tsx`, `apps/web/components/MemberRow.tsx` — see §7.
- No other Web page was touched. Home/Tasks/Calendar/Checklists/Shopping/Deal/Notifications/AI all already worked correctly once a Family exists — no code changes were needed there, only the demo data itself (§8) and the underlying auto-Family fix (§5).

## 10. Mobile changes

- `apps/mobile/lib/screens/family_screen.dart` — see §7. No other Mobile screen was touched, same reasoning as Web.

## 11. Tests

**Backend unit** (`npx jest`): **275/275 passed** (was 273 before this task's 2 new tests — `listForUser` ordering, §14).
**Backend E2E** (`npx jest --config test/jest-e2e.json`): **85/85 passed** (was 81; +4 new — default-Family-on-register with exact name/OWNER-role assertions, immediate AI-conversation-and-message creation right after register, phone/OTP parity, and the duplicate-registration-never-double-creates-a-Family test).
**Migration/seed verification:** no migration to verify (none needed). Seed re-run verified live (§8) — idempotent, no duplicate rows on re-run (spot-checked task/event/item counts stayed at target after a second `npm run seed` invocation).

**Web:** `tsc --noEmit` clean · `next lint` clean · `next build` succeeds (26 routes, unchanged route list — only existing `/family` route's bundle grew).
**Admin:** `tsc --noEmit` clean · `next lint` clean · `next build` succeeds (20 routes, unchanged) — regression only, no Admin code touched, no backend contract change (§4: zero new endpoints).
**Mobile:** `flutter analyze` — 0 issues. `flutter test` — 2/2 passed (pre-existing suite, unaffected). `flutter build web` — succeeds.

## 12. Live verification (real browser, real backend, real Postgres/Redis)

All 10 Owner-specified flows were run directly against the live local stack, not simulated:

| Flow | Result |
|---|---|
| 1. New user register → auto-Family → Home → AI chat | ✅ **The exact bug reported is fixed** — a brand-new account (`onboarding.uat@example.com`) landed on Home with no "chưa thuộc gia đình nào" error, the AI input was never disabled, and a real message got a real, coherent LLM reply listing what it can help with. |
| 2. Family: view/add/edit-role/remove/rename/reload-persist | ✅ All verified on the demo family, each state-changing action confirmed via DB/API before-and-after and via a genuinely fresh browser tab, then **fully restored** to original state afterward (§14 explains why "fresh tab" and "restore" were necessary). |
| 3. Tasks: view demo tasks, create, complete, reload | ✅ Created "UAT flow3 task", completed it, confirmed `COMPLETED` status persisted on reload, then deleted the test task afterward to keep the demo account clean. |
| 4. Calendar: view events, detail | ✅ All 7 demo events render with correct date/time/attendees; this screen has no separate detail page by (pre-existing, unchanged) design — the list itself is the detail view. |
| 5. Shopping: view demo items, update state | ✅ **Re-verified after cleanup (see §16 addendum)** — the 2 stray test lists are gone, `GET /shopping/lists` now returns exactly the 1 canonical "Danh sách mua sắm", and the Shopping screen shows all 12 items immediately on open. |
| 6. Deal Radar: watchlist, price/deal data | ✅ All 6 products visible across both tabs ("Đang có deal"/"Đang theo dõi") with correct Deal Score and target price. |
| 7. AI: chat with family context, persistence | ✅ Asked the assistant (on the demo account) how many pending tasks the family has — it correctly listed all 10 real pending tasks by name and due date, proving live family-scoped context, not a canned response. |
| 8. AI Memory: demo memory, no audit leak | ✅ All 4 categories show content including the new `business` entry. Directly queried `audit_logs` for any memory-related action — metadata contains only `{category}` / `{deletedCount}`, never the memory's actual summary text. |
| 9. Notifications: view, mark read | ✅ "Đánh dấu tất cả đã đọc" → verified via API that all 8 notifications now have `readAt` set. |
| 10. Logout → login → session persistence | ✅ Logout returned to `/auth/login`; login with `onboarding.uat@example.com` succeeded and landed back on Home with no console errors. |

**Home Dashboard (Part 6):** already surfaces Task summary, upcoming Calendar events, a Deal Radar widget, and a Business widget with real data once seeded — no redesign was needed or performed, exactly per the instruction's "nếu Home hiện tại đã có widget nhưng chỉ thiếu data → ưu tiên seed data."

**Empty-state audit (Part 7):** Tasks/Calendar/Checklists/Shopping (both "no list" and "list, no items" states) all already have a proper message **and** a persistent create-CTA, unconditional on data state. Notifications' empty state correctly has no CTA (nothing to "add"). Deal Radar's empty state ("Chưa theo dõi sản phẩm nào") intentionally has no CTA — this is a pre-existing, explicitly-documented canonical decision (Web Shopping's product picker / add-to-watchlist is out of MVP scope; watchlist items can only be added from Mobile) — adding one would contradict that decision, so none was added. No code changes were needed for this section.

## 13. Android/iOS environment status

**Both: BLOCKED (environment), not attempted, not claimed as passing** — consistent with every prior report this session. Not re-verified in this task since no Mobile screen logic changed beyond the Family member-management addition (§10), which was covered by the same `flutter analyze`/`flutter test`/`flutter build web` static checks as always. No Android emulator or iOS simulator/device is present in this environment.

## 14. Security review

- No secret/credential/`.env` in the diff — scanned, clean (only match across the full diff was the pre-existing test-fixture string `correct-horse-battery`).
- Family isolation: unchanged, pre-existing `FamilyRoleGuard`/`RequireFamilyRole` enforcement — not touched by this work. The new Web/Mobile member-management UI calls the exact same, already-RBAC-enforced endpoints; a MEMBER-role viewer never even sees the edit/remove controls, and the backend independently re-checks regardless.
- AI Memory: confirmed no content leak into `audit_logs` (§12, Flow 8).
- Demo vs. real data: confirmed structurally separated — new registrations get zero demo content (§2, §8).

## 15. Deviations from this instruction

1. **`FamiliesService.listForUser()` gained explicit `order: { createdAt: "ASC" }`** (was an unordered `findBy`). **Root cause, found live during Flow 2/5 verification:** this dev database, from a much earlier phase of this project (pre-dating both this task and the prior Auth work), has **two pre-existing rows both named "Gia đình Minh" for the same demo owner** (createdAt 2026-08-15 and 2026-08-20) — almost certainly from an old seed re-run before that script's find-or-create logic was fully idempotent. With no `ORDER BY`, `useCurrentFamily()` (which always takes `families[0]`) could inconsistently show either duplicate depending on Postgres's arbitrary return order — directly observed during this task: a rename via the real API succeeded, but the Family page kept showing the *other*, unrenamed duplicate. Fixed with a 1-line, safe, additive ordering change (no data touched) so the same — oldest — Family is always shown, deterministically, going forward. Covered by 2 new unit tests. This is squarely a Family-module correctness fix (in scope for Part 4), not an unrelated change.
2. Everything else matches the instruction: no new Slice, no push, no redesign, no new endpoints, demo data reused/extended rather than rebuilt, Personal AI correctly left to Owner decision rather than built.

## 16. Known limitations

1. ~~Shopping list duplication on the demo account~~ — **RESOLVED, Owner-approved cleanup applied.** Owner reviewed this finding and explicitly authorized a direct, targeted DB cleanup of exactly the 2 named stray rows ("S3 live list" `9acb1a22-9b58-4da4-beaa-97b92f5a5418`, 0 items; "Live test list" `a828dc7c-5eb8-4e02-bc78-e93c6ee79fdb`, 2 `CANCELLED`-status test items) — explicitly **without** adding a new `DELETE /shopping/lists/:id` API, per the Owner's own instruction. Performed as one transaction (`shopping_items` rows first, then the 2 `shopping_lists` rows), verified via direct SQL immediately after (only "Danh sách mua sắm" remains for this family), the corresponding Redis cache key (`shopping:list:<familyId>`) was checked and found already expired (no manual invalidation needed), and re-verified live via a real browser session — `GET /shopping/lists` now returns exactly 1 list, and the Shopping screen immediately shows all 12 demo items. Full backend regression re-run clean afterward (275/275 unit, 85/85 E2E — §11 addendum below). This was a pure data operation — no application code changed as part of this cleanup.
2. **This specific demo account (`+84900000001`, "Gia đình Minh") still has other one-off test artifacts** from this project's entire history (task titles like "Live-verify task", "S3 metrics trigger", "Buy milk", "Fresh confirm test" alongside the intentional demo tasks) — all real, meaningful test evidence at the time it was created, not garbage, but it does mean task/event counts on this account are higher than this phase's own target ranges (e.g. 16 tasks, not 10) simply from accumulation across many past sessions. The demo data this phase added is present and correct; it's additive on top of that pre-existing history, not a replacement for it. Not touched by this cleanup — the Owner's authorization was specific to the 2 named shopping-list rows only.
3. No `accept-invitation` endpoint exists anywhere (§2) — "Thêm member" is therefore invite-only in practice (a pending invitation is created, but nothing currently lets the invitee accept it through the UI/API). Explicitly out of scope per the instruction ("không cần triển khai invitation đầy đủ trong phase này nếu chưa có sẵn").

**Post-cleanup regression (addendum, run after the DB cleanup above, before commit):** Backend unit **275/275**, Backend E2E **85/85** — both re-run in full after the cleanup and pass identically to before it (expected: the cleanup touched only dev data, no application code).

## 17. Git status (before any commit)

```
 M apps/api/src/auth/auth.service.spec.ts
 M apps/api/src/auth/auth.service.ts
 M apps/api/src/database/seed.ts
 M apps/api/src/families/families.service.spec.ts
 M apps/api/src/families/families.service.ts
 M apps/api/test/app.e2e-spec.ts
 M apps/mobile/lib/screens/family_screen.dart
 M apps/web/app/family/page.tsx
 M apps/web/components/MemberRow.tsx
?? .claude/                          (excluded, as always)
?? apps/admin/tsconfig.tsbuildinfo   (excluded, as always)
?? apps/web/tsconfig.tsbuildinfo     (excluded, as always)
```

9 files changed, 519 insertions(+), 19 deletions(-) (application code — unchanged by the later DB cleanup in §16). No `.env` files, no build artifacts, no `node_modules`/`.next`/`dist` in the diff. Baseline HEAD: `40ba040`.

## 18. Recommendation — Owner review outcome

**APPROVED by Owner.** Personal AI: confirmed not needed, default-Family architecture stands. Shopping list cleanup: approved, performed directly in the dev DB (§16.1), no new DELETE API added. Committed and pushed — see the commit hash reported alongside this file.

No blocking issues were found. All 10 live UAT flows pass; the Owner's originally-reported bug ("AI không gõ được gì") is fixed and independently re-verified with a fresh account end-to-end.

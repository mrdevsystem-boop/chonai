# SLICE 08 — IMPLEMENTATION REPORT

**Scope:** AI Memory (preferences + memory, connected accounts explicitly excluded), with real AI Gateway write integration (IMPLEMENTATION_PLAN.md Slice 08 / `CHONAI_API_DB_CONTRACT.md` §4), per the Owner's 15-point Slice 08 decision set.
**Status:** Implemented and verified against the required standard — real Postgres, real Redis, real API, real E2E, and a real end-to-end browser session against the **real DeepSeek/OpenAI-compatible LLM** (not mocked) proving the full `AI Gateway → LLM → structured memory candidate → backend validation → MemoryService → ai_memory_entries` pipeline actually works, including a direct Postgres query confirming hard-delete.
**Date:** 2026-08-21
**Baseline:** `cde59dd feat: complete slice 07`

---

## 1. Owner decisions this slice implements

1. Real AI Gateway write integration — memory entries are produced by a genuine second LLM call per successful conversation turn, never seeded/demo data as the primary source. The LLM never mutates the DB directly.
2. Web AI Memory parity — Web exposes summary/list, privacy/data-rights, delete one, delete all, export, reusing the existing Settings/Profile IA (not a pixel copy of Mobile).
3. Retention/deletion semantics: HARD DELETE only. No soft-delete/tombstone column exists anywhere.
4. Export: `GET /ai-memory/export` returns structured JSON; no ZIP/file-generation subsystem; Mobile introduces no new file/download architecture.
5. User preferences: only `interests`/`budgetRange`/`preferredChannels` are ever accepted by the PATCH DTO or rendered in any UI; the 4 reserved columns are never exposed.
6. Connected retailer accounts: completely out of scope — no table, no OAuth, no API, no live-looking affordance anywhere.
7. Approved backend scope: additive migration for `user_preferences`/`ai_memory_entries` only; `ai-memory` module with the 6 named routes, owner-scoped via JWT `sub`; shared `CacheService`/TTL reused for preferences; no new queue.
8. Mobile: replace both Coming Soon stubs with real AI Memory + Preferences functionality, using existing push-navigation (no named-route system invented).
9. Web: replace the disabled "AI & Quyền riêng tư / Sắp ra mắt" state with real functionality, kept under `/settings/*` — no standalone `/profile/*` route family.
10. Admin: no new surfaces.
11. AI architecture: reuses the existing Slice 04 `LLMProvider`/AI Gateway; memory extraction is structured and backend-validated; the LLM never accesses repositories, writes the DB, or bypasses RBAC/validation; the existing AI conversation flow remains backward compatible.
12. Explicitly prohibited items (connected accounts, OAuth, soft delete, retention scheduler, new queue, new Admin UI, future preference fields, Slice 09+) — none implemented.

## 2. Backend

### Schema (migration `1755500000000-Slice08Schema.ts`, additive-only)
`user_preferences` (PK `user_id`, `interests text[]`, `budget_range text`, `preferred_channels text[]`, plus the 4 reserved columns present at the DB layer per the approved contract but never exposed above it), `ai_memory_entries` (`category` enum `shopping/family/business/preferences`, `summary text`, `item_ref jsonb`). `connected_retailer_accounts` is **not created** (Owner Decision 6).

### `ai-memory` module (`apps/api/src/ai-memory/`)
`AiMemoryModule`/`AiMemoryController`/`MemoryService`/`PreferencesService`:
- `GET /ai-memory` (optional `category` filter), `GET /ai-memory/export`, `GET/PATCH /ai-memory/preferences`, `DELETE /ai-memory/:id`, `DELETE /ai-memory`.
- All routes owner-scoped structurally to the JWT's own `sub` — same pattern as `PATCH /users/me`, Deal Radar, Business leads/me.
- `deleteOne`/`deleteAll` call `Repository.delete()` — a genuine SQL `DELETE`, not a status flag. Both are audited (`AI_MEMORY_DELETE_ONE`/`AI_MEMORY_DELETE_ALL`) with metadata limited to `category` (delete-one) or `deletedCount` (delete-all) — **never** `summary`/`itemRef`, verified by both a unit test and a live query against `audit_logs` (§8).
- `PreferencesService` lazily creates a row on first read (same pattern as Deal Radar's `getSubscription`), reuses the shared `CacheService`/`cacheTtlSeconds` convention — no second TTL tier.
- `PatchPreferencesDto` declares only the 3 approved fields; the global `ValidationPipe({ whitelist: true })` silently strips anything else a client sends, so the 4 reserved columns can never be written through this endpoint.

### AI Gateway memory-extraction integration (`apps/api/src/ai/ai.service.ts`)
Architecture exactly as specified: `AiService.sendMessage` now makes a **second** `LLMProvider.complete()` call after a successful main turn (both the plain-text and tool-call branches), passing only the user's own message content to a dedicated `remember_fact` function-tool definition (`LlmToolDefinition`) with a memory-extraction system prompt. If the LLM calls `remember_fact`, its arguments are validated via `RememberFactDto` (`class-validator`, `plainToInstance` + `validate`, `whitelist: true, forbidNonWhitelisted: true`) — exactly the same untrusted-input boundary the existing domain tool-call flow (`ToolRegistry.validate`) already uses for task/calendar/checklist proposals. Only on successful validation is `MemoryService.recordEntry` called. The LLM itself never has DB or repository access at any point — it only ever returns a structured JSON shape that backend code independently validates before persisting.

**Best-effort, per Owner Decision 1:** the entire extraction step (`tryExtractMemory`) is wrapped in one try/catch — an LLM failure, an invalid payload, or a `MemoryService.recordEntry` failure are all logged (`Logger.warn`) and swallowed, never rethrown, never surfaced to the caller. `sendMessage`'s own return value is fully computed before the extraction call runs, so a failure there cannot alter or block the conversation response.

**Cost-control note (documented technical default):** the extraction call shares the same request's `ai-rate:<userId>` budget already consumed at the top of `sendMessage` — it does not perform a second `checkAndIncrement`, since one user-initiated "send message" action producing two LLM calls internally is still one logical action from a rate-limiting perspective, not two.

**No new queue:** the extraction call is synchronous, in-process, awaited inline — satisfying "no new queue unless technically unavoidable" (it wasn't).

**Backward compatibility:** every existing Slice 04 unit/E2E test for `sendMessage` (tool-call proposal, cancel, confirm, rate limiting, provider-failure fallback) passes unmodified — the extraction call is fully additive and, when the test's `fakeLlm.complete` mock has no second queued response, it resolves to `undefined`, which `tryExtractMemory`'s own try/catch absorbs harmlessly.

## 3. Real bug/design risk found and mitigated during this slice

Not a shipped bug, but a real integration risk caught before it could become one: this is the first slice where `AiService.sendMessage` calls the LLM provider **twice** per turn. Every pre-existing Slice 04-07 E2E test that queues `fakeLlm.complete.mockResolvedValueOnce(...)` exactly once per turn was individually re-verified (not just re-run) to confirm the second (extraction) call safely resolves to `undefined` on an exhausted mock queue and is absorbed by `tryExtractMemory`'s catch block, rather than corrupting the test's primary assertion. Confirmed via the full 47/47 E2E pass with zero pre-existing test modifications required.

## 4. Mobile

`apps/mobile/lib/screens/toi_screen.dart`'s two remaining Coming Soon stubs ("AI Memory", "Sở thích & thói quen") replaced with real navigation.

- **`ai_memory_screen.dart` (`is.aiMemory`):** real `GET /ai-memory` rendered as category counts (real counts for the real 4-category enum — the mockup's illustrative numbers like "12"/"28" are design placeholders, not a contract to replicate) plus the full entry list with a per-entry delete button; a collapsible "Quyền dữ liệu của bạn" section with 2 disabled toggles (no backend field exists for either — same documented deviation as Settings' existing "Thông báo đẩy" toggle) and a delete-all button gated behind a confirmation dialog (not in the rough mockup, but an unconfirmed destructive action would be a usability defect, not a fabrication). **No export UI on Mobile** — Owner Decision 4 explicitly forbids introducing a new file/download architecture for this slice, and the raw mockup itself has no export control; the backend endpoint remains fully functional and reachable, just not surfaced in this screen.
- **`preferences_screen.dart` (`is.preferences`):** interests and preferred-channels rendered as add/remove chip lists (free-text arrays with no fixed catalog specified anywhere in canonical docs, unlike Business's enum-backed `needs` chips), budget as a plain text field, `PATCH /ai-memory/preferences` on save.

## 5. User Web

**Route convention honored (Owner Decision 9):** both new pages live under the existing `/settings/*` structure — `/settings/ai-memory`, `/settings/preferences` — no standalone `/profile/*` route family, consistent with the same resolution already applied to Business in Slice 07.

- **`/settings/ai-memory`:** full parity with Mobile plus one addition Web can support that Mobile deliberately does not (Owner Decision 2/4) — a real JSON export via `Blob`/`URL.createObjectURL` + a triggered `<a download>` click, reading the real `GET /ai-memory/export` response. Category-count tiles, entry list with delete, disabled privacy toggles, delete-all behind an inline confirm step.
- **`/settings/preferences`:** same 3-field scope as Mobile, chip-based interests/channels editor, plain budget field.
- `apps/web/app/settings/page.tsx`'s previously-disabled "AI & Quyền riêng tư / Sắp ra mắt" card now links to `/settings/ai-memory`; a new "Sở thích & thói quen" card was added linking to `/settings/preferences` (mirroring Mobile's Tôi hub, which lists both as separate entries).

## 6. Admin

No changes — no AI Memory/Preferences Admin surfaces added. Build/typecheck re-verified clean with an unchanged 17-route set.

## 7. Known issues / deviations

- **Route naming deviation** (§5) — `/settings/ai-memory`/`/settings/preferences` instead of the Owner-shorthand `/profile/*`, reconciled against the real existing `/settings/*` convention (same resolution as Slice 07's Business pages).
- **Mobile has no export affordance** (§4), per explicit Owner Decision 4 — the backend endpoint is fully functional and covered by both a unit test and a live E2E test; only the Mobile UI omits it.
- **Web's two privacy toggles are visually present but disabled** (§4/§5) — no backend field backs "Cá nhân hoá"/"Lịch sử mua hàng" anywhere in the approved Slice 08 scope; same documented pattern as the pre-existing push-notification toggle.
- **Delete-all confirmation UX is a documented technical default**, not shown in either raw mockup — added because a bare, unconfirmed destructive delete-all action is a usability defect.
- **Mobile live/interactive browser verification was not attempted this slice** — the underlying limitation (the Browser pane's intermittent "not displayed, so the page is not compositing frames" error against `flutter build web` output) is the same one already documented in the Slice 05/06/07 reports, unresolved and outside this session's control. Verification instead rests on `flutter analyze` (0 issues), `flutter test` (2/2), `flutter build web` (clean), plus the fact that both new screens use the exact same `ApiClient`/widget patterns already proven live on Web against the identical backend endpoints.

## 8. Test results

**Backend unit (Jest):**
```
Test Suites: 29 passed, 29 total
Tests:       241 passed, 241 total
```
220 baseline + 21 new: `preferences.service.spec.ts` (5 — lazy-create, existing-row read, 3-field-only write, cache invalidation, partial-PATCH semantics), `memory.service.spec.ts` (10 — list/category-filter, hard-delete one incl. 404/403/audit-content checks, hard-delete-all incl. audit-content checks, export, `recordEntry`), `ai.service.spec.ts` new `describe("memory extraction (Slice 08)")` block (6 — persists on valid `remember_fact`, discards invalid payload without calling `MemoryService`, no-op when no tool proposed, conversation unaffected when the extraction LLM call throws, conversation unaffected when `MemoryService.recordEntry` throws, extraction never runs when the main LLM call itself fails).

**Backend E2E (Jest + Supertest, live Postgres+Redis):**
```
Test Suites: 1 passed, 1 total
Tests:       47 passed, 47 total
```
41 baseline + 6 new, covering every item in the Owner's 13-point flow: preferences update→read (3-field scope only); a real AI conversation turn producing a persisted, validated `ai_memory_entries` row retrievable via `GET /ai-memory`; delete-one verified physically gone via a **direct repository query against Postgres**, not just API-list absence; delete-all + export-returns-valid-JSON in one flow, also verified via a direct repository query across all pre-delete ids; cross-user access rejection (`403` on an outsider's delete attempt, row confirmed still present, entry absent from the outsider's own list); memory-persistence-failure-does-not-fail-the-conversation (extraction call rejects, main chat response still succeeds).

**Backend lint/typecheck:** clean (`eslint src test --ext .ts`, `tsc --noEmit`). `npm run seed` re-verified clean (entity registration sync between `app.module.ts` and `data-source.ts` re-confirmed, per the Slice 06 lesson).

**Mobile (`flutter analyze`/`test`/`build`):**
```
flutter analyze:   No issues found!
flutter test:      2 passed (nav smoke test, unchanged — 5-tab order still correct)
flutter build web: √ Built build\web
```

**Web (`tsc --noEmit`/`next build`):** clean; build output includes both new routes:
```
├ ○ /settings/ai-memory     3.27 kB   100 kB
├ ○ /settings/preferences   3.03 kB  99.9 kB
```

**Admin (`tsc --noEmit`/`next build`):** clean, unchanged 17-route set.

## 9. Live verification

Full real-user session against the live dev stack (real Postgres, real Redis, real API, real DeepSeek LLM via the existing `OPENAI_BASE_URL` override — **not** the mocked `fakeLlm` used in the E2E suite):

1. Real OTP login (`+84955500040`, OTP read directly from Redis) and a real family created via a direct authenticated API call.
2. On `/ai`, sent a real Vietnamese message revealing a shopping preference ("Tôi rất thích mua đồ điện tử, đặc biệt là TV Samsung, và ngân sách của tôi thường khoảng 15-20 triệu."). The real LLM produced a genuine, on-topic assistant reply — confirming the main conversation flow is unaffected.
3. Navigated to `/settings/ai-memory`: the real **second** LLM call had already fired during step 2, calling `remember_fact` with `category: "shopping"` and a well-formed English-language summary ("User enjoys buying electronics, particularly Samsung TVs, and typically budgets around 15-20 million VND for purchases.") — persisted, validated, and rendered live. This is the strongest possible evidence for the full pipeline: a real, non-mocked LLM independently decided to call the extraction tool and produced a correctly-shaped, correctly-categorized payload.
4. Clicked delete on that entry — real `200`, then a **direct `psql` query against `ai_memory_entries` for that id returned 0 rows** — physical hard-delete confirmed outside the API layer entirely.
5. On `/settings/preferences`, added "Laptop" as an interest and "5-20 triệu" as budget, saved — real `PATCH` response confirmed `interests: ["Laptop"], budgetRange: "5-20 triệu"` while all 4 reserved fields remained `null`.
6. Sent a second real AI message revealing a family-context fact ("Gia đình tôi có 2 con nhỏ nên tôi cần lên lịch cẩn thận.") — the real LLM again correctly categorized it as `family`, rendered live on `/settings/ai-memory` ("Gia đình" count = 1).
7. Triggered the delete-all confirm flow via the real UI (click → "Bạn có chắc chắn?" step appeared → confirmed) — real `DELETE /ai-memory` `200`; list emptied.
8. Direct `psql` query against `audit_logs` confirmed both `AI_MEMORY_DELETE_ONE` (`metadata: {"category":"shopping"}`) and `AI_MEMORY_DELETE_ALL` (`metadata: {"deletedCount":1}` / `{"deletedCount":3}` across the session) rows exist — and in neither case does the metadata contain any fragment of the deleted `summary` text, confirmed by direct inspection of the stored JSON.
9. `GET /ai-memory/export` called directly and via the UI's export button (no JS error) — returned valid JSON (`{exportedAt, items: []}` after the delete-all).

Not mocked, not a screenshot of static markup — every step above is a real network call against the live dev stack, most independently cross-checked against Postgres directly rather than trusted from the API response alone.

## 10. Files changed

```
Modified:
  apps/api/src/ai/ai.module.ts            (imports AiMemoryModule)
  apps/api/src/ai/ai.service.spec.ts      (memoryService mock + memory extraction describe block)
  apps/api/src/ai/ai.service.ts           (remember_fact tool, tryExtractMemory, memoryService DI)
  apps/api/src/app.module.ts              (registers new entities/module)
  apps/api/src/database/data-source.ts    (registers new entities — CLI/seed DataSource)
  apps/api/test/app.e2e-spec.ts           (Slice 08 E2E block)
  apps/mobile/lib/screens/toi_screen.dart (AI Memory/Preferences -> real screens)
  apps/web/app/settings/page.tsx          (AI & Quyền riêng tư relinked; Sở thích entry added)

Added:
  apps/api/src/ai-memory/                 (controller, module, memory.service.ts, preferences.service.ts,
                                            dto/patch-preferences.dto.ts, dto/remember-fact.dto.ts + specs)
  apps/api/src/database/entities/{user-preference,ai-memory-entry}.entity.ts
  apps/api/src/database/migrations/1755500000000-Slice08Schema.ts
  apps/mobile/lib/screens/{ai_memory_screen,preferences_screen}.dart
  apps/web/app/settings/ai-memory/page.tsx
  apps/web/app/settings/preferences/page.tsx
```
No changes to Admin. Working tree confirmed free of build artifacts before this report was written.

## 11. Constraints honored

Worked only within Slice 08 scope; Slice 09 not started. Not committed — **awaiting Product/Architecture Owner review and explicit approval of this report before any commit.**

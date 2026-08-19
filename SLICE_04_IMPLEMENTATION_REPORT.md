# SLICE 04 — IMPLEMENTATION REPORT

**Scope:** AI Gateway + Family-Scoped AI (IMPLEMENTATION_PLAN.md Slice 04).
**Status:** Implemented and verified. All claims below are backed by live evidence — real Postgres, real Redis/BullMQ, real NestJS server, a real DeepSeek (OpenAI-compatible) LLM round trip, real browser sessions against real Web/Admin dev servers — nothing here is asserted from compilation or mocked tests alone.
**Date:** 2026-08-19/20

---

## 1. Provider integration

**Provider:** OpenAI-compatible, per the user's approved decision (2026-08-19). The official `openai` npm SDK (v7) is used against the **Chat Completions API** specifically (not the newer Responses API), because Chat Completions is the shape every OpenAI-compatible endpoint also speaks. Live testing during this slice revealed the supplied `OPENAI_API_KEY`/`LLM_MODEL=deepseek-v4-flash` is actually a **DeepSeek** credential — confirmed two ways: pointed at the real `api.openai.com`, it returned a genuine `401 Incorrect API key provided`; pointed at `OPENAI_BASE_URL=https://api.deepseek.com`, the same key authenticated and completed real requests. `OPENAI_BASE_URL` (optional, defaults to real OpenAI when unset) was added specifically to support this — see `docs/DECISIONS.md` D11.

The API key exists **only** in `apps/api/.env` (gitignored) and is read into backend runtime config (`configuration.ts`); it is never sent to Mobile/Web/Admin, never logged, never returned in any API response, and provider error text is never forwarded to clients (`OpenAiLlmProvider` catches SDK errors and throws a generic `LLM_PROVIDER_ERROR`; `AiService.sendMessage` catches that and returns a safe, generic assistant message instead).

## 2. Model configuration

`AppConfig.ai` (`configuration.ts`), all env-driven, no hardcoded model names or keys anywhere in source:
```
LLM_PROVIDER=openai
LLM_MODEL=<configured>            (this environment: deepseek-v4-flash)
OPENAI_API_KEY=<runtime secret>
OPENAI_BASE_URL=<optional override>
AI_TIMEOUT_MS=30000                (default)
AI_MAX_OUTPUT_TOKENS=1000          (default)
AI_RATE_LIMIT=20 / AI_RATE_WINDOW_SECONDS=3600   (default — per-user, stricter than the general mutation limit since each call costs real money)
```
`OpenAiLlmProvider` sets `maxRetries: 1` on the SDK client itself (cost control — no unbounded retry loop) in addition to the request-level timeout and output-token cap.

## 3. AI Gateway architecture

```
Client → CHỌNAI Backend → AI Gateway → LLMProvider (interface) → OpenAiLlmProvider → OpenAI-compatible API → LLM
```
`LLMProvider` (`ai/llm/llm-provider.interface.ts`) is a plain interface (`complete(request): Promise<result>`, provider-agnostic message/tool/usage types). `AiService` and `ToolRegistry` depend only on this interface, injected via a DI token (`LLM_PROVIDER`) — never on the OpenAI SDK directly, so a second provider can be added later (a new class implementing `LLMProvider`, swapped in `ai.module.ts`) without touching any business logic. `OpenAiLlmProvider` is the sole current implementation.

New DB tables (migration `1755200000000-Slice04Schema.ts`, hand-authored, additive-only — all Slice 01-03 tables/data preserved): `ai_conversations`, `ai_messages`, `ai_actions` (status enum `PROPOSED/CONFIRMED/EXECUTING/COMPLETED/FAILED/CANCELLED`, exactly matching `DATABASE.md`), `ai_tool_calls`. Live-verified: `\dt` shows 19 tables (15 from Slice 01-03 + 4 new), `migrations` table shows all 4 slice migrations in order.

**API** (`ai/ai.controller.ts`, all under `JwtAuthGuard` + `MutationRateLimitGuard`): `POST /ai/conversations`, `GET /ai/conversations`, `GET /ai/conversations/:id`, `POST /ai/conversations/:id/messages`, `GET /ai/actions/:id`, `POST /ai/actions/:id/confirm`, `POST /ai/actions/:id/cancel`, `GET /ai/suggestions` — exactly the approved set (IMPLEMENTATION_PLAN.md §16 + C6). Plus `GET /admin/ai/actions`, `GET /admin/ai/actions/:id` (read-only, `PLATFORM_VIEWER`+).

**Redis:** `ai:context:<familyId>` (built context, cached with the existing `cacheTtlSeconds` convention) and `ai-rate:<userId>` (AI-specific rate limit) — both reuse Slice 03's `CacheService`/`RateLimitService`, no new Redis capability introduced.

**Queue:** new `ai` BullMQ queue + `AiActionsProcessor` — confirming an action only enqueues execution (`attempts: 1`, deliberately no auto-retry — see §5); the actual domain mutation happens asynchronously in the worker.

## 4. Family authorization

No changes to the Family or Admin RBAC models (per plan). Every AI Gateway entry point re-checks family membership itself (`assertMembership`, same pattern as every Slice 01-03 service) before doing anything: creating a conversation, sending a message, confirming/cancelling an action. `ToolRegistry.execute` calls the **exact same** `TasksService`/`CalendarService`/`ChecklistsService`/`ShoppingService` methods a human-initiated request would — no AI-specific bypass path exists anywhere. Because of this, every Slice 03 audit-log and cache-invalidation wire-up already built into those services fires automatically for AI-confirmed mutations too, with zero duplicated logic.

**Live-verified:** a non-member's `POST /ai/conversations` for another family's id returned a real `403`. E2E: a dedicated "authorization-bypass negative test" confirms this behaves identically to a direct API call.

## 5. Context handling

`ContextBuilderService` builds a compact, selective context per message turn (rule #7: never the whole DB or full profile) — family name, up to 10 open tasks (id+title+due), up to 10 events in the next 7 days (id+title+start), up to 10 checklists (id+title), up to 10 shopping lists (id+name). IDs are included specifically so the model can reference an existing item in a tool call (`complete_task`, `add_checklist_item`, `add_shopping_item`). Cached briefly (`ai:context:<familyId>`) to avoid rebuilding on rapid consecutive messages.

**Real bug found and fixed via live testing:** `CacheService.getOrSet` JSON-round-trips its cached value — on a cache **hit**, `Date` fields (`dueAt`/`startAt`) come back as plain ISO strings, not `Date` instances (JSON has no Date type). The first message in a conversation worked (cache miss, real `Date`); a second message sent within the 30s TTL window threw `TypeError: e.startAt.toISOString is not a function` (cache hit, string) — a real `500` surfaced live, not by a mocked test. Fixed by wrapping both date reads in `new Date(...)` before calling `.toISOString()` (harmless no-op on a real Date, correctly re-parses a cached string). Locked in with a new regression test (`context-builder.service.spec.ts`) simulating exactly the cache-hit shape.

## 6. Action validation

Two layers, matching the user's rule #8:
1. **Proposal time** (`AiService.handleToolCall`): the LLM's raw tool-call arguments are validated against a `class-validator` DTO per tool (`ai/tools/tool-payloads.dto.ts`, `forbidNonWhitelisted: true` — an LLM-proposed payload can never smuggle in an unapproved field). Invalid proposals never create an `ai_actions` row; the user gets a safe "didn't check out, please rephrase" message instead.
2. **Confirm time** (`AiService.confirmAction` → `AiActionsProcessor`): family membership is re-checked before enqueueing; the worker only executes an action still in `CONFIRMED` state (idempotent guard — see §8), then calls `ToolRegistry.execute`, which routes through the real, fully-authorized domain service.

The LLM **never** mutates Postgres directly — it can only propose a structured tool call; the mutation happens exclusively inside `ToolRegistry.execute`, called only from the confirm-queue path. Lifecycle strictly follows `PROPOSED → CONFIRMED → EXECUTING → COMPLETED/FAILED/CANCELLED` (DATABASE.md's approved enum, verified byte-for-byte).

**Tool set (7, first iteration, Appendix-F-delegated scope):** `create_task`, `complete_task`, `create_calendar_event`, `create_checklist`, `add_checklist_item`, `create_shopping_list`, `add_shopping_item` — deliberately excludes family-membership and delete tools to keep the AI's blast radius small.

## 7. Tests

**Unit (Jest, mocked `LLMProvider` — rule #10: never dependent on live OpenAI/DeepSeek calls):**
```
Test Suites: 20 passed, 20 total
Tests:       162 passed, 162 total
```
New this slice: `ai.service.spec.ts` (19 tests — conversation/message/confirm/cancel/suggestions flows, rate limiting, audit metadata safety, validation rejection), `tools/tool-registry.spec.ts` (validation + execution routing for all 7 tools), `queue/ai-actions.processor.spec.ts` (idempotency — including the exact "duplicate/redelivered job after already completed" and "stuck in EXECUTING" cases), `llm/openai-llm.provider.spec.ts` (request shaping, tool-call parsing, malformed-JSON fallback, error wrapping — OpenAI SDK itself mocked via `jest.mock("openai")`), `context-builder.service.spec.ts` (bounded queries, family scoping, cache passthrough, **and the Date/cache regression test above**).

**E2E (Jest + Supertest against live Postgres+Redis, `LLM_PROVIDER` overridden with a fully-controllable fake so the always-on regression suite needs no API key — real HTTP/DB/queue otherwise):**
```
Test Suites: 1 passed, 1 total
Tests:       21 passed, 21 total
```
6 new Slice 04 tests: suggestion→confirmation→mutation (a fake tool-call proposal, confirmed, polled through the real `ai` queue to a real `TASK_CREATE`), cancel-prevents-execution, malformed-proposal-creates-no-action, authorization-bypass negative test, suggestions-never-calls-LLM, Admin read-only with no raw-conversation exposure. Run twice independently, both fully green.

**Lint / typecheck:** both clean throughout.

## 8. Live LLM smoke test result

Performed manually against the real DeepSeek endpoint (not part of the automated suite, per rule #10 — "a separate explicitly configured integration/smoke test requiring OPENAI_API_KEY"), full transcript preserved in the backend log and DB:

1. **Plain reply:** `POST /ai/conversations/:id/messages {"content":"Hello, who are you?"}` → real LLM response identifying itself correctly per the system prompt.
2. **Tool proposal:** `"Please create a task called Buy milk for me"` → LLM correctly invoked `create_task` with `{"title":"Buy milk"}`; a real `ai_actions` row (`PROPOSED`) and `ai_tool_calls` row were created; **no task existed yet** (confirmed via `GET /tasks`).
3. **Confirm → real execution:** `POST /ai/actions/:id/confirm` → action `CONFIRMED` immediately, then asynchronously (via the real `ai` queue) `EXECUTING` → `COMPLETED`, `resultSummary: "Created task \"Buy milk\" (id f9f986eb-...)"`. Verified in Postgres: the real `tasks` row exists; audit trail shows both `AI_ACTION_CONFIRM` and `TASK_CREATE` (the latter automatically inherited from Slice 03's `TasksService.create` wiring — no special AI code path).
4. **Cancel → no mutation:** proposed a `create_checklist` for "Đi chợ", cancelled it — verified `SELECT count(*) FROM checklists WHERE title='Đi chợ'` = 0.
5. **Vietnamese UTF-8:** sent/received real Vietnamese text correctly end-to-end (an earlier apparent mangling was purely a bash/curl shell-encoding artifact, not a backend issue — reconfirmed via a proper UTF-8 file payload).
6. **RBAC, suggestions, Admin:** non-member → `403`; `GET /ai/suggestions` returned real counts and never called the LLM; `GET /admin/ai/actions(/:id)` returned real data with no raw conversation content.
7. **Real browser UI verification** (User Web `/ai`, Admin Web `/ai` + `/ai/[id]`, both against the live backend): logged in, sent messages, saw real AIMessage bubbles render (including full conversation history with correct Vietnamese), saw an AIActionCard render, clicked Confirm, watched it poll from `CONFIRMED` → `EXECUTING` → `COMPLETED` with the real result summary displayed. Admin's read-only list/detail screens rendered real data with no conversation content exposed.
8. **Real bug found and fixed via this browser testing** (distinct from the context-builder bug in §5): `GET /ai/conversations/:id` did not surface a conversation's pending `PROPOSED` action — reloading the `/ai` page after a proposal had already been made left no way to confirm/cancel it (the client only ever learned about an action from the single response that created it). Fixed by adding an additive `pendingAction` field to the endpoint's response (DB is the source of truth); verified live before/after (buttons genuinely missing on reload, then genuinely present and functional after the fix, confirmed by a full Confirm→Completed cycle through the actual UI). Locked in with a new unit test.
9. Also observed (not a bug): the LLM occasionally free-generates plain text that *reads* like a tool-call confirmation (e.g. "Proposed: Create task: X. Please review and confirm.") without actually invoking the function-calling mechanism, when earlier turns in a long conversation contain real examples of that phrasing. Verified this correctly results in `action: null` and no `ai_actions` row (the code behaved correctly — the LLM just didn't call a tool) — noted as a prompt-engineering follow-up opportunity, not a defect, in §9 below.

Cost usage during this session's testing was logged safely — `AI_MESSAGE_SEND` audit entries record `tokensUsed`/`proposedTool` only, never prompt or response text (verified by a dedicated unit test asserting the audit metadata never contains the message content).

## 9. Known limitations

- The LLM can occasionally produce plain text that *mimics* the "Proposed: ... confirm" phrasing without an actual tool call, especially later in a long conversation with prior real examples of that phrasing in its context window (§8.9). Functionally harmless (no action is created, `AIActionCard` correctly does not appear) but potentially confusing UX. A future refinement could strengthen the system prompt or use `tool_choice` forcing for clearer intent-classification turns — not addressed in this slice, kept in scope-as-specified (7 tools, base prompt).
- `GET /ai/suggestions` is deliberately rule-based, not LLM-generated (see `docs/DECISIONS.md` D11) — a cost-control choice, not a contract gap.
- The 7-tool set is a first iteration (Appendix-F-delegated scope) covering Tasks/Calendar/Checklists/Shopping create+one-follow-on-action; no delete tools, no family-membership tools. Cross-pillar AI tools (Shopping/Deal/Business pillars) remain explicitly out of scope for Slice 04 per the plan.
- `ai` queue jobs use `attempts: 1` (no automatic retry) by design — a failed execution is recorded as `FAILED` on the action (inspectable, not silently dropped) rather than retried, because tool executions are not naturally idempotent (see `docs/DECISIONS.md` D11).
- Same pre-existing, unrelated-to-Slice-04 Jest E2E open-handle warning noted in every prior slice report (BullMQ/Redis connection not force-closed in test teardown) — test-runner hygiene only.

## 10. Scope confirmation

- Implemented: AI Gateway, Family-scoped conversations/messages/actions/suggestions, the 7-tool first set, Admin read-only AI Actions views, Mobile/Web/Admin `ai` screens.
- Not touched: Shopping/Deal Radar/Business/AI Memory pillars, any cross-pillar AI tools, Slice 05+.
- No existing Slice 01-03 API contract, DB shape, RBAC rule, or UI behavior was silently changed — the one API response extension (`pendingAction` on `GET /ai/conversations/:id`) is strictly additive.
- `docs/CHONAI_CODING_PACK/**` unmodified.

## 11. Verdict

**Slice 04 is implemented and verified against the required standard: real Postgres + real Redis/BullMQ + real API + a real DeepSeek (OpenAI-compatible) LLM round trip + real E2E + real browser sessions against real Web/Admin dev servers.** Two real bugs were found and fixed via this live verification (a cached-Date/JSON bug and a missing-pending-action-on-reload bug) — neither would have surfaced from compilation or mocked tests alone. No claim in this report rests on those alone.

**Stopping here per instruction. Slice 05 has not been started and awaits explicit approval.**

# CHỌNAI Agentic Engineering Process

Adopted 2026-09-12, by Owner instruction, based on the Loop Engineering architecture
(https://github.com/cobusgreyling/loop-engineering). This is the standing process for
**every new feature/module request** on CHỌNAI going forward. It supplements — it does
not retroactively reopen — work already closed under the prior "2-Agent Control" model
(the VI/EN Gate, A1, A2; see `workthrough.md` history for that record).

Adapted to CHỌNAI's actual stack: the Owner's original template used FastAPI/Python +
React/JavaScript as an illustrative example. CHỌNAI's real stack is **NestJS/TypeORM**
(`apps/api`) and **Next.js 14 App Router** (`apps/web`, `apps/admin`), Flutter
(`apps/mobile`). All subagents below build in the project's real stack, not the
template's illustrative one.

**CHỌNAI's overall app design is already done** (see `docs/CHONAI_CODING_PACK/01_DESIGN/`
— tokens, Component Library, per-surface screen specs for User Web/Admin Web/Mobile).
The UI/UX step in this pipeline extends that existing system to cover new features; it
does not redesign the app from scratch, and it does not use an external tool
(stitch.withgoogle.com was in the Owner's original template but is skipped for CHỌNAI —
Owner decision 2026-09-12 — since it requires a Google account login neither agent may
perform).

## The pipeline

1. **`chonai-ba`** (Business Analyst) → `docs/features/<feature-slug>/USE_CASES.md`
2. **`chonai-uiux`** (UI/UX Designer) → extends `docs/design.md`
3. **`chonai-sa`** (Solution Architect) → `docs/features/<feature-slug>/ARCHITECTURE.md`
4. **`chonai-backend`** (Backend Dev) → implements in `apps/api`
5. **`chonai-frontend`** (Frontend Dev) → implements in `apps/web`/`apps/admin`
6. **`chonai-tester`** (QA/QC) → `docs/features/<feature-slug>/TEST_PLAN.md` + real tests

Each subagent's full role/responsibilities/rules are defined in its own persistent
definition under `.claude/agents/chonai-*.md` — read those for the authoritative,
detailed brief; this file is the map, not the manual.

## How the orchestrating agent (the main session) must operate

Whenever the Owner gives a new feature/task request for CHỌNAI:

1. **Decompose** the request into the pipeline's steps. Do not implement anything
   directly yourself — dispatch to the specialized subagent for each step.
2. **Run steps in order**, each reading the previous steps' output docs (this is how
   context/continuity works across subagents — they have no native memory between
   invocations, so each one's first action is always to read `workthrough.md` and the
   relevant `docs/features/<feature-slug>/*` files produced so far).
3. **If a needed specialty doesn't exist yet** (e.g. a task needs Mobile/Flutter work,
   DevOps, or Security review — none of which have a subagent defined above), create a
   new `.claude/agents/chonai-<role>.md` definition following the same structure as the
   existing six, and log its creation in `workthrough.md`.
4. **If the request is ambiguous**, stop and ask the Owner clarifying questions with
   concrete options before dispatching any subagent — do not let a subagent guess at an
   underspecified requirement.
5. **After Backend and Frontend both complete**, the orchestrating agent (not a
   subagent) runs the full system: starts/confirms the dev stack, builds both affected
   apps, and checks for compile errors — then reports the integration result in
   `workthrough.md`, distinct from each subagent's own log entry.
6. **Every subagent's output is a proposal until the Owner reviews it.** Nothing gets
   committed/staged/pushed by any subagent or by the orchestrating agent without the
   Owner's explicit instruction — this rule carries over unchanged from the prior
   2-Agent Control model.

## Local dev environment reminder (all subagents need this)

Postgres 16 (portable, port 5433): `/e/tools/pg16/pgsql/bin/pg_ctl.exe -D /e/pgdata/chonai -l /e/pgdata/server.log -o "-p 5433" start`
Redis (portable, port 6379): `nohup /e/tools/redis/redis-server.exe --port 6379 > /e/tools/redis/redis.log 2>&1 & disown`
API: `cd apps/api && nohup npm run start:dev > /tmp/api.log 2>&1 & disown` (port 3000)
Web: `cd apps/web && nohup npm run dev -- -p 3002 > /tmp/web.log 2>&1 & disown` (port 3002)
Admin: `cd apps/admin && nohup npm run dev > /tmp/admin.log 2>&1 & disown` (port 3001)

These background processes are frequently reaped between sessions on this machine —
always verify liveness before assuming the stack is up, and check `apps/web/.env.local`'s
`NEXT_PUBLIC_API_BASE_URL` against the current `ipconfig` IPv4 if Web shows a white
screen (documented recurring LAN-IP-drift issue on this machine).

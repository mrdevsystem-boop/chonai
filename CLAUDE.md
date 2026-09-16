# CHỌNAI — Project Instructions

CHỌNAI is a Vietnamese family/consumer app: NestJS/TypeORM API (`apps/api`), Next.js 14
App Router Web (`apps/web`) and Admin (`apps/admin`), Flutter Mobile (`apps/mobile`),
PostgreSQL 16, Redis + BullMQ. Canonical spec/design docs live under
`docs/CHONAI_CODING_PACK/` — read-only, never modified by implementation work.

## Standing process for new feature/module requests

**Every new feature or module request must go through the Agentic Engineering pipeline
documented in [docs/AGENTIC_PROCESS.md](docs/AGENTIC_PROCESS.md):**
BA → UI/UX → SA → Backend → Frontend → Tester, using the persistent subagent
definitions under `.claude/agents/chonai-*.md`. Do not implement a new feature directly
without going through this pipeline. See `docs/AGENTIC_PROCESS.md` for the full
orchestration rules (how to decompose a request, when to create a new subagent
specialty, how each subagent re-establishes context, and the final integration/build
report requirement into `workthrough.md`).

This process governs *new* work. It does not reopen anything already closed/locked —
see `workthrough.md` for the running history of what's been decided and built.

## Git safety (always in effect, not just during a specific gate)

- Never `git add .` or `git add -A` — only explicit named-file staging, and only when
  the Owner explicitly authorizes staging/committing.
- Never `git commit` or `git push` without the Owner's explicit instruction.
- Preserve `apps/api/src/families/families.service.spec.ts` exactly as-is — a
  separately Owner-approved, test-only change; do not touch it as part of unrelated
  work.

## Verification standard

Never claim a feature/fix is complete based on compilation or mocked tests alone.
Exercise it for real: real Postgres/Redis, real HTTP calls, real browser session for UI
work. See `.claude/agents/chonai-tester.md` and `.claude/agents/chonai-backend.md` /
`chonai-frontend.md` for the specifics of what "real verification" means per layer.

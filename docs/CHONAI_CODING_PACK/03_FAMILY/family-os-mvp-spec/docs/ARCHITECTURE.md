# FAMILY OS — ARCHITECTURE v1.0

Clients -> NestJS modular monolith -> PostgreSQL.
Redis supports cache, rate limiting, locks, idempotency and queues.
Async pattern: DB transaction -> commit -> domain event -> queue -> worker -> external side effect.

Domains:
auth, users, families, calendar, tasks, checklists, shopping, products, notifications, ai.

AI:
User -> AI Gateway -> context -> LLM -> structured output -> validation -> permission -> confirmation -> tool -> audit.

AI never accesses PostgreSQL directly.

# CHỌNAI — IMPLEMENTATION_PLAN.md

**Status: read-only repository assessment and implementation plan. No application source code, migrations, infrastructure, dependencies, or design files were created or modified to produce this document. This is the only file created by this task.**

**Prepared:** 2026-08-14
**Scope of this task:** inspect `docs/CHONAI_CODING_PACK/` and the actual repository, then produce this plan. Slice 01 is **not** implemented by this document — implementation starts only after this plan is explicitly approved.

---

## 1. Executive Summary

CHỌNAI is a Vietnamese consumer app (Trang chủ/Home, AI, Deal Radar, Gia đình/Family, Tôi/Profile) shipping as Flutter Mobile, Next.js User Web, Next.js Admin Web, on a NestJS/PostgreSQL/Redis/BullMQ backend. The design package (77 screens, 35 components, canonical design tokens) is complete. The **Family module** (Tasks/Calendar/Checklists/Shopping-list/Members/Invitations), **Auth/RBAC**, **Notifications**, **Admin (read-only Users/Families + Audit Logs)**, and **Family-scoped AI** have an **APPROVED** API/DB contract and are buildable now. **Shopping, Deal Radar, Business, and AI Memory** are **PARTIALLY READY** — their CRUD/read surface is drafted and buildable, but each has one specific, named external-integration gap (price-data ingestion, payment processor, CRM routing, OAuth) that must be built behind a stub interface, never guessed.

The target repository (`E:\son\working\app\code\chonai`, git remote `origin/main`) currently contains **only** documentation: a `README.md` and the `docs/CHONAI_CODING_PACK/` package itself. **No application code, no scaffolding, no dependencies, and no infrastructure exist in this repository today.** This plan documents how the approved design/spec package maps onto this empty repository and proposes a 9-slice, dependency-ordered build sequence starting from that empty state. Per the task's strict read-only rule, no scaffolding is created by this plan — `/apps`, `/packages`, `/backend`, etc. are **proposed structure only**, to be created starting in Slice 01 after approval.

---

## 2. Repository Assessment

**TARGET REPOSITORY IS CURRENTLY EMPTY / MINIMAL.**

- Path: `E:\son\working\app\code\chonai`
- Git: `main` branch, up to date with `origin/main`, working tree clean, 3 commits total (`Initial commit` → `Update README.md` → `Add CHONAI coding design package`).
- Contents: `README.md` (one line: *"CHỌNAI project documentation and AI coding handoff materials."*) and `docs/CHONAI_CODING_PACK/` (the design/spec package this plan is built from).
- No source code in any language, no `package.json`/`pubspec.yaml`/`*.csproj`/`go.mod`/etc., no `Dockerfile`/`docker-compose*.yml`, no CI config, no `.env*`, no migrations, no tests, anywhere in the repository (verified by exhaustive recursive search).
- Nothing in this repository was assumed to be empty — it was inspected and confirmed empty before writing this plan, per the task's instruction not to assume.

Consequence: every "existing X" question in §3 below (backend, frontend, DB, Redis, queues, auth, RBAC, CI/CD, Docker, tests, reusable modules) has the same answer — **none exists yet.** This plan is therefore a **greenfield build plan constrained by an already-approved design/spec contract**, not a migration or extension of existing code.

---

## 3. Current Repository Structure

```
chonai/
├── README.md
└── docs/
    └── CHONAI_CODING_PACK/
        ├── 01_DESIGN/            (Mobile.dc.html, User Web.dc.html, Admin Web.dc.html,
        │                          Component Library.dc.html, component-data.js,
        │                          COMPONENT_SPEC.md, tokens/*.json)
        ├── 02_SOURCE/            (CHONAI_SOURCE_PACK_V2 — recovered visual source boards,
        │                          00_INDEX (source-of-truth rules, provenance),
        │                          99_CONTEXT_ONLY (non-authoritative review docs))
        ├── 03_FAMILY/            (family-os-mvp-spec/docs — ACCEPTANCE, AI, API, ARCHITECTURE,
        │                          DATABASE, DESIGN, PRODUCT, SCREENS, TESTING, UX — the
        │                          APPROVED EXISTING SPEC for the Family module)
        └── 04_ENGINEERING/       (FINAL_AI_CODING_HANDOFF.md, CHONAI_DESIGN_TO_CODE_PACKAGE.md,
                                   CHONAI_API_DB_CONTRACT.md, CHONAI_API_DB_FINAL_REVIEW.md,
                                   OPEN_ISSUES.md, CHONAI_SOURCE_CONFLICT_DECISIONS.md,
                                   AI_CODING_QUICKSTART.md)
```

No `apps/`, `packages/`, `backend/`, `mobile/`, `web/`, `admin/`, `database/`, or `infrastructure/` directories exist. None are created by this document.

---

## 4. Existing Technology Stack

**None.** There is no application code, so there is no "existing" stack to report — only the *proposed* target stack from `FINAL_AI_CODING_HANDOFF.md` §4 (see §10 below). No package manager, lockfile, or dependency manifest exists anywhere in the repository. No language/framework version is pinned anywhere yet; version selection (e.g. Node LTS, Flutter stable channel, PostgreSQL major version) is not specified by any source document and must be decided at Slice 01 kickoff, not invented here.

---

## 5. Proposed Architecture

Per `FINAL_AI_CODING_HANDOFF.md` §2–§3 (reference architecture, explicitly marked "proposed — no repo connected to this project"):

```
CHỌNAI
├── AI CORE / AI AGENT     (cross-domain: intent → memory → reasoning → tool → confirm → mutate)
├── SHOPPING                (product search/compare/AI shopping — PARTIALLY READY)
├── DEAL RADAR              (watchlist, price tracking, deal score, alerts — PARTIALLY READY)
├── GIA ĐÌNH / FAMILY       (optional module: calendar, tasks, checklists, shopping list, members — APPROVED)
├── BUSINESS                (advisor, solution recommendation, lead capture — PARTIALLY READY)
└── TÔI / PROFILE           (profile, AI memory, preferences, settings, notifications)
```

Proposed repository layout (reference architecture from the handoff, **not yet created**):
```
/apps
  /mobile        Flutter (Android + iOS)
  /web           Next.js — User Web
  /admin         Next.js — Admin Web
  /api           NestJS backend
/packages
  /design-tokens generated from tokens/*.json
  /shared-types  DTOs shared between /api and /web,/admin
/infra           IaC, Docker Compose (dev), migration configs
/docs            this plan + the CHONAI_CODING_PACK
```

---

## 6. Architecture Adaptation to Actual Repository

Because the repository is empty, no adaptation conflict exists between "proposed layout" and "existing layout" — there is nothing to reconcile or preserve. The proposed layout in §5 can be created as-is at Slice 01, **but is not scaffolded by this document** per the task's strict read-only rule. One adaptation is still worth recording: the handoff's proposed layout was written before any repository was connected, so its assumption ("no code-source was connected to this project") is now literally true of `E:\son\working\app\code\chonai` — the proposed layout is not a hypothetical anymore, it is simply the next unblocked action, gated on plan approval.

---

## 7. Missing Historical/Reference Artifacts

The following documents are referenced by documents inside `CHONAI_CODING_PACK` but are **not present** anywhere in this repository:

| Missing document | Referenced by | Notes |
|---|---|---|
| `SPEC_DELTA.md` | `AI_CODING_QUICKSTART.md` (as the "authoritative API/Database/Authorization/Audit delta"); `OPEN_ISSUES.md` | Its content appears to have been folded into `OPEN_ISSUES.md` §E–H (the C1–C17 decision log) and `FINAL_AI_CODING_HANDOFF.md`, but the file itself is absent. Not recreated here. |
| `PRE_CODING_REVIEW.md` | `AI_CODING_QUICKSTART.md` | Absent. Not recreated here. |
| `CHONAI_FINAL_DESIGN_REVIEW.md` | `FINAL_AI_CODING_HANDOFF.md` (precedence #3, cited ~10 times), `CHONAI_DESIGN_TO_CODE_PACKAGE.md` | Absent. Screen counts/registry it would contain are reproduced in `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §5–8 instead, which this plan treats as the practical source of truth for the screen registry. |
| `CHONAI_SOURCE_RECONCILIATION_V4.md` | `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §1 | Absent. |

Per instruction, **none of these are recreated or their contents guessed.** Planning proceeds using the documents that are actually present and internally consistent (`FINAL_AI_CODING_HANDOFF.md`, `CHONAI_DESIGN_TO_CODE_PACKAGE.md`, `CHONAI_API_DB_CONTRACT.md`, `CHONAI_API_DB_FINAL_REVIEW.md`, `OPEN_ISSUES.md`, `CHONAI_SOURCE_CONFLICT_DECISIONS.md`, `AI_CODING_QUICKSTART.md`, and the Family module's `API.md`/`DATABASE.md`/`ARCHITECTURE.md`).

**Additional inconsistency found and flagged (not silently resolved), per `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §19's own instruction to stop and report conflicts:** `AI_CODING_QUICKSTART.md` §5–§6 refers to "the 9 vertical slices from handoff §21" and cites handoff "§17" and "§20" for staging shape and critical test flows. In the `FINAL_AI_CODING_HANDOFF.md` actually present in this repository (44 numbered sections + appendices A–K), §21 is "Redis — Implementation Contract", §17 is "Admin Web Architecture", and §20 is "Database Migrations" — none of these match the quickstart's description, and no section anywhere enumerates exactly "9 vertical slices." This indicates `AI_CODING_QUICKSTART.md` was written against an earlier, differently-numbered version of the handoff (likely the pre-CHỌNAI, Family-OS-only handoff) and was not updated when the handoff was expanded to 44 sections. The quickstart's *substantive* instructions (what Slice 01 contains, what must not be guessed) remain internally clear and are used as-is in §35 below; its stale section cross-references are not followed literally. §35 constructs a 9-slice plan honoring this document's own required structure, built from the handoff's actual §41 Implementation Order and Appendix I Revised Implementation Order — not from a "§21" table that does not exist in the current handoff.

---

## 8. Approved Decisions and Constraints

Carried forward exactly as specified, none reinterpreted:

- **C12 (invitation expiry):** intentionally unresolved. Implement as configuration only — `INVITATION_EXPIRY_SECONDS` (or equivalent env-driven config name), no hard-coded or invented business value, no duration implied anywhere in UI copy (neutral "expires" wording only). **Non-blocking for Slice 01** — the config key exists and is read at runtime; its concrete value is an operational decision made later.
- **B1 (PriorityPicker URGENT color):** do not invent a color for URGENT beyond what canonical design/token files explicitly define. `tokens/colors.json` (read directly, §17 below) is the only source of truth for color values; it does not define a distinct URGENT color today. Keep deferred — implement the 4-value `Priority` enum (`LOW, NORMAL, HIGH, URGENT`) at the data layer per `DATABASE.md`, but do not invent a URGENT-specific visual treatment beyond what the token files supply.
- **B3 (ShoppingItem CANCELLED):** applies only to the Family module's `ShoppingItem.status = CANCELLED` (per `DATABASE.md`'s `Shopping: NEEDED, IN_CART, PURCHASED, CANCELLED` enum) — **not** the Task lifecycle's `CANCELLED`, a separate state machine. `CANCELLED` must remain a valid, storable `shopping_items.status` value. No new visual/filter behavior for it is invented beyond what canonical design/spec defines (currently: no confirmed UI treatment exists for it — implement the enum value at the data/API layer; do not add filter chips or list-visibility logic for it that isn't in the design artifacts).
- **Task lifecycle** (separate from B3): `TODO → IN_PROGRESS → COMPLETED`, and `TODO`/`IN_PROGRESS → CANCELLED` requiring explicit user confirmation. No other transition exists. `COMPLETED`/`CANCELLED` are terminal/read-only.
- **Cloud provider:** **NOT YET SPECIFIED.** Do not choose AWS/Azure/GCP/Viettel Cloud/etc., at any point in this plan or its implementation. Local development uses Docker Compose (Postgres, Redis, backend, workers). Staging/Production infrastructure target is an explicit open item (§32) blocking only staging/production deployment, not local development or Slice 01–08 implementation.
- **External integration boundaries — do not invent providers, keep these exact boundaries:**
  - Shopping / Deal Radar → `PriceIngestionPort` interface, stub implementation only.
  - Deal Radar Pro → billing/payment integration boundary, stub/unimplemented `subscription/upgrade`.
  - Business → `LeadRoutingPort` interface, stub implementation only.
  - AI Memory → OAuth/retailer-integration boundary and retention/deletion semantics, left as explicit unimplemented TODOs with a tracking issue.
  - These four domains remain **PARTIALLY READY** throughout this plan. They are never silently downgraded to READY (i.e., never given a real, unstubbed integration) and never treated as globally BLOCKED (their approved CRUD/read surface is buildable now, per `CHONAI_API_DB_FINAL_REVIEW.md`).

---

## 9. Blocking vs Non-Blocking Decisions

| Item | Blocks | Does not block |
|---|---|---|
| C12 (invitation expiry duration) | Choosing/hardcoding a final expiry value | Building the invitation feature itself (config-driven, Slice 01) |
| B1 (URGENT color) | A confirmed URGENT-specific visual treatment | Storing/transitioning the 4-value Priority enum (Slice 01/02) |
| B3 (ShoppingItem CANCELLED UI) | A confirmed filter/visual treatment for cancelled shopping items | Storing the CANCELLED enum value (Slice 02) |
| Cloud provider | Staging/Production deployment (§30) | Local development, Slices 01–08 implementation |
| Merchant/price-data ingestion source | Real product/price data in Shopping & Deal Radar (Slice 06) | Building Shopping/Deal Radar's schema+CRUD/read surface behind `PriceIngestionPort` |
| Deal Radar Pro billing/payment processor | Implementing `subscription/upgrade` beyond a stub | Watchlist/alert CRUD (Slice 06) |
| Business CRM/lead-routing destination | Real operational lead routing | Lead capture + solutions read surface behind `LeadRoutingPort` (Slice 07) |
| Business solutions-catalog maintenance process | Live/current catalog data | Catalog *read* surface against seeded/mock rows (Slice 07) |
| AI Memory retention/deletion semantics | Finalizing delete-all/export backend behavior | Preferences CRUD + memory list (Slice 08) |
| AI Memory connected-retailer OAuth | Any connected-account linking feature (entire sub-feature) | Rest of AI Memory (Slice 08) |
| `SPEC_DELTA.md` / `PRE_CODING_REVIEW.md` / `CHONAI_FINAL_DESIGN_REVIEW.md` / `CHONAI_SOURCE_RECONCILIATION_V4.md` missing (§7) | Nothing directly — their content is either superseded by present documents or was never load-bearing for a specific implementation decision found during this assessment | All slices, using the present canonical documents |

---

## 10. Technology Stack (proposed target)

Per `FINAL_AI_CODING_HANDOFF.md` §4 — none of this is installed or scaffolded yet:
- **Mobile:** Flutter (Android + iOS, single codebase).
- **User Web / Admin Web:** Next.js, React, TypeScript.
- **Backend:** NestJS, TypeScript, REST. Layering: Controller → Application/Service → Repository → Infrastructure.
- **Database:** PostgreSQL (sole source of truth).
- **Cache/ephemeral:** Redis.
- **Queues:** BullMQ on Redis (approved — do not substitute Kafka/RabbitMQ/SQS).
- **Object storage:** S3-compatible (exact vendor not yet specified).
- **AI:** Backend-mediated AI Gateway → LLM provider; frontend never holds provider secrets.

Exact minor/patch versions, ORM/migration tool choice, and specific package selections are not specified by any source and fall under "what the AI Coding Agent IS allowed to decide" (`FINAL_AI_CODING_HANDOFF.md` Appendix F) — to be fixed at Slice 01 kickoff and documented in the repository at that time, not guessed here.

---

## 11. Application Architecture

`Clients (Mobile/Web/Admin) → NestJS modular monolith → PostgreSQL`, with Redis supporting cache/rate-limiting/locks/idempotency/queues (per `ARCHITECTURE.md`, Family module — approved, and consistent with `FINAL_AI_CODING_HANDOFF.md` §4/§21–22). Async pattern: DB transaction → commit → domain event → queue → worker → external side effect. Backend domains (approved, Family module): `auth, users, families, calendar, tasks, checklists, shopping, products, notifications, ai`. AI never accesses PostgreSQL directly — it goes through the same authorized service layer as any client (`ARCHITECTURE.md`; `FINAL_AI_CODING_HANDOFF.md` §24).

---

## 12. Database Architecture

PostgreSQL is the sole source of truth; no other datastore may hold persistent business-critical data (`FINAL_AI_CODING_HANDOFF.md` §18, Appendix G). Local dev: Docker Postgres. Staging/Production: managed Postgres, migrations applied only through the CI/CD pipeline (§27) — never manual schema edits against any environment, especially production.

**Responsibility split (application code vs. database migration vs. infrastructure provisioning) — per `FINAL_AI_CODING_HANDOFF.md` §6a/§20a/§20b:**

| Layer | Owner | Includes |
|---|---|---|
| **Infrastructure provisioning** | DevOps/Infrastructure (not the coding agent) | PostgreSQL instance/service, network, storage volume, backup policy, HA/replication, connection credentials/secret provisioning |
| **Database migration** | AI Coding Agent (application-side), applied via CI outside local/dev | Versioned migration files; applied to LOCAL directly by the agent; applied to STAGING/PRODUCTION only by CI/CD (§27), never by hand |
| **Application code** | AI Coding Agent | Tables, columns, indexes, constraints, foreign keys, views, migration authorship, seed data, repository/DAO code |

Full lifecycle sequence (§20b, unchanged, to be followed for every schema change starting Slice 01): product/data-model approval → schema authored → versioned migration file authored → applied to LOCAL (agent may run directly) → automated tests pass → CI applies to STAGING → staging validation → approved deployment applies to PRODUCTION (human-gated) → backup/rollback plan confirmed before and after. **No direct ad-hoc production `CREATE`/`ALTER`/`DROP` by the coding agent, ever.**

**Approved schema (Family module, `family-os-mvp-spec/docs/DATABASE.md`)** — reproduced here for planning reference only, not re-derived:
- Tables: `users, families, family_members, family_invitations, calendar_events, event_members, tasks, task_events, checklists, checklist_items, shopping_lists, shopping_items, products, product_offers, ai_conversations, ai_messages, ai_actions, ai_tool_calls, notifications, notification_preferences, audit_logs`.
- Conventions: UUID ids, UTC timestamps, `deleted_at` for appropriate soft deletes only.
- Indexes: `tasks(family_id,status)`, `tasks(family_id,assignee_id)`, `tasks(family_id,due_at)`, `calendar_events(family_id,start_at)`, `checklist_items(checklist_id,position)`.
- Enums: `Task: TODO, IN_PROGRESS, COMPLETED, CANCELLED`; `Priority: LOW, NORMAL, HIGH, URGENT`; `Shopping: NEEDED, IN_CART, PURCHASED, CANCELLED`; `AI action: PROPOSED, CONFIRMED, EXECUTING, COMPLETED, FAILED, CANCELLED`.
- Additional approved table (`FINAL_AI_CODING_HANDOFF.md` §19, C17): `audit_logs (id, actor_user_id, actor_type, action, resource_type, resource_id, family_id, request_id, ip_address, user_agent, metadata, created_at)` — append-only, never editable/deletable via Admin UI, never stores passwords/OTPs/tokens/API keys/secret values.

**PROPOSED, not approved** (`CHONAI_API_DB_CONTRACT.md`) — buildable behind the stub boundaries in §8, never treated as approved:
- Shopping: `products, merchants, product_merchant_prices`.
- Deal Radar: `price_history_points, deal_watchlist_items, price_alerts, user_subscriptions`.
- Business: `business_leads (7-field set is APPROVED DECISION, table shape is PROPOSED), business_solutions`.
- AI Memory: `user_preferences, ai_memory_entries, connected_retailer_accounts`.

**Not yet modeled, not invented here:** none beyond the above — every domain now has at least a drafted (if not approved) shape per `CHONAI_API_DB_FINAL_REVIEW.md`.

---

## 13. Redis Architecture

Purpose: cache, rate limiting, distributed locks, BullMQ job storage, ephemeral session/OTP state — **not** the source of truth (`FINAL_AI_CODING_HANDOFF.md` §21). Responsibility split: **Infrastructure** provisions the Redis instance/cluster, network, persistence/HA; **Application code** (coding agent) owns client code, key design, TTL policy, and cache-invalidation logic.

- Cache key naming convention: **NOT SPECIFIED/PROPOSED** — adopt a consistent `domain:entity:id` style at Slice 01 and document it in code; do not invent per-feature ad hoc schemes.
- TTL: every cache entry requires a TTL, no exceptions.
- Invalidation: **NOT SPECIFIED/PROPOSED** — pick write-through or explicit invalidation-on-mutation at Slice 01 and apply it consistently thereafter.
- Serialization: JSON is the safe default absent a stated preference.
- Failure behavior: Redis unavailability degrades gracefully for cache use (miss → fall through to Postgres); for rate-limiting/locks, fail closed per the feature's own risk profile (decided and documented per feature, not generically here).
- Confirmed uses only: cache, rate limiting, distributed locks, BullMQ backing store, ephemeral session/OTP state. No other use is approved.

---

## 14. Queue/Worker Architecture

**Queue technology: BullMQ on Redis — approved, do not substitute** (`FINAL_AI_CODING_HANDOFF.md` §22). Responsibility split: **Infrastructure** provisions the queue/broker (i.e., the Redis instance backing it); **Application code** (coding agent) owns producer, consumer, worker implementations, retry/backoff policy, and dead-letter handling.

- Queues: `notifications, reminders, ai, email, analytics, cleanup`.
- Retry/backoff: exponential per queue, tuned per job type — not numerically specified; implement per BullMQ defaults unless a job's risk profile demands otherwise, and document the choice in code.
- Dead-letter handling: failed jobs after max retries move to a failed-job store for manual/alerted review — never silently dropped.
- Idempotency: every job handler must be safe to run twice (natural keys/upsert semantics), since retries are expected.
- Monitoring: success/failure/retry counts, duration, backlog — feeds §26 Observability.
- The `price-ingest` job (populating `product_merchant_prices`/`price_history_points` from an external source) is **BLOCKED** — no data source is named anywhere in the source materials; do not implement it beyond a `PriceIngestionPort` stub (§8).

---

## 15. Authentication and RBAC

**Authentication:** OTP-based (login → OTP → session), per `API.md`'s approved `POST /auth/request-otp` / `POST /auth/verify-otp` / `POST /auth/refresh` / `POST /auth/logout` / `GET /auth/me`. Same auth serves Mobile and User Web. **Admin Web uses a separate authentication/authorization model** — not the consumer auth (`FINAL_AI_CODING_HANDOFF.md` §16).

**Family RBAC (C7, approved):**
- **OWNER:** view, invite, remove member, change MEMBER role, change ADMIN role, remove ADMIN, edit family, delete family.
- **ADMIN:** view, invite, remove member, change MEMBER role (not ADMIN/OWNER rows).
- **MEMBER:** view only.
- Backend is authoritative; hiding UI buttons is never the enforcement mechanism (C13/C14).

**Admin platform RBAC (C15, approved) — a dedicated model, not a reuse of family roles:**
- `PLATFORM_VIEWER`: view-only across all admin modules (minimum role for any Admin Web access).
- `PLATFORM_SUPPORT`: + support/operational mutations (role tier approved; **no such mutation exists yet** — defined ahead of capability, not the reverse).
- `PLATFORM_ADMIN`: + system/platform administration.
- **C16 (approved):** Users and Families are **read-only** in Admin for MVP — no suspend/disable/delete/lock operation exists or should be built, ever, even if convenient.

**Must never be conflated:** family roles (OWNER/ADMIN/MEMBER) and Admin platform roles (PLATFORM_VIEWER/SUPPORT/ADMIN) are unrelated systems; neither is derived from the other.

---

## 16. API Architecture

Base path (Family module, approved): `/api/v1`. Response envelope: success `{ "data": {}, "meta": { "requestId": "..." } }`; error `{ "error": { "code": "TASK_NOT_FOUND", "message": "...", "requestId": "..." } }`.

**APPROVED endpoints (`API.md`):**
- Auth: `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`.
- Family: `GET/POST /families`, `GET/PATCH /families/:familyId`, `GET /families/:familyId/members`, `POST /families/:familyId/invitations`, `PATCH/DELETE /families/:familyId/members/:memberId`; plus `DELETE /families/:familyId` and Owner-only edit (C13, added to the approved set).
- Tasks: `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/:id`, `POST /tasks/:id/complete`, `POST /tasks/:id/reopen` (plus `start`/`cancel` per the 4-state lifecycle, C8).
- Calendar: `GET/POST /calendar/events`, `GET/PATCH/DELETE /calendar/events/:id`.
- Checklists: `GET/POST /checklists`, `GET/PATCH/DELETE /checklists/:id`, `POST /checklists/:id/items`, `PATCH/DELETE /checklists/:id/items/:itemId`, `POST /checklists/:id/items/:itemId/complete`.
- Shopping (Family list): `GET/POST /shopping/lists`, `GET /shopping/lists/:id`, `POST /shopping/lists/:id/items`, `PATCH/DELETE /shopping/items/:itemId`, `POST /shopping/items/:itemId/complete`.
- AI (Family-scoped): `POST /ai/conversations`, `GET /ai/conversations`, `GET /ai/conversations/:id`, `POST /ai/conversations/:id/messages`, `GET /ai/actions/:id`, `POST /ai/actions/:id/confirm`, `POST /ai/actions/:id/cancel`, `GET /ai/suggestions` (read-only, C6).
- Profile: `PATCH /users/me` (`displayName`, `avatar` only, C3).
- Notifications: `GET /notifications`, `PATCH /notifications/read-all` (C11).
- Admin (C15, `/api/v1/admin/*`, all `GET`-only, min `PLATFORM_VIEWER`): users, families (+detail), tasks, calendar, checklists, shopping, notifications, ai actions, `dashboard/summary`, `audit-logs` (+ detail).

**PROPOSED, not approved** (`CHONAI_API_DB_CONTRACT.md`) — build behind the §8 stub boundaries:
- Shopping: `GET /shopping/products`, `GET /shopping/products/:id`, `GET /shopping/products/:id/merchant-prices`, `POST /shopping/products/compare`, `POST /ai/shopping/assess`.
- Deal Radar: `GET/POST /deal-radar/watchlist`, `PATCH /deal-radar/watchlist/:id`, `GET /deal-radar/products/:id/price-history`, `POST /deal-radar/price-alerts`, `PATCH/DELETE /deal-radar/price-alerts/:id`, `GET /deal-radar/subscription`; `POST /deal-radar/subscription/upgrade` is **BLOCKED**.
- Business: `POST /business/leads`, `GET /business/leads/me`, `GET /business/solutions`, `GET /business/solutions/:id`, `POST /business/solutions/compare`, `POST /ai/business/advisor`.
- AI Memory: `GET /ai-memory`, `DELETE /ai-memory/:id`, `DELETE /ai-memory`, `GET /ai-memory/export`, `GET/PATCH /ai-memory/preferences`; `GET/POST/DELETE /ai-memory/connected-accounts` is **BLOCKED**.

Routes referenced in the screen registry (§18–20) are illustrative, not a confirmed controller-route contract per se — final NestJS route naming is confirmed against actual controllers at implementation time without changing the underlying resource/action semantics above.

---

## 17. Design System / UI Architecture

**Canonical tokens** (read directly from `docs/CHONAI_CODING_PACK/01_DESIGN/tokens/*.json` at implementation time — verified present and matching the handoff during this assessment):
- Colors (`tokens/colors.json`): action.primary `#6C5CE7`, status.success `#26CC71`, status.warning `#F1C40F`, accent.deal `#FF6B68` (must never equal status.error), status.error `#DC2626`, text.primary `#171717`, background.primary `#FFFFFF`, background.secondary `#F7F7F5`.
- Spacing (`tokens/spacing.json`): 4pt scale — 4/8/12/16/20/24/32/40/48.
- Radius (`tokens/radius.json`): sm4/md8/lg12/xl16/xxl24 + `pill`=9999 (chips/badges/pill filters only).
- Typography (`tokens/typography.json`): Be Vietnam Pro (canonical, per resolved Conflict 2 in `CHONAI_SOURCE_CONFLICT_DECISIONS.md` — SF Pro Display/SF Pro-Inter are historical references only).
- Dimensions (`tokens/dimensions.json`): touch targets ≥44px.
- Elevation/Motion: **DEFERRED/NON-BLOCKING** (D7/D8) — use the existing proposed values in `tokens/*.json` as-is; do not invent a CHỌNAI-specific system.

**Never hardcode a value where a token file already defines it.**

**Component library:** 35 components, stable names, 1:1 mapped across Flutter/React by name (never renamed/versioned, e.g. `TaskRow` stays `TaskRow` everywhere) — 30 base (Button, Input, SearchInput, IconButton, Checkbox, Radio, Switch, Avatar, AvatarGroup, Card, TaskRow, EventRow, ChecklistItem, ShoppingItem, MemberRow, NotificationRow, BottomSheet, Modal, DatePicker, TimePicker, MemberPicker, PriorityPicker, Toast, Snackbar, EmptyState, ErrorState, Skeleton, AIMessage, AISuggestion, AIActionCard) + 5 CHỌNAI-specific (Chip/Tag, ProductCard, DealScoreBadge, ComparisonTable, LeadForm — 7 fields, APPROVED DECISION: Full name, Phone, Email, Company name, Số lượng nhân sự, Ngân sách dự kiến, Needs).

**Design-to-code traceability process** (per `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §17/§19 — to be followed for every screen at implementation time, not performed by this document):
1. Read the screen's entry in `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §6–8 (Screen Registry).
2. Open the referenced design artifact (`Mobile.dc.html` / `User Web.dc.html` / `Admin Web.dc.html`) at that screen's ID.
3. Read the referenced component definitions in `Component Library.dc.html` (cross-checked against `component-data.js` and `COMPONENT_SPEC.md`).
4. Read the referenced tokens in `tokens/*.json`.
5. Read the route, state definitions (§9), API contract status (§13, `CHONAI_API_DB_CONTRACT.md`), and authorization rules (§15).
6. Implement without redesigning — reproduce visual design, interactions, and state transitions exactly; never invent a new color/spacing/radius/component/route/API behavior/DB field.
7. **If any information conflicts between the manifest and the underlying `.dc.html` artifacts: stop and report the conflict** — do not silently choose one source over the other (this is the same rule this plan itself followed in §7 above).

The `.dc.html` files are visual/interaction references, not production code, and are never modified by implementation work.

---

## 18. Mobile Architecture

Flutter, single codebase for Android + iOS, 390px baseline, SHARED MOBILE DESIGN (no platform-specific screens — only interaction-pattern differences: iOS swipe-back vs. Android system back, native date/time pickers). Bottom navigation: **Trang chủ · AI · Deal · Gia đình · Tôi** (5 tabs). 31 screens total (20 KEEP, 2 ADAPT, 9 NEW) — see `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §6 for the full per-screen table (route/components/states/API intent/authz/status). Flutter widgets are built from the design specs directly, not ported from React source.

---

## 19. User Web Architecture

Next.js/React. IA: **Home · AI · Deal · Family · Profile(Hồ sơ)** primary sidebar, with Tasks/Calendar/Checklists/Shopping-list/Members collapsed under Family, and Notifications/Settings/AI-Memory/Preferences/Business collapsed under Profile. Responsive: Desktop/Tablet/Mobile-width browser with structural reflow (CSS grid `auto-fit`/`minmax`, `flex-wrap` for rows, fixed-width centered dialogs for modals) — never a stretched Mobile layout. 25 screens total (18 KEEP, 2 ADAPT, 5 NEW) — see `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §7. **User Web Shopping is confirmed DEFERRED / NOT MVP** — no dedicated product list/detail screen exists in this registry; product discovery on Web goes only through `ai` + `dealRadar`'s cards. Do not create one.

---

## 20. Admin Web Architecture

Next.js/React, desktop-first (tables degrade to horizontal scroll below tablet, not stacked cards — the deliberate divergence from User Web). 21 screens, **all classified KEEP**, all **read-only for Users/Families (C16)**: Dashboard, Users(+detail), Families(+detail), Tasks(+detail), Calendar(+detail), Checklists(+detail), Shopping(+detail), Notifications(+detail), AI(+action detail), Audit Logs(+detail), Settings — see `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §8. No CHỌNAI-pillar-specific admin surfaces exist because no source board depicts them; do not invent Deal/Business admin views.

---

## 21. AI Architecture

`Client → Backend → AI Gateway → LLM Provider`. Frontend never contains LLM secrets. Core loop: **Intent → Memory → Reasoning/Planning → Tool selection → (mutation?) Confirmation → Execution → Result.** Read-only suggestions (`GET /ai/suggestions`, Family-scoped version approved) never mutate on their own. Any mutating AI action follows: **Suggestion → Review → Confirm (explicit user action) → Backend authorization check → Mutation → Result.** The AI Gateway calls the same authorized service layer a human-initiated request would — **no bypass path**, ever (Appendix G). AI action lifecycle: `PROPOSED → CONFIRMED → EXECUTING → COMPLETED / FAILED / CANCELLED`.

**AI tool domains:** Search, Shopping, Deal Radar, Family, Business, Calendar, Notification. Family-scoped tools are approved now; **cross-pillar tools (Shopping/Deal/Business) remain gated behind their domain's own PARTIALLY READY status** (§8/§22) — they may read/propose against the approved CRUD/read surface built in Slices 06–08, but must route any mutation through the same confirmation flow and must never write directly from the AI Gateway.

---

## 22. External Integration Boundaries

Per §8's approved constraint, exactly these four boundaries and no others:

| Domain | Boundary | Interface name | Status |
|---|---|---|---|
| Shopping / Deal Radar | Merchant/price-data ingestion | `PriceIngestionPort` | Stub only — no scraper or paid data provider chosen or built |
| Deal Radar Pro | Billing/payment | (unnamed — no processor chosen) | Stub only — `subscription/upgrade` unimplemented beyond the stub |
| Business | Lead routing (CRM/inbox destination) | `LeadRoutingPort` | Stub only — no CRM/inbox chosen |
| AI Memory | Retailer OAuth/integration; retention/deletion semantics | (unnamed — no OAuth spec exists) | Unimplemented, tracked as an open TODO — entire connected-accounts sub-feature is out of scope until resolved |

Each stub/port must be swappable for a real implementation later without redesigning the surrounding domain (`FINAL_AI_CODING_HANDOFF.md` §43a).

---

## 23. Environment Strategy

Three environments — Development, Staging, Production — each with its own database, Redis, object storage, credentials, and configuration; production secrets are never shared with development (`FINAL_AI_CODING_HANDOFF.md` §5).

| | LOCAL | DEV | STAGING | PRODUCTION |
|---|---|---|---|---|
| Database | Docker Postgres | Docker or shared dev instance | managed Postgres | managed Postgres |
| Redis | Docker Redis | Docker or shared dev instance | managed Redis | managed Redis |
| Queue | in-process/Docker Redis+BullMQ | same | managed Redis+BullMQ | managed Redis+BullMQ |
| Object storage | local S3-compatible emulator | shared dev bucket | managed bucket | managed bucket |
| Secrets | local `.env`, never committed | dev secret store | staging secret manager | production secret manager (stricter access) |
| Observability | console logs only | basic metrics | full metrics/logs/traces | full + alerting |

Cloud provider for Staging/Production is **NOT YET SPECIFIED** (§8, §32) — this blocks only the Staging/Production rows above, not Local/Dev.

---

## 24. Local Development Strategy

Docker Compose for local dev: Postgres, Redis, backend, workers (`FINAL_AI_CODING_HANDOFF.md` §38). The coding agent authors the `Dockerfile`/compose files (application-side, §12's responsibility split) but does not provision or reconfigure any registry/runtime beyond the local machine. Local migrations may be run directly by the agent (§12/§20b); Staging/Production migrations never are.

---

## 25. Testing Strategy

Unit (domain logic), integration (API/database boundaries), and E2E (critical journeys) tests are required for every domain (`TESTING.md`, `FINAL_AI_CODING_HANDOFF.md` §36). Minimum critical E2E flows: Login; Create Task; Assign Task; Complete Task; Notification delivery; Calendar Event create; Checklist item complete; Shopping-list item complete; AI suggestion → confirmation → mutation; Family invitation; Family role authorization; Admin RBAC; Audit logging. A feature is not complete without its tests plus passing typecheck/lint (`TESTING.md`). Each new domain gets DB/Redis/queue-level tests as it is implemented, plus responsive and accessibility passes per screen (§17).

---

## 26. Observability

Metrics: API (RPS, P50/P95/P99, 4xx/5xx), PostgreSQL (CPU, memory, connections, slow queries, locks, storage), Redis (memory, hit ratio, evictions, latency, connections, queue depth), Workers (success/failure/retry counts, duration, backlog). Logs and traces correlated via `request_id`, which also appears on `audit_logs` rows for cross-referencing (`FINAL_AI_CODING_HANDOFF.md` §33). Infrastructure provisions the monitoring platform; application code owns the metrics/logging/tracing integration (§12-style split).

---

## 27. CI/CD

`checkout → install → lint → typecheck → unit test → security scan → build → integration test → container build → push → staging deploy → migration → smoke test → production approval (human gate) → production deploy → production smoke test.` Migrations run only inside this pipeline, never by hand against staging/production (§37).

---

## 28. Security

TLS everywhere; secrets in a secret manager, never in source; least-privilege service accounts; private DB/Redis (no public ingress); input validation at the API boundary; rate limiting; RBAC per §15; audit logging per §12/§20; dependency + container scanning in CI. **Never log** passwords, OTPs, access/refresh tokens, API keys, or other secret values — anywhere, including `audit_logs.metadata` (§35 constraint).

---

## 29. Data Migration Strategy

No existing production data exists to migrate (repository and, by extension, any deployed environment, is greenfield per §2). "Data migration" here means schema migration only, per the lifecycle in §12: versioned migration file → LOCAL (agent-run) → CI-applied STAGING → human-gated CI-applied PRODUCTION, with a paired down-migration and a confirmed rollback plan for every up-migration before it reaches staging.

---

## 30. Deployment Strategy

Local dev via Docker Compose. Staging/Production run on managed Postgres/Redis/object-storage plus a container runtime and load balancer, with WAF/CDN where required (`FINAL_AI_CODING_HANDOFF.md` §38). **Cloud provider is unspecified (§8/§23)** — this is the single named blocker for any real Staging/Production deployment; it does not block Local development or Slices 01–08's application-level implementation work.

---

## 31. Risks

1. **External-integration gaps (§22)** could be mistaken for "just missing config" and quietly filled in with an invented provider by a future implementer under time pressure — mitigated by the explicit stub-port boundaries and the "must not decide" list in `FINAL_AI_CODING_HANDOFF.md` Appendix G.
2. **Stale cross-references in `AI_CODING_QUICKSTART.md`** (§7) could mislead a future reader into looking for a "§21 nine-slice table" that doesn't exist in the current handoff — mitigated by flagging it here and by this plan's own §35 being the authoritative slice breakdown going forward.
3. **Two independently-defined RBAC systems (family vs. platform)** are a realistic source of accidental conflation bugs (e.g., checking `OWNER` where `PLATFORM_ADMIN` was intended) — mitigated by keeping the two role enums, guards, and JWT claims structurally separate from Slice 01 onward, never sharing a table or a single "role" column.
4. **C12/B1/B3 remaining open** could be silently "resolved" by an implementer picking a default under deadline pressure — mitigated by making the config-driven/deferred nature of each an explicit, tested requirement (e.g., a test asserting `INVITATION_EXPIRY_SECONDS` is read from config, not hardcoded).
5. **No repository stack decision yet exists** (§4/§10) — Slice 01 cannot literally begin until Node/Flutter/Postgres versions, ORM choice, and monorepo tooling are picked; this is a real, if small, pre-Slice-01 dependency not currently tracked as a numbered issue anywhere in the source docs.

---

## 32. Open Decisions

Restated from `FINAL_AI_CODING_HANDOFF.md` §44, unchanged:

**Configuration-only, non-blocking:**
- C12 — invitation-link expiry duration.

**External integration/data-sourcing gaps, blocking only their specific sub-feature:**
- Shopping/Deal Radar — merchant/price-data ingestion source.
- Deal Radar — Pro subscription payment processor/price/billing cycle.
- Business — CRM/inbox lead-routing destination; solutions-catalog maintenance process.
- AI Memory — retention/deletion semantics; connected-retailer OAuth integration.

**Design/product items still open per `OPEN_ISSUES.md` §D:**
- A1/A2 (elevation/motion tokens) — deferred/non-blocking, use existing proposed `tokens/*.json` values.
- B1 (URGENT color) — see §8.
- B2 (component briefs authored from patterns, not confirmed) — needs product/design review, non-blocking for Slice 01/02 implementation since a working spec already exists.
- B3 (ShoppingItem CANCELLED UI) — see §8.

**Infrastructure:**
- Cloud provider for Staging/Production — not yet specified (§8/§23/§30).

---

## 33. Dependencies

Per `FINAL_AI_CODING_HANDOFF.md` Appendix B, unchanged: `Tokens → Components → DB schema → Auth/RBAC → Backend core → API → (Redis, Queues) → AI Gateway → Frontend (Mobile/Web/Admin) → Integration → Testing → Observability → CI/CD → Deployment.` Shopping/Deal/Business persistence forks off "API" only after its own CRUD/read surface is treated as buildable-behind-a-stub (already true per `CHONAI_API_DB_FINAL_REVIEW.md`) — it does not block the Family-module critical path, and the Family-module critical path does not wait on it.

---

## 34. Definition of Done

Per `FINAL_AI_CODING_HANDOFF.md` §42/Appendix J — MVP is complete only when: Android build passes; iOS build passes; User Web build passes; Admin Web build passes; Backend build passes; DB migrations pass; Redis works; queue workers work; object storage works; authentication works; authorization works; AI works (Family-scoped at minimum); notifications work; Admin RBAC works; audit logging works; CI/CD works; staging works; critical E2E tests (§25) pass; production readiness review passes. A domain is "done" only when it has source-of-truth compliance, an approved API contract, an approved DB schema, passing migrations, unit+integration+E2E tests, RBAC tests, verified Redis/queue behavior where applicable, wired observability, §28-compliant error handling, a security review pass, full frontend state coverage, and validation across all applicable platforms. **A domain marked PARTIALLY READY (Shopping/Deal Radar/Business/AI Memory) cannot be "done" — it stays in stub-adapter form until its named external boundary (§22) is resolved by someone with the authority to source that integration.**

---

## 35. Vertical Slice Plan

**Provenance note:** Slice 01 below is reproduced from `AI_CODING_QUICKSTART.md` §6 essentially verbatim (its scope, order, and constituent screens/endpoints/migrations are canonical text already present in the coding pack). Slices 02–09 are this plan's own dependency-respecting continuation, constructed from the handoff's actual §41 Implementation Order and Appendix I Revised Implementation Order (not from a "9-slice §21 table," which does not exist in the current handoff — see §7). No new product scope is introduced in any slice; each slice only sequences scope that is already READY or PARTIALLY READY per `FINAL_AI_CODING_HANDOFF.md` Appendix H / `CHONAI_API_DB_FINAL_REVIEW.md`. This grouping itself is a planning proposal and should be confirmed at plan-approval time, not treated as independently pre-approved the way the underlying domain contracts are.

Foundational work (repository scaffold, environment config, `packages/design-tokens` generation, the 35-component library port) is **not** its own slice — per `FINAL_AI_CODING_HANDOFF.md` §41 items 1–4 and Appendix I Phase 1–2, it is a prerequisite completed at the start of Slice 01, since no vertical slice can produce a testable deliverable without it.

---

### Slice 01 — Foundation, Auth, Family Core, Tasks, Notifications, Admin read-only core
*(canonical scope, per `AI_CODING_QUICKSTART.md` §6)*

- **Objective:** Stand up the repository and deliver the first end-to-end vertical increment: OTP auth, Family CRUD/invite/role matrix, Task CRUD + lifecycle, Notifications, plus Admin's read-only Dashboard/Users/Families.
- **Domains:** Auth, Family (core + members + invitations), Tasks, Notifications, Admin (Dashboard, Users, UserDetail, Families, FamilyDetail — read-only).
- **Frontend:** Mobile + User Web — Login, OTP, Home, Tasks, Create Task, Task Detail, Family, Invite Member, Family Settings, Notifications. Admin Web — Login, Dashboard, Users, UserDetail, Families, FamilyDetail.
- **Backend:** NestJS modules for `auth, users, families, tasks, notifications`, plus the Admin `/api/v1/admin/*` read namespace (C15) for the screens above.
- **API:** Approved endpoints per §16 for auth/family/tasks/notifications/profile, plus `GET /admin/dashboard/summary`, `GET /admin/users(/:id)`, `GET /admin/families(/:id)`.
- **Database:** Migrations for `users, families, family_members, family_invitations` (expiry duration as config, not a column default — C12), `tasks, notifications, audit_logs`. Seed data per §39-equivalent guidance (a multi-member family with mixed roles, one task per lifecycle state, one admin user per platform role).
- **Redis:** Session/OTP ephemeral state; baseline rate limiting on `auth/*`.
- **Queue/Workers:** `notifications` queue (producer on task/family events, worker delivers in-app + push/email per §14 rules) — first real use of BullMQ.
- **Auth/RBAC:** OTP auth end-to-end; Family OWNER/ADMIN/MEMBER matrix (C7/C13/C14) enforced server-side; Admin `PLATFORM_VIEWER` minimum on all Admin routes (C15); C16 read-only enforced (no mutation endpoints built for Users/Families in Admin).
- **Tests:** Critical E2E flows from §25 that apply here — Login, Create Task, Assign Task, Complete Task, Notification delivery, Family invitation, Family role authorization, Admin RBAC, Audit logging (baseline `*_VIEW` entries from Admin reads).
- **Dependencies:** Repository scaffold, config, design tokens package, component library port (prerequisite, not a separate slice — see above).
- **Blockers:** None — this is the fully READY critical path (`FINAL_AI_CODING_HANDOFF.md` Appendix H).
- **Deliverables:** Working Android/iOS/Web/Admin builds covering the screens above; passing migrations; passing listed E2E tests; `INVITATION_EXPIRY_SECONDS` present as config with a placeholder value, never hardcoded in logic or copy.

---

### Slice 02 — Calendar, Checklists, Family Shopping List

- **Objective:** Complete the remaining approved Family sub-domains left out of Slice 01.
- **Domains:** Calendar, Checklists, Shopping List (Family module).
- **Frontend:** Mobile + Web — Calendar, Create Event, Checklists, Create Checklist, Checklist Detail, Shopping, Add Shopping Item. Admin Web — Calendar, EventDetail, Checklists, ChecklistDetail, Shopping, ShoppingDetail (all read-only).
- **Backend:** NestJS modules for `calendar, checklists, shopping`.
- **API:** `GET/POST /calendar/events`, `GET/PATCH/DELETE /calendar/events/:id`; `GET/POST /checklists`, `GET/PATCH/DELETE /checklists/:id`, `POST /checklists/:id/items`, `PATCH/DELETE /checklists/:id/items/:itemId`, `POST .../complete`; `GET/POST /shopping/lists`, `GET /shopping/lists/:id`, `POST /shopping/lists/:id/items`, `PATCH/DELETE /shopping/items/:itemId`, `POST /shopping/items/:itemId/complete`; plus `GET /admin/calendar/events(/:id)`, `GET /admin/checklists(/:id)`, `GET /admin/shopping(/:id)`.
- **Database:** Migrations for `calendar_events, event_members, checklists, checklist_items, shopping_lists, shopping_items` — includes the full 4-value `Shopping` enum (`NEEDED, IN_CART, PURCHASED, CANCELLED` — B3, §8) at the data layer, without inventing UI treatment for `CANCELLED`.
- **Redis:** Read caches for list views (calendar range, checklist detail, shopping list) per §13's TTL rule.
- **Queue/Workers:** Calendar event reminder jobs on the existing `reminders` queue.
- **Auth/RBAC:** Same Family role matrix as Slice 01, applied to the new endpoints; no new roles introduced.
- **Tests:** Calendar Event create, Checklist item complete, Shopping-list item complete (§25); RBAC re-verified on new endpoints.
- **Dependencies:** Slice 01 (auth, family membership, base backend module structure).
- **Blockers:** None.
- **Deliverables:** Full Family module (Tasks + Calendar + Checklists + Shopping List) working end-to-end across all 3 platforms.

---

### Slice 03 — Audit Logging Hardening + Redis/Queue Platform Hardening

- **Objective:** Bring Redis/queue usage from "baseline" (Slice 01) to the full contract in §13/§14, and complete Admin Audit Logs.
- **Domains:** Audit Logs (C17), cross-cutting Redis/Queue infrastructure.
- **Frontend:** Admin Web — AuditLogs, AuditLogDetail.
- **Backend:** Audit-log write path wired to every mutating endpoint built in Slices 01–02 (not just Admin reads); consistent cache-key-naming and invalidation policy applied retroactively across `families/tasks/calendar/checklists/shopping` read endpoints.
- **API:** `GET /admin/audit-logs`, `GET /admin/audit-logs/:id`.
- **Database:** No new tables — `audit_logs` (Slice 01) now receives rows from all Slice 01/02 mutations, not just Admin `*_VIEW` entries.
- **Redis:** Finalize the `domain:entity:id` key convention and the write-through/invalidate-on-mutation policy (§13) as a documented, enforced pattern; add rate-limiting on mutating endpoints.
- **Queue/Workers:** Formalize dead-letter handling and idempotency (natural-key upserts) across `notifications`/`reminders` workers; add monitoring counters (§26 feed).
- **Auth/RBAC:** No changes — audit write path uses existing authenticated context.
- **Tests:** Audit logging assertions for every mutating endpoint from Slices 01–02; idempotency tests for queue workers (duplicate delivery safety).
- **Dependencies:** Slices 01–02 (needs the mutating endpoints to attach audit writes to).
- **Blockers:** None.
- **Deliverables:** Every Slice 01/02 mutation produces a correct, non-secret-leaking `audit_logs` row; Admin Audit Logs screens functional; documented Redis key/TTL/invalidation convention.

---

### Slice 04 — AI Gateway + Family-Scoped AI

- **Objective:** Deliver the AI Core loop (§21) for the Family-scoped domain only, per the approved contract.
- **Domains:** AI (Family-scoped suggestion/confirm/mutate).
- **Frontend:** Mobile + Web — `ai` screen (AIMessage/AISuggestion/AIActionCard). Admin Web — `ai`, `aiActionDetail` (read-only, no raw conversation/model-provider exposure per C15 scope).
- **Backend:** AI Gateway service (backend-mediated, holds LLM provider credentials); `ai` NestJS module wired to the same authorized service layer as Tasks/Calendar/Checklists/Shopping (no bypass).
- **API:** `POST /ai/conversations`, `GET /ai/conversations(/:id)`, `POST /ai/conversations/:id/messages`, `GET /ai/actions/:id`, `POST /ai/actions/:id/confirm|cancel`, `GET /ai/suggestions`; `GET /admin/ai/actions(/:id)`.
- **Database:** Migrations for `ai_conversations, ai_messages, ai_actions, ai_tool_calls` (approved, `DATABASE.md`).
- **Redis:** Conversation-context short-TTL cache if needed by the Gateway implementation (documented per §13, not a new approved use beyond "cache").
- **Queue/Workers:** `ai` queue for asynchronous tool execution/long-running actions, following the same retry/idempotency rules as §14.
- **Auth/RBAC:** AI mutations re-check Family role authorization at the backend service layer exactly as a human-initiated request would — no AI-specific bypass.
- **Tests:** AI suggestion → confirmation → mutation (§25); authorization-bypass negative tests (AI Gateway must fail the same way a direct unauthorized API call would).
- **Dependencies:** Slices 01–03 (needs Tasks/Calendar/Checklists/Shopping/Family services to mutate through).
- **Blockers:** None for Family-scoped AI. Cross-pillar AI tools (Shopping/Deal/Business) are explicitly deferred to Slices 06–08 and remain read/propose-only against those domains' stub-backed surfaces even once built.
- **Deliverables:** Working Family-scoped AI conversation + confirm/cancel flow across Mobile/Web, Admin read-only view of AI actions.

---

### Slice 05 — Cross-Pillar Shell Screens (approved-data only)

- **Objective:** Build the navigation shell and Home/Profile hub screens that reference cross-pillar content, using only already-approved data — no PARTIALLY READY domain gets real persistence in this slice.
- **Domains:** None new — this is a UI-shell slice consuming Slices 01–04's approved APIs plus explicit "not yet available" placeholders for Shopping/Deal/Business/AI Memory content blocks.
- **Frontend:** Mobile — `trangChu` (Home), `toi` (Profile hub), `settings`, `profile`. User Web — `home` (cross-pillar teasers), `settings`, `profile`. Admin — `settings`.
- **Backend:** No new modules; existing `GET /ai/suggestions` + Slice 01–04 reads only.
- **API:** No new endpoints. PARTIALLY READY sections of `trangChu`/`home` render a clearly-marked "coming soon"/stub state, not fabricated data.
- **Database:** No changes.
- **Redis/Queue:** No changes.
- **Auth/RBAC:** No changes.
- **Tests:** Navigation/shell smoke tests across Mobile/Web; visual regression against `Mobile.dc.html`/`User Web.dc.html` for the shell screens.
- **Dependencies:** Slices 01–04.
- **Blockers:** None — explicitly scoped to avoid touching any PARTIALLY READY domain's persistence.
- **Deliverables:** Fully navigable 5-tab Mobile shell and User Web sidebar IA, with Deal/Business/Shopping/AI-Memory sections visibly present but honestly marked not-yet-implemented until Slices 06–08 land.

---

### Slice 06 — Shopping + Deal Radar (behind `PriceIngestionPort`)

- **Objective:** Build Shopping's and Deal Radar's approved CRUD/read surface, fully functional against seed/mock data, with real ingestion explicitly stubbed.
- **Domains:** Shopping, Deal Radar.
- **Frontend:** Mobile — `productList`, `productDetail`, `priceAlert`, `productCompare`, `dealRadar`. User Web — `dealRadar` (Shopping remains deferred on Web per §19).
- **Backend:** `shopping`, `deal-radar` NestJS modules; `PriceIngestionPort` interface + stub implementation (returns seeded/mock data, clearly marked non-production).
- **API:** Per §16's PROPOSED list for Shopping and Deal Radar, excluding `POST /deal-radar/subscription/upgrade` (stays a stub/unimplemented action).
- **Database:** Migrations for `products, merchants, product_merchant_prices, price_history_points, deal_watchlist_items, price_alerts, user_subscriptions` (PROPOSED shapes per §12, built as designed — table existence is not blocked, only real ingestion is).
- **Redis:** Search-result and merchant-price short-TTL caches (§13).
- **Queue/Workers:** `price-check` job (evaluates watchlist/alerts against whatever is in `price_history_points`, including seed data) — implemented. `price-ingest` job — **not implemented**, `PriceIngestionPort` stub only.
- **Auth/RBAC:** Owner-only access on watchlist/alerts/subscription endpoints, standard authenticated access on browse/search/compare.
- **Tests:** CRUD/read-surface tests against seed data for products/merchants/prices/watchlist/alerts; explicit test asserting `subscription/upgrade` is unimplemented/stubbed, not silently functional.
- **Dependencies:** Slices 01 (auth), 04 (AI tool wiring point, if `POST /ai/shopping/assess` is exercised).
- **Blockers:** Real price/product data (merchant ingestion source unnamed, §8/§22/§32) — does not block this slice's schema+API+UI deliverable, only its production data quality.
- **Deliverables:** Shopping browse/detail/compare and Deal Radar watchlist/alerts fully working against seeded data; `PriceIngestionPort` stub swappable later without redesign.

---

### Slice 07 — Business (behind `LeadRoutingPort`)

- **Objective:** Build Business's approved lead-capture and solutions-catalog read surface.
- **Domains:** Business.
- **Frontend:** Mobile — `business`, `businessLead`. User Web — `business`, `businessLead`.
- **Backend:** `business` NestJS module; `LeadRoutingPort` interface + stub implementation (logs/stores the lead, does not route to any real CRM/inbox).
- **API:** `POST /business/leads`, `GET /business/leads/me`, `GET /business/solutions(/:id)`, `POST /business/solutions/compare`, `POST /ai/business/advisor`.
- **Database:** Migrations for `business_leads` (7-field LeadForm set is APPROVED DECISION; table shape otherwise PROPOSED per §12) and `business_solutions` (seeded catalog data, clearly marked non-authoritative/demo).
- **Redis:** Solutions-list longer-TTL cache (catalog changes rarely, §13).
- **Queue/Workers:** On lead creation, enqueue to the existing internal notification mechanism via the `LeadRoutingPort` stub (no real CRM/inbox destination) — per §22, this remains explicitly blocked as a real integration.
- **Auth/RBAC:** Any authenticated user may submit a lead; `GET /business/leads/me` is owner-only.
- **Tests:** Lead-capture validation tests (7 required/optional fields per the approved field set, consent-checkbox requirement); solutions catalog read/compare tests against seed data.
- **Dependencies:** Slice 01 (auth).
- **Blockers:** Sales-routing destination and catalog-maintenance process (§8/§22/§32) — does not block this slice's schema+API+UI deliverable.
- **Deliverables:** Business Advisor chat UI, lead-capture form (7 fields), solutions catalog browse/compare, all functional against seed data; `LeadRoutingPort` stub swappable later.

---

### Slice 08 — AI Memory (preferences + memory, connected accounts explicitly excluded)

- **Objective:** Build AI Memory's approved preferences and memory-entry CRUD, without touching the blocked connected-retailer-account sub-feature.
- **Domains:** AI Memory / Preferences.
- **Frontend:** Mobile — `aiMemory`, `preferences`. User Web — `aiMemory`, `preferences`.
- **Backend:** `ai-memory` NestJS module.
- **API:** `GET /ai-memory`, `DELETE /ai-memory/:id`, `DELETE /ai-memory`, `GET /ai-memory/export`, `GET/PATCH /ai-memory/preferences`. **`GET/POST/DELETE /ai-memory/connected-accounts` is not built** — the entire connected-retailer-account sub-feature stays out of scope until its OAuth spec exists (§22).
- **Database:** Migrations for `user_preferences, ai_memory_entries` only. `connected_retailer_accounts` table is **not created** in this slice — creating it without a resolved OAuth mechanism would be building ahead of an unresolved external dependency, which §8/Appendix G forbids.
- **Redis:** Preferences short-TTL read cache.
- **Queue/Workers:** None new — memory entries are written synchronously by the AI Gateway (Slice 04) after a conversation turn, per the PROPOSED (not confirmed) mechanism noted in `CHONAI_API_DB_CONTRACT.md` §4.
- **Auth/RBAC:** Owner-only (self-data) on all AI Memory endpoints.
- **Tests:** Memory list/delete/export tests; explicit test asserting delete-all is either hard- or soft-delete **as documented in code at implementation time** (the choice itself is undocumented upstream — implementer picks one, documents it, and this is logged as a new open item per §36 below, not silently decided).
- **Dependencies:** Slice 04 (AI Gateway must exist to write memory entries).
- **Blockers:** Retention/deletion semantics and connected-retailer OAuth (§8/§22/§32) — the former requires an implementation-time documented choice (not a silent guess merged into product behavior — flag as new open item per quickstart §7's reporting rule), the latter fully excludes the connected-accounts sub-feature from this slice.
- **Deliverables:** AI Memory view/edit/delete/export and Preferences screens fully functional; connected-retailer-account UI, if shown at all, is a visibly disabled/"coming soon" affordance, not a non-functional live control.

---

### Slice 09 — Integration, Full Test Suite, Observability, CI/CD, Staging/Production Readiness

- **Objective:** Cross-cutting hardening across everything built in Slices 01–08; no new product domains.
- **Domains:** None new — integration and platform hardening only.
- **Frontend:** Full regression pass across all 77 screens (31 Mobile + 25 User Web + 21 Admin) against `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §16's design-fidelity rules.
- **Backend:** No new modules; hardening, performance, and error-handling passes across all modules built in Slices 01–08.
- **API:** No new endpoints; contract regression tests confirming no PARTIALLY READY endpoint silently became "real" without its blocker being resolved.
- **Database:** No new tables; migration rollback drills (paired down-migrations tested in staging, §29).
- **Redis:** Load/latency validation of the key/TTL conventions finalized in Slice 03.
- **Queue/Workers:** Backlog/retry/dead-letter monitoring validated under load; idempotency re-verified.
- **Auth/RBAC:** Full RBAC regression matrix — Family roles × Admin platform roles, confirmed still structurally separate (§28 risk #3).
- **Tests:** Full §25 critical E2E suite executed together (not per-slice in isolation); accessibility and responsive passes per §17/§12(design-package); security review pass (§28).
- **Dependencies:** Slices 01–08.
- **Blockers:** Cloud provider unspecified (§8/§23/§30) blocks the Staging/Production deployment steps specifically, not the CI pipeline definition, observability wiring, or the test suite itself, all of which can be validated against Local/Dev.
- **Deliverables:** Green CI/CD pipeline (§27) through the staging gate; full observability dashboards (§26); documented, executed production-readiness review; explicit go/no-go note on Staging/Production deployment pending the cloud-provider decision.

---

## FINAL STATUS

**A. Repository readiness:** Empty/minimal — only documentation exists (§2–§3). No scaffolding created by this task. Ready to begin Slice 01 immediately upon plan approval; the only pre-Slice-01 action needed is fixing exact tool/version choices left open in §4/§10 (explicitly delegated to the implementer per Appendix F, not a blocker requiring product sign-off).

**B. Coding readiness:** READY for Slices 01–05 (Auth/RBAC, Family module, Notifications, Admin read-only core, Family-scoped AI, cross-pillar shell) — no contract gaps. PARTIALLY READY for Slices 06–08 (Shopping, Deal Radar, Business, AI Memory) — CRUD/read surface codeable now, named external boundary stubbed per §22. Slice 09 is cross-cutting hardening, readiness inherited from what precedes it.

**C. Database readiness:** APPROVED schema exists for the entire Family module + `audit_logs` (§12). PROPOSED (buildable) schema exists for Shopping/Deal Radar/Business/AI Memory, minus `connected_retailer_accounts` which is explicitly not built (Slice 08). No migration has been written or run — this task wrote no code.

**D. Infrastructure readiness:** Local/Dev shape is fully specified (Docker Compose, §24). Staging/Production shape is specified structurally (§23/§30) but **blocked on an unspecified cloud provider** — the single named infrastructure blocker in this entire plan.

**E. Design readiness:** READY — 77/77 screens, 35/35 components, and all 5 token families are complete and canonical (§17–20). Elevation/Motion tokens remain deferred/non-blocking proposals, not finalized systems, but do not block any slice.

**F. API readiness:** APPROVED for Auth, Family (all sub-domains), Notifications, Admin (read-only + Audit Logs), Family-scoped AI. PROPOSED (buildable behind stubs) for Shopping, Deal Radar, Business, AI Memory, with named endpoint-level exceptions permanently unbuilt until their blocker resolves (`subscription/upgrade`, `connected-accounts`).

**G. External integration readiness:** Not ready for any of the four named boundaries in §22 (price-data ingestion, Deal Radar Pro billing, Business lead routing, AI Memory OAuth) — all four are genuine external dependencies requiring someone to source a provider/processor/CRM/OAuth registration, not a design or coding decision. This plan builds every one of them behind a swappable stub so the rest of each domain is not blocked by this gap.

**H. Current blockers:**
1. Cloud provider for Staging/Production infrastructure — unspecified (blocks §30 only).
2. Merchant/price-data ingestion source — unspecified (blocks real Shopping/Deal Radar data only, not the Slice 06 build itself).
3. Deal Radar Pro payment processor/price/billing cycle — unspecified (blocks `subscription/upgrade` only).
4. Business CRM/inbox lead-routing destination — unspecified (blocks real lead routing only, not Slice 07's build).
5. Business solutions-catalog maintenance process — unspecified (blocks live catalog currency only, not Slice 07's seeded-catalog build).
6. AI Memory connected-retailer OAuth integration — unspecified (blocks the entire connected-accounts sub-feature; excluded from Slice 08 entirely).
7. AI Memory retention/deletion semantics (hard vs. soft delete) — unspecified (requires a documented implementation-time choice in Slice 08, flagged as a new open item when made, not silently decided).
8. Exact repository tooling/version choices (Node/Flutter/Postgres versions, ORM, monorepo tool) — not yet fixed anywhere (delegated to the implementer per Appendix F; blocks literal Slice 01 kickoff only until chosen and documented).

**I. Non-blocking open decisions:**
- C12 — invitation-link expiry duration (config-driven placeholder ships in Slice 01; final value pending).
- B1 — PriorityPicker URGENT color (deferred, no invented value).
- B2 — component briefs authored from pattern-matching, pending design confirmation.
- B3 — ShoppingItem `CANCELLED` visual/filter treatment (enum value stored in Slice 02; no UI behavior invented).
- A1/A2 — elevation/motion tokens (deferred/non-blocking, existing proposed values used as-is).

**J. Exact prerequisites before Slice 01:**
1. This `IMPLEMENTATION_PLAN.md` must be explicitly approved (per the task's stop condition).
2. Repository tooling/version choices (§4/§10, Blocker H8) fixed and documented in-repo at kickoff.
3. `.env`/config strategy for `INVITATION_EXPIRY_SECONDS` and other per-environment secrets (§6/quickstart §3) established before the first migration/endpoint is written — not before the plan is approved, but before code lands.
4. FCM/APNs credentials and LLM provider credentials obtained from the user/product owner before Slice 01's notification and Slice 04's AI work respectively reach the point of needing them — not required to start Slice 01's migrations/CRUD work.
5. No destructive, infrastructure-provisioning, dependency-installation, or scaffolding action has been taken by this task — Slice 01 is the first point at which any of that is authorized, and only after this plan is approved.

---

## SLICE 01 STATUS — APPROVED (2026-08-16)

Slice 01 (§35, above) is **implemented and approved**, including the post-acceptance security hardening pass. This section records that status; it does not alter §35's original scope text, which remains the historical plan as approved before implementation.

**Evidence:**
- Functional acceptance: read-only audit against live evidence (build/lint/typecheck/unit/E2E results, live Postgres+Redis queries, live curl-driven business-flow verification) — verdict **ACCEPTABLE FOR SLICE 01 APPROVAL**.
- Security hardening: see `SLICE_01_SECURITY_HARDENING_REPORT.md` — OTP raw-value logging removed, OTP request/verify rate limiting implemented on Redis (fulfilling the "baseline rate limiting on `auth/*`" line already present in §35's original Slice 01 Redis scope above), Helmet + local-dev CORS added.
- Tests, all executed live against the local Postgres+Redis stack (not mocked): **34/34 unit tests passing**, **5/5 E2E tests passing**, lint clean, typecheck clean.
- Mobile: 10 Flutter screens implemented; `flutter analyze` clean, `flutter test` passing, `flutter build web` succeeding. Native Android/iOS builds were **not attempted** (Android SDK deliberately not installed on the dev machine to avoid a disk-space regression) — this remains an open verification gap, not silently claimed as done.

**Explicitly reaffirmed, not superseded by any of the above:**
- The OTP rate-limit values (3 requests/60s, 5 verify-attempts/300s) are **implementation/technical defaults only** — never a product or business requirement. They are configurable via env vars and must not be treated as immutable without an actual product decision.
- **C12** (invitation-link expiry duration) **remains configuration-driven and unresolved** — `INVITATION_EXPIRY_SECONDS` ships as a placeholder-valued config, per §8/§9, unchanged by Slice 01 or the security hardening pass.
- `docs/CHONAI_CODING_PACK/` was **not modified** at any point across Slice 01 or the hardening pass.

**§H Blocker 8 (repository tooling/version choices):** resolved — see `docs/DECISIONS.md` D1–D3. All other §H blockers (cloud provider, external-integration gaps for Shopping/Deal Radar/Business/AI Memory) are unchanged and remain open, as none of them are in Slice 01's scope.

**§J prerequisites 1–3:** satisfied (plan approved; tooling documented in `docs/DECISIONS.md`; `.env`/config strategy in place, `INVITATION_EXPIRY_SECONDS` present as config per C12).

**Next:** Slice 02 (§35) has **not** been started. Awaiting explicit authorization before beginning it.

---

**IMPLEMENTATION_PLAN.md completed. Slice 01 approved 2026-08-16. Waiting for explicit authorization before Slice 02.**

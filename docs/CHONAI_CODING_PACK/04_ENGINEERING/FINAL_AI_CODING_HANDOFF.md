# CHỌNAI — Final AI Coding Handoff

**Status: implementation contract. Not a request to code, migrate, or deploy.** This document assembles the approved design/spec package into one contract. It does not duplicate every line of every source — it references them and resolves how they compose.

## Source-of-truth precedence
1. Approved CHỌNAI product architecture (PRODUCT_ARCHITECTURE_RECONCILIATION_V3.md + CHONAI_SOURCE_PACK)
2. Approved product/design decisions (OPEN_ISSUES.md — C1–C18)
3. CHONAI_FINAL_DESIGN_REVIEW.md
4. CHONAI_DESIGN_REWORK_REVIEW.md / CHONAI_WEB_DESIGN_REWORK_REVIEW.md
5. CHONAI_DESIGN_TOKEN_FINAL_REVIEW.md
6. CHONAI_DESIGN_TOKEN_DECISIONS.md
7. Component Library.dc.html
8. Mobile.dc.html
9. User Web.dc.html
10. Admin Web.dc.html
11. uploads/family-os-mvp-spec/docs/API.md (Family-module API — approved, narrower than CHỌNAI)
12. uploads/family-os-mvp-spec/docs/DATABASE.md (Family-module DB — approved, narrower than CHỌNAI)
13. uploads/family-os-frontend-implementation/ (backend/infra architecture context — not to be altered)
14. Infrastructure notes in this document (§17), which restate rather than override #13

**Known conflict, flagged not resolved:** items 11–12 model only the Family module (Task/Calendar/Checklist/Shopping-list/Notification/Family). Shopping (product/deal), Deal Radar, Business, and AI Memory have no approved API/DB spec — only design-level intent. Where this document names endpoints/tables for those pillars, they are marked **PROPOSED**, not **APPROVED**. The coding agent must not treat a PROPOSED contract as approved; see §15 and §26.

---

## 1. Executive Summary
CHỌNAI is a Vietnamese consumer app organized around five pillars — **Trang chủ/Home, AI, Deal (Deal Radar), Gia đình (Family), Tôi (Profile)** — with AI as the cross-domain agent layer, Shopping and Business as pillar capabilities reachable from Home/AI/Profile, and Family as one module (optional, not mandatory for every user). It ships as Flutter Mobile (Android+iOS), a Next.js/React User Web, and a Next.js/React Admin Web, on a NestJS/PostgreSQL/Redis/BullMQ backend. The Family module (Task/Calendar/Checklist/Shopping-list/Notification/Members) is fully specified end-to-end (API, DB, UI, states). Shopping/Deal Radar/Business/AI Memory are fully specified at the UI/design level (77-screen registry) but **not yet specified at API/DB level** — that is the single largest gap between "ready to design-review" and "ready to build everything," and it is called out explicitly rather than papered over.

## 2. Product Architecture
```
CHỌNAI
├── AI CORE / AI AGENT        (cross-domain: intent → memory → reasoning → tool → confirm → mutate)
├── SHOPPING                  (product search/compare/AI shopping — pillar capability)
├── DEAL RADAR                (watchlist, price tracking, deal score, alerts)
├── GIA ĐÌNH / FAMILY         (optional module: calendar, tasks, checklists, shopping list, members)
├── BUSINESS                  (business advisor, solution recommendation, lead capture)
└── TÔI / PROFILE             (profile, AI memory, preferences, settings, notifications)
```
Family is reached via the Gia đình tab/section; it is never the app's root identity. A user is not required to belong to a Family. This is C18 (RESOLVED BY EXISTING SOURCE — not reopened).

## 3. Repository / Project Structure (proposed — no repo connected to this project)
```
/apps
  /mobile        Flutter (Android + iOS)
  /web           Next.js — User Web
  /admin         Next.js — Admin Web
  /api           NestJS backend
/packages
  /design-tokens generated from tokens/*.json (this project)
  /shared-types  DTOs shared between /api and /web,/admin
/infra           IaC, Docker Compose (dev), migration configs
/docs            this handoff + all CHONAI_*.md review docs
```
This is a proposed layout, not an existing repository — no code-source was connected to this project. The coding agent must inspect whatever real repository it is pointed at and adapt, not assume this layout exists.

## 4. Technology Stack
- **Mobile:** Flutter → Android + iOS from one codebase.
- **User Web / Admin Web:** Next.js, React, TypeScript.
- **Backend:** NestJS, TypeScript, REST. Layering: Controller → Application/Service → Repository → Infrastructure.
- **Database:** PostgreSQL (source of truth).
- **Cache/ephemeral:** Redis.
- **Queues:** BullMQ on Redis.
- **Object storage:** S3-compatible.
- **AI:** Backend-mediated AI Gateway → LLM provider (frontend never holds provider secrets).

## 5. Environments
Development, Staging, Production. Each has its own database, Redis, object storage, credentials, and configuration. Never share production secrets with development. Cloud provider is **not specified** by any source in this project — mark as environment configuration to be supplied before production deployment; do not assume AWS/GCP/Azure.

Per-environment resource matrix (values not approved — this states *what exists*, not *where*):

| | LOCAL | DEV | STAGING | PRODUCTION |
|---|---|---|---|---|
| Database | Docker Postgres | Docker or shared dev instance | managed Postgres | managed Postgres |
| Redis | Docker Redis | Docker or shared dev instance | managed Redis | managed Redis |
| Queue | in-process/Docker Redis+BullMQ | same | managed Redis+BullMQ | managed Redis+BullMQ |
| Object storage | local S3-compatible emulator | shared dev bucket | managed bucket | managed bucket |
| Secrets | local `.env`, never committed | dev secret store | staging secret manager | production secret manager (stricter access) |
| API | local NestJS process | deployed dev instance | deployed staging instance | deployed production instance |
| Frontend | local dev server | deployed dev build | deployed staging build | deployed production build |
| Observability | console logs only | basic metrics | full metrics/logs/traces | full metrics/logs/traces + alerting |

Cloud/provider for Staging and Production = **NOT YET SPECIFIED**. Do not invent AWS/GCP/Azure/Viettel Cloud/etc.

## 6. Configuration / Secrets
Standard `.env`-per-environment pattern (values not specified here — none were provided). Secrets never committed to source, never logged (see §35). Provider/API keys for the LLM live only in the backend AI Gateway's runtime config, never shipped to Mobile/Web/Admin bundles.

## 6a. Infrastructure Provisioning vs Application Implementation
Who writes what:

| Resource | AI Coding Agent writes | DevOps/Infrastructure provisions |
|---|---|---|
| PostgreSQL | schema, migrations, seed, DB access code | DB instance, network, backup, HA, credentials/secrets |
| Redis | client code, key design, TTL, cache logic | Redis instance/cluster, network, persistence/HA |
| Queue | producer, consumer, worker, retry/backoff/DLQ logic | queue/broker infrastructure |
| Object Storage | StorageService, upload/download/presigned-URL logic | bucket, IAM, lifecycle, network |
| Docker | Dockerfile, compose/dev environment | registry/runtime |
| Kubernetes | manifests/Helm/config (if the target platform uses k8s — not confirmed for this project) | cluster/platform |
| Terraform/IaC | code where required | reviewed/apply process |
| Monitoring | application metrics/logging/tracing integration | monitoring platform |
| Secrets | environment-variable references only | secret manager/provisioning |

The AI Coding Agent **may write** infrastructure-as-code (Dockerfiles, IaC, manifests). It must **never silently apply** destructive or production infrastructure changes — provisioning and applying against staging/production is a DevOps-gated action, not something the coding agent runs unattended.

## 7. Design System
Canonical tokens (CHONAI_DESIGN_TOKEN_FINAL_REVIEW.md, D1–D8):
- `color.action.primary` = **#6C5CE7** (also used for Business and Shopping accents — no separate pillar colors, per D4)
- `color.status.success` = **#26CC71**
- `color.status.warning` = **#F1C40F**
- `color.accent.deal` = **#FF6B68** — MUST NOT equal Error (D3)
- `color.status.error` = **#DC2626**
- `color.text.primary` = **#171717**
- `color.background.primary` = #FFFFFF, `color.background.secondary` = #F7F7F5, `color.surface` = #FFFFFF (D2)
- Spacing: 4pt scale — 4/8/12/16/20/24/32/40/48 (D5, unchanged)
- Radius: sm4/md8/lg12/xl16/xxl24 + `radius.pill` = 9999px, new in D6, for chips/badges/pill filters only
- Elevation (D7) and Motion (D8): **DEFERRED / NON-BLOCKING** — use the existing proposed values in tokens/*.json; do not invent a CHỌNAI-specific system.
Full values live in `tokens/*.json` in this project — read those files directly rather than re-deriving values.

## 8. Component Library
30 pre-existing components (Button, Input, SearchInput, IconButton, Checkbox, Radio, Switch, Avatar, AvatarGroup, Card, TaskRow, EventRow, ChecklistItem, ShoppingItem, MemberRow, NotificationRow, BottomSheet, Modal, DatePicker, TimePicker, MemberPicker, PriorityPicker, Toast, Snackbar, EmptyState, ErrorState, Skeleton, AIMessage, AISuggestion, AIActionCard) + 5 CHỌNAI-specific components added this cycle: **Chip/Tag, ProductCard, DealScoreBadge, ComparisonTable, LeadForm**. All 35 are documented in `Component Library.dc.html` with variants/states/props/accessibility/VI-EN, and their names are stable — map them directly to Flutter widgets and React components using the SAME names (e.g. `TaskRow` → `TaskRow` widget → `TaskRow` component). Never rename to `TaskRow2`/`TaskRowFinal` etc.

## 9. Mobile Architecture
Flutter, single codebase for Android + iOS, 390px baseline. Bottom navigation: **Trang chủ · AI · Deal · Gia đình · Tôi** (5 tabs). Platform-appropriate interaction patterns (iOS swipe-back, Android system back, native date/time pickers) layer on top of the shared design system — do not assume Web code ports directly to Mobile UI; Flutter widgets must be built from the design specs, not from React source.

## 10. User Web Architecture
Next.js/React. IA: **Home · AI · Deal · Family · Profile(Hồ sơ)** in the primary sidebar, with Tasks/Calendar/Checklists/Shopping-list/Members collapsed under Family, and Notifications/Settings/AI-Memory/Preferences/Business collapsed under Profile. Responsive: Desktop/Tablet/Mobile-width browser — structural reflow, not a stretched Mobile screen. **User Web Shopping (dedicated product browse/detail) is DEFERRED / NOT MVP** — Web product discovery currently goes through AI + Deal Radar's cards only.

## 11. Admin Web Architecture
Next.js/React. IA unchanged from the pre-CHỌNAI Admin package: Dashboard, Users, Families, Tasks, Calendar, Checklists, Shopping, Notifications, AI, Audit Logs, Settings — 21 screens, all classified KEEP. No CHỌNAI-pillar-specific admin surfaces exist because no source board depicts them; do not invent Deal/Business admin views.

## 12. Screen Registry (authoritative — 77 screens total)
Full per-screen detail (route/purpose/components/states/actions/API intent/authz/VI-EN/responsive/accessibility) lives in the `SCREENS` object inside each `.dc.html` file and in CHONAI_FINAL_DESIGN_REVIEW.md §2–4. Summary:
- **Mobile: 31** — 20 pre-existing Family/auth screens (KEEP), 2 ADAPTed (home retitled, ai broadened), 9 NEW (trangChu, dealRadar, toi, aiMemory, preferences, business, businessLead, productList, productDetail+priceAlert+productCompare).
- **User Web: 25** — 18 KEEP, 2 ADAPT (home reworked cross-pillar, nav resectioned), 5 NEW (dealRadar, business, businessLead, aiMemory, preferences).
- **Admin Web: 21** — all KEEP.
Do not add, remove, or rename screens without amending this registry first.

## 13. Routes
Illustrative only — **not a confirmed backend contract**. See CHONAI_FINAL_DESIGN_REVIEW.md §9 for the full table (e.g. Mobile `/deal`, `/shopping/products/[id]`; Web `/home`, `/profile/preferences`). The backend team/agent must confirm final route naming against actual NestJS controllers; this document does not lock routes.

## 14. State Model
Every screen carries loading/success/empty/error at minimum; offline/permission-denied/disabled/retry where applicable (see individual screen's `states` array in the `SCREENS` object). AIActionCard carries its own state machine: **Proposed → Confirmed → Executing → Completed / Failed / Cancelled**. Task lifecycle: **TODO → IN_PROGRESS → COMPLETED**, and **TODO/IN_PROGRESS → CANCELLED** (with confirmation) — no other transitions exist.

## 15. API Contract
**APPROVED** (Family module — see uploads/family-os-mvp-spec/docs/API.md for full detail; do not deviate): auth, family CRUD + invite/accept, tasks, calendar events, checklists, checklist items, shopping-list items, notifications (list + mark-all-read), AI conversation/action-confirm endpoints for Family-scoped actions.

**PROPOSED, not yet approved** (referenced in screen metadata as "(nguồn: CHONAI_SOURCE_PACK)" or "(proposed)"): Deal Radar (`/deals`, `/deals/:id/watch`, `/deals/:id/price-alert`), Shopping product endpoints (`/products/search`, `/products/:id`, `/products/compare`), Business (`/business/advisor`, `/business/leads`), AI Memory (`/ai-memory/preferences`, `/ai-memory`). **The coding agent must not implement these as if approved** — build against them behind a feature flag/stub, or flag to product for approval before wiring real persistence.

**NOT YET DEFINED:** invitation-link expiry (C12 — see §26), any admin mutation beyond read-only Users/Families (C16).

## 16. Authentication
OTP-based (per Family OS spec: login → OTP → session). Same auth serves Mobile/Web; Admin Web uses a **separate** Admin authentication/authorization model (see §17), not the consumer auth.

## 17. Authorization / RBAC
**Family roles:** OWNER (view/invite/remove-member/change-MEMBER-role/change-ADMIN-role/remove-ADMIN/edit-family/delete-family), ADMIN (view/invite/remove-member/change-MEMBER-role), MEMBER (view only). Backend is authoritative — hiding UI buttons is not authorization (C13/C14, approved).
**Admin platform roles (C15, approved):** PLATFORM_VIEWER (view-only across all admin modules), PLATFORM_SUPPORT (+ support/operational mutations), PLATFORM_ADMIN (+ system/platform administration). Admin API/RBAC is a **dedicated** model, not a reuse of consumer-user permissions.
**C16 (approved):** Users and Families are **read-only** in Admin for MVP — no suspend/disable/delete/lock operations exist or should be built, even if convenient.

## 18. Database Architecture
PostgreSQL is the sole source of truth. Local dev: Docker Postgres. Staging: managed Postgres, CI-driven migrations. Production: managed Postgres, migrations run only through the approved CI/CD pipeline (§37) — **never manual schema edits against any environment, especially production.**

## 19. Database Schema
**Approved (Family module):** see uploads/family-os-mvp-spec/docs/DATABASE.md for the full entity list (users, families, family_members, tasks, calendar_events, checklists, checklist_items, shopping_items, notifications, invitations) — reproduce it there, do not re-derive here.
**Approved (Admin, C17):** `audit_logs` — `id, actor_user_id, actor_type, action, resource_type, resource_id, family_id, request_id, ip_address, user_agent, metadata, created_at`. Append-oriented; never casually editable/deletable via Admin UI. **Never log:** passwords, OTPs, access/refresh tokens, API keys, secret values.
**Not yet modeled (flagged, not invented):** products, deals/price-history, watchlists/price-alerts, business leads, ai_memory. These need their own DB design pass before implementation — do not invent a schema for them here.

## 20. Database Migrations
Versioned migrations only (tool per backend framework convention, e.g. TypeORM/Prisma migrations — pick one, keep consistent). Flow: Dev (Docker Postgres, run locally) → Staging (managed Postgres, CI applies migration) → Production (approved migration → deployment gate). Rollback = a paired down-migration per up-migration, tested in staging before it ever reaches prod.

### 20a. Database instance vs database schema — who owns what
**Infrastructure responsibility:** PostgreSQL instance/service, network, storage volume, backup policy, HA/replication, connection credentials.
**Application responsibility:** tables, columns, indexes, constraints, foreign keys, views, migration files, seed data.
The coding agent owns the application side only; it never provisions or reconfigures the instance itself.

### 20b. Database lifecycle (full sequence, every schema change)
```
Product/data-model approval
        ↓
Database schema (application, agent-authored)
        ↓
Versioned migration file (application, agent-authored)
        ↓
Applied to LOCAL database (agent may run directly)
        ↓
Automated tests pass
        ↓
CI applies migration to STAGING (agent does not run this by hand)
        ↓
Staging validation
        ↓
Approved deployment applies migration to PRODUCTION (gated, human-approved)
        ↓
Backup / rollback plan confirmed before and after
```
The agent writes schema/migrations/seed and may run migrations against local/dev. CI/CD runs approved migrations in staging. Production migrations require the controlled deployment gate in §37. **No direct ad-hoc production CREATE/ALTER/DROP by the AI agent, ever.**

## 21. Redis — Implementation Contract
**Purpose:** cache, rate limiting, distributed locks, BullMQ job storage, ephemeral session/OTP state. **Not the source of truth** — PostgreSQL remains the persistent source of truth unless an approved architecture explicitly says otherwise (none does).
- **Cache namespaces / key naming:** NOT SPECIFIED / PROPOSED — no approved convention exists yet; pick a consistent `domain:entity:id` style and document it in code, don't invent per-feature ad hoc schemes.
- **TTL:** every cache entry requires a TTL — no exceptions, per the original handoff rule.
- **Invalidation:** NOT SPECIFIED / PROPOSED — write-through or explicit invalidation-on-mutation, pick one and apply consistently.
- **Serialization:** NOT SPECIFIED / PROPOSED — JSON is the safe default absent a stated preference.
- **Connection config:** per-environment, from secrets/config (§6), never hard-coded.
- **Failure behavior:** Redis unavailability must degrade gracefully (cache miss → fall through to Postgres) for cache use; for rate-limiting/locks, fail closed on the side of safety per the feature's own risk (not specified generically here — decide per feature, document the choice).
- **Confirmed uses:** cache, rate limiting, distributed locks, BullMQ backing store, ephemeral session/OTP state. No other use is approved.

## 22. Queue / Worker — Implementation Contract
**Queue technology: BullMQ on Redis — this is the approved choice already stated in the design/backend context documents; do not substitute Kafka/RabbitMQ/SQS/etc.** If a future architecture pass changes this, treat it as a new approval, not something the coding agent decides mid-implementation.
Queues: `notifications`, `reminders`, `ai`, `email`, `analytics`, `cleanup`.
- **Producer/consumer/worker:** standard BullMQ pattern — producer enqueues, a dedicated worker process consumes.
- **Retry / backoff:** exponential backoff per queue, tuned per job type (not numerically specified here — implement per BullMQ defaults unless a job's risk profile demands otherwise, and document the choice).
- **Dead-letter handling:** failed jobs after max retries move to a failed-job store for manual/alerted review — do not silently drop them.
- **Idempotency:** every job handler must be safe to run twice (use natural keys / upsert semantics), since retries are expected.
- **Visibility/acknowledgement:** BullMQ's built-in ack-on-completion; monitor queue depth per §33.
- **Monitoring:** success/failure/retry counts, duration, backlog — feeds §33 Observability.

## 23. Object Storage — Implementation Contract
**Provider: S3-compatible — this is the approved shape from the backend context; exact vendor (AWS S3, MinIO, etc.) = NOT YET SPECIFIED.** Do not invent a specific cloud vendor.
- **Purpose:** user-uploaded binary content (avatars, attachments) — metadata only in Postgres, never binary content in the DB.
- **Bucket/container concept:** one logical bucket per environment (dev/staging/prod), object key namespaced by resource type + owner (e.g. `avatars/{userId}/{filename}`) — exact convention NOT YET SPECIFIED, pick one and document it.
- **Upload:** Client → Backend → backend issues a signed URL → client uploads directly to Object Storage.
- **Download:** signed URL issued per-request or short-TTL cached signed URL, per access-control needs of the resource.
- **Access control:** private by default; signed URLs are the access mechanism, not public bucket ACLs.
- **Lifecycle:** NOT SPECIFIED / PROPOSED — no approved retention/lifecycle policy exists yet.

## 24. AI Architecture
```
Client → Backend → AI Gateway → LLM Provider
```
Frontend never contains LLM secrets. Core loop: **Intent → Memory → Reasoning/Planning → Tool selection → (mutation?) Confirmation → Execution → Result.** Read-only suggestions (`GET /ai/suggestions` — Family-scoped version approved; cross-pillar version PROPOSED) never mutate on their own. Any mutating AI action follows: **Suggestion → Review → Confirm (explicit user action) → Backend authorization check → Mutation → Result.** AI must never bypass backend authorization — the AI Gateway calls the same authorized service layer a human-initiated request would, with no special bypass path.

## 25. AI Tools
Domains the agent can invoke tools against: **Search, Shopping, Deal Radar, Family, Business, Calendar, Notification.** Each tool call that would mutate data must route through the confirmation flow in §24 — no tool is allowed to write directly to the database from the AI Gateway.

## 26. Shopping
Pillar capability, broader than the Family Shopping List (which remains `Gia đình → Shopping List`, unchanged, approved). CHỌNAI Shopping = AI-assisted product search, recommendations, comparison, product info, purchase-decision assistance — represented in Mobile's `productList`/`productDetail`/`productCompare` (31-screen registry). **User Web equivalent is deferred (§10).** API/DB for this pillar are PROPOSED, not approved (§15/§19) — do not build real persistence against invented contracts; stub or flag for backend approval first.

## 27. Deal Radar
First-class module: watchlist, price tracking, target price, price history (Mobile `productDetail` now includes an inline 6-bar price-history visualization — illustrative, not wired to real time-series data yet), Deal Score, price alerts (`priceAlert` screen), personalized recommendations. API/DB PROPOSED, not approved.

## 28. Family
Fully specified, unchanged from the Family OS package, now reclassified as one CHỌNAI module (`Gia đình`): Family Home, Calendar, Tasks, Checklists, Shopping List, Members, Invitations, Family Notifications, Family AI. This is the only pillar with an approved API+DB contract end to end.

## 29. Business
First-class module: Business Advisor, business-needs intake, solution/software recommendations, comparison, B2B lead capture via the `LeadForm` component (`business`, `businessLead` screens). API/DB PROPOSED, not approved — do not invent fields beyond the LeadForm's documented ones.

## 30. Profile / AI Memory
`Tôi`/Profile groups: user profile (edit via `PATCH /users/me` — displayName, avatar only, approved), AI Memory (view/edit/delete what the AI has learned — self-data-ownership only), Preferences (interests, budget, preferred channels — `preferences` screen, PATCH endpoint PROPOSED), Family access, Business access, Notifications, Settings.

## 31. Notifications
In-app + push (FCM for Android, APNs for iOS) + email where enabled. List with unread/read state, bulk "mark all as read" (approved bulk operation). Creation → queue (`notifications` queue) → delivery → read state, per §22.

## 32. Audit Logs
Schema per §19/C17. Admin-only, read + search/filter (`auditLogs`, `auditLogDetail` screens) — no edit/delete surface. Every Admin mutation (once any exist beyond read-only) must write an audit_logs row; today, since Users/Families admin views are read-only (C16), most admin audit entries will be `*_VIEW` actions.

## 33. Observability
Metrics: API (RPS, P50/P95/P99, 4xx/5xx rates), PostgreSQL (CPU, memory, connections, slow queries, locks, storage), Redis (memory, hit ratio, evictions, latency, connections, queue depth), Workers (success/failure/retry counts, duration, backlog). Logs + traces alongside metrics, correlated via `request_id` (also present on audit_logs rows for cross-referencing).

## 34. Error Handling
Every screen's `error` state must render a readable message (VI/EN) and, where retryable, a retry action — never a raw stack trace or unhandled blank screen. Backend returns structured error responses (code + message) that the frontend maps to localized copy; frontend never invents its own error taxonomy divergent from backend codes.

## 35. Security
TLS everywhere, secrets in a secret manager (never in source), least-privilege service accounts, private DB/Redis (no public ingress), input validation at the API boundary, rate limiting, RBAC per §17, audit logging per §32, dependency + container scanning in CI. Never log passwords, OTPs, access/refresh tokens, API keys, or other secret values — anywhere, including audit_logs metadata.

## 36. Testing
Unit, integration, and E2E tests required. Minimum critical E2E flows: Login; Create Task; Assign Task; Complete Task; Notification delivery; Calendar Event create; Checklist item complete; Shopping-list item complete; AI suggestion → confirmation → mutation; Family invitation; Family role authorization; Admin RBAC; Audit logging. Add DB/Redis/queue-level tests for each new domain as it's implemented, plus responsive and accessibility test passes per screen.

## 37. CI/CD
`checkout → install → lint → typecheck → unit test → security scan → build → integration test → container build → push → staging deploy → migration → smoke test → production approval (human gate) → production deploy → production smoke test.` Migrations only ever run inside this pipeline, never by hand against staging/production.

## 38. Docker / Deployment
Local dev via Docker Compose (Postgres, Redis, backend, workers). Staging/production run on managed Postgres/Redis/object-storage + a container runtime + load balancer, with WAF/CDN where required. Cloud provider unspecified — see §5.

## 39. Seed Data
Dev/staging seed data should cover: a multi-member family with mixed roles (OWNER/ADMIN/MEMBER), a task in each lifecycle state, at least one deal/product placeholder (clearly marked mock, not production data — per the earlier "do not imply mock data represents production data" instruction), and one admin user per platform role (VIEWER/SUPPORT/ADMIN).

## 40. Development Workflow
Read this document + the design `.dc.html` files + the relevant CHONAI_*.md review before writing code for any screen. Build against the approved Family-module contract directly; build Shopping/Deal/Business/Profile behind a clearly-marked "proposed contract, pending backend approval" boundary until §15/§19's gaps are closed by an actual API/DB design pass.

## 41. Implementation Order (vertical slices, dependency-ordered)
1. Repository/project structure
2. Configuration
3. Design tokens (`packages/design-tokens` from this project's `tokens/*.json`)
4. Shared components (35, per §8)
5. Database schema (Family module — approved)
6. Database migrations
7. Seed data
8. Authentication
9. RBAC (consumer + Admin, per §17)
10. Backend core (Family module services)
11. API (Family module)
12. Redis
13. Queue/Worker
14. AI Gateway
15. AI Agent/tools (Family-scoped first; cross-pillar tools after §15/§19 gaps close)
16. Mobile (Family module screens first, then trangChu/toi shell, then Deal/Shopping/Business screens once their contracts are approved)
17. User Web (same order)
18. Admin Web (all 21 screens — read-only, no new backend dependency beyond existing Family+audit APIs)
19. Integration testing across the above
20. Testing (full suite per §36)
21. Observability
22. Docker
23. CI/CD
24. Deployment
Slices 14–17 for Shopping/Deal Radar/Business/AI Memory specifically are blocked on closing the API/DB gap in §15/§19 — do not skip that closure by inventing a contract mid-implementation.

## 42. Definition of Done
MVP complete only when: Android build passes; iOS build passes; User Web build passes; Admin Web build passes; Backend build passes; DB migrations pass; Redis works; queue workers work; object storage works; authentication works; authorization works; AI works (Family-scoped at minimum); notifications work; Admin RBAC works; audit logging works; CI/CD works; staging works; critical E2E tests (§36) pass; production readiness review passes.

## 43. Known Limitations
- Shopping/Deal Radar/Business/AI Memory have **no approved API or DB contract** — UI/design-complete only.
- User Web Shopping and User Web Price History are **deferred, not built**.
- Mobile's Price History visualization is **illustrative** (static bars), not backed by real time-series data.
- Admin Web has **no CHỌNAI-pillar-specific surfaces** — intentionally, per source scope.
- Elevation (D7) and Motion (D8) design decisions remain **deferred/non-blocking proposals**, not finalized systems.
- Cloud provider for infrastructure is **unspecified**.

### 43a. Domain Contract Status — updated per `CHONAI_API_DB_FINAL_REVIEW.md` (Phase 0D)
| Domain | UI | API Contract | DB Contract | Coding Status |
|---|---|---|---|---|
| Auth/RBAC | READY | APPROVED | APPROVED | READY |
| Family (Tasks/Calendar/Checklist/Shopping-list/Members) | READY | APPROVED | APPROVED | READY |
| Notifications | READY | APPROVED | APPROVED | READY |
| Admin (Users/Families read-only, Audit Logs) | READY | APPROVED | APPROVED (audit_logs, C17) | READY |
| Approved Profile functionality (`PATCH /users/me`: displayName, avatar) | READY | APPROVED | APPROVED | READY |
| AI (Family-scoped suggestions/actions) | READY | APPROVED (Family-scoped only) | APPROVED (Family-scoped only) | READY |
| Shopping | READY | PROPOSED — CRUD/read surface fully drafted (browse/detail/compare/merchant-price-list) | PROPOSED, same split | **PARTIALLY READY** — blocker: *no merchant/price-data ingestion source is named in any recovered board; building `price-ingest` would require inventing a scraper or paid data provider* |
| Deal Radar | READY | PROPOSED — watchlist/alert CRUD fully drafted | PROPOSED, same split | **PARTIALLY READY** — blocker: *same price-data ingestion gap as Shopping, plus `POST /deal-radar/subscription/upgrade` has no payment processor, price, or billing cycle specified anywhere* |
| Business | READY | PROPOSED — lead-capture fully drafted (7-field set is APPROVED DECISION); solutions-catalog read surface drafted | PROPOSED, same split | **PARTIALLY READY** — blocker: *no CRM/inbox destination is named for where a submitted lead routes operationally, and no board shows how the solutions catalog (MISA/FastWork/Bravo-style entries) gets populated or stays current* |
| AI Memory | READY | PROPOSED — preferences CRUD and memory list/delete/export drafted | PROPOSED, same split | **PARTIALLY READY** — blocker: *AI Memory retention/deletion semantics are unconfirmed (UI shows delete-all/export actions exist; no board shows what the backend does when invoked), and connected-retailer-account (Shopee/Lazada/Tiki/TikTok Shop) linking has no OAuth/integration spec* |
| AI (cross-pillar: Shopping/Deal/Business tools) | READY | PROPOSED | PROPOSED | **PARTIALLY READY**, same blockers as its underlying domain |

"PARTIALLY READY" means: the approved CRUD/read surface (schema, endpoints, validation) may be implemented now. The specific sub-feature named as each domain's blocker may NOT be implemented or decided by the coding agent — build an interface/adapter/stub at that exact boundary (e.g. a `PriceIngestionPort` interface with a stub implementation for Shopping/Deal Radar; a `LeadRoutingPort` stub for Business; retention/OAuth left as explicitly unimplemented TODOs with a tracking issue, not a guessed implementation) so the real integration can be dropped in later without redesigning the domain.

## 44. Open Decisions
Two distinct kinds of open item — do not merge them:

**BLOCKER A — product/config decision (does not block starting implementation):**
- **C12:** invitation-link expiry duration. Must be implemented as configuration (`INVITATION_EXPIRY_SECONDS` or equivalent), never hard-coded. UI uses neutral wording ("Invitation expires") only.

**BLOCKER B — external integration/data-sourcing gaps (blocks one specific sub-feature per domain, not the whole domain — per `CHONAI_API_DB_FINAL_REVIEW.md`, Phase 0D):**
- **Shopping / Deal Radar:** no merchant/price-data ingestion source is named anywhere in the source materials. Do not choose or implement an external price-data provider unless explicitly approved — build behind a `PriceIngestionPort`-style interface with a stub.
- **Deal Radar:** CHỌNAI Pro subscription has no payment processor, price, or billing cycle specified. Do not implement `subscription/upgrade` beyond a stub.
- **Business:** no CRM/inbox destination is named for lead routing, and no board shows how the solutions catalog is maintained. Do not choose or implement CRM routing semantics unless explicitly approved — build behind a `LeadRoutingPort`-style interface with a stub.
- **AI Memory:** retention/deletion semantics (hard vs. soft delete) are unconfirmed, and connected-retailer-account linking has no OAuth/integration spec. Do not finalize either unless explicitly approved.

Each of these is a named, external dependency (a data-provider contract, a payment integration, a CRM choice, an OAuth registration) — not a product-scope ambiguity and not something design or coding work can resolve by itself.

No other C1–C18 items are open; C18 (Family optional) is resolved by source, not pending.

---

## A. Implementation Checklist
- [ ] Confirm actual target repository/stack matches §3–4 or adapt this doc's references
- [ ] Generate design tokens package from `tokens/*.json`
- [ ] Port 35 components to Flutter + React with identical names
- [ ] Implement Family-module DB schema + migrations + seed
- [ ] Implement auth + Family RBAC + Admin RBAC
- [ ] Implement Family-module API (approved contract)
- [ ] Wire Redis (cache/rate-limit/locks) and BullMQ queues
- [ ] Build AI Gateway + Family-scoped AI tools + confirmation flow
- [ ] Build Mobile (31 screens), User Web (25 screens), Admin Web (21 screens) against approved contracts; stub Shopping/Deal/Business/AI-Memory data behind a "proposed" flag
- [ ] Wire notifications (push+in-app) and audit logging
- [ ] Stand up observability, CI/CD, staging
- [ ] Run full test suite (§36), pass production readiness review
- [ ] **Separately:** commission an API/DB design pass for Shopping/Deal Radar/Business/AI Memory before building real persistence for those pillars

## B. Dependency Graph
`Tokens → Components → DB schema → Auth/RBAC → Backend core → API → (Redis, Queues) → AI Gateway → Frontend (Mobile/Web/Admin) → Integration → Testing → Observability → CI/CD → Deployment.` Shopping/Deal/Business persistence forks off "API" only after its own design pass is approved — it does not block the Family-module critical path.

## C. Definition of Done
See §42.

## D. Blockers
1. No approved API/DB contract for Shopping, Deal Radar, Business, AI Memory (real, not invented — needs a design pass, not a guess).
2. Cloud provider for production infra not specified.
Neither blocks starting Family-module implementation; both block claiming the *full* CHỌNAI product is production-ready.

## E. Open Decisions
See §44.

## F. What the AI Coding Agent IS allowed to decide
- Internal code organization within the agreed repo layout (file naming within a module, internal service decomposition)
- Function/class/module names where not contractually specified
- Choice of ORM/migration tool, provided migrations remain versioned and reversible
- Specific test-framework tooling and test structure, provided coverage matches §36
- Internal error-handling implementation, provided user-facing behavior matches §34
- Refactoring and non-breaking technical optimizations
- Migration *implementation* details (column ordering, index naming) once a schema is approved
- Minor implementation details not specified here that don't change product behavior (e.g. exact loading-skeleton timing, internal caching key naming within the TTL rules of §21)

## G. What the AI Coding Agent MUST NOT decide
- Product behavior, business rules, or feature scope not in this document or its cited sources — including new screens or new routes not in the 77-screen registry (§12)
- API contracts for Shopping/Deal Radar/Business/AI Memory, or any new API contract generally (must be escalated, not invented) — and must never be treated as APPROVED once proposed (§43a)
- Database fields/tables beyond §19's approved list, or any new DB entity with business meaning (same — escalate)
- RBAC changes of any kind (§17) — including Family optionality (C18, already resolved — do not reverse it)
- Invitation expiry duration (C12) — must stay configurable, never a hard-coded guess
- Cloud provider, queue technology, or object-storage vendor when marked NOT YET SPECIFIED/APPROVED (§5, §22, §23) — may not be chosen unilaterally as if it were approved architecture; a *proposal* may be written up separately for review, but never silently adopted as the implementation
- Any Admin mutation beyond read-only Users/Families (C16)
- Bypassing backend authorization from the AI Gateway or any client
- Storing persistent business-critical truth in Redis instead of PostgreSQL
- Design tokens (§7) — colors, spacing, radius, typography are fixed by the approved design system
- Applying destructive or production infrastructure changes without a human-gated deployment step (§6a)

## H. Coding Readiness Matrix
| Area | Design | API | DB | Infra | Coding |
|---|---|---|---|---|---|
| Core/Auth | READY | APPROVED | APPROVED | environment-dependent (§5) | READY |
| Family (Tasks/Calendar/Checklist/Shopping-list/Members) | READY | APPROVED | APPROVED | environment-dependent | READY |
| Family Shopping List | READY | APPROVED | APPROVED | environment-dependent | READY |
| Notifications | READY | APPROVED | APPROVED | queue tech approved (BullMQ, §22) | READY |
| Admin (Users/Families read-only, Audit) | READY | APPROVED | APPROVED (audit_logs) | environment-dependent | READY |
| AI (Family-scoped) | READY | APPROVED | APPROVED | AI Gateway config pending secrets (§6) | READY |
| Shopping | READY | PROPOSED (CRUD/read surface drafted) | PROPOSED (same) | ingestion-port stub only | **PARTIALLY READY** |
| Deal Radar | READY | PROPOSED (CRUD surface drafted) | PROPOSED (same) | ingestion-port + billing stub only | **PARTIALLY READY** |
| Business | READY | PROPOSED (lead-capture field set APPROVED; catalog read surface drafted) | PROPOSED (same) | routing-port stub only | **PARTIALLY READY** |
| Profile / AI Memory | READY | PROPOSED (preferences/memory CRUD drafted) | PROPOSED (same) | n/a until retention/OAuth resolved | **PARTIALLY READY** |

## I. Revised Implementation Order (phased, blocker-aware)
```
PHASE 0   Resolve architecture/API/DB blockers (Shopping/Deal/Business/AI-Memory contracts; C12 config decision)
PHASE 1   Repository + configuration
PHASE 2   Infrastructure contracts + local development environment (§6a, §5)
PHASE 3   Database schema + migrations + seed (approved domains only, §20b)
PHASE 4   Authentication + RBAC (§17)
PHASE 5   Backend core + approved APIs (Family, Notifications, Auth, Admin)
PHASE 6   Redis + Queue + Workers (§21–22)
PHASE 7   AI Gateway + approved AI tools (Family-scoped, §24–25)
PHASE 8   Mobile — approved-domain screens first; PARTIALLY READY domains (Shopping/Deal/Business/AI Memory) may follow using their approved CRUD/read contract, with the named blocker's UI wired to a stub adapter, not a real integration
PHASE 9   User Web — same order and same stub-adapter rule
PHASE 10  Admin Web (all 21 screens — no blocked dependency)
PHASE 11  Integration + E2E tests (§36)
PHASE 12  Observability + CI/CD (§33, §37)
PHASE 13  Staging
PHASE 14  Production
```
Coding must **not** proceed into any domain marked BLOCKED in §43a/Matrix H until its API/DB contract is approved (Phase 0 for that domain specifically). Independent APPROVED domains may be built in parallel — Phase 8/9's Family-module screens do not wait on Phase 0's Shopping/Deal/Business/AI-Memory resolution.

## J. Definition of Done — expanded
A domain is "done" only when it has: source-of-truth compliance (no invented behavior); an approved API contract; an approved DB schema; passing migrations; unit + integration + E2E tests; RBAC tests; Redis behavior verified where applicable; queue behavior verified where applicable; observability wired; error handling per §34; a security review pass (§35); full frontend state coverage (loading/success/empty/error/offline where applicable); and validation across Mobile, User Web, and Admin Web as applicable to that domain. A domain marked BLOCKED in §43a cannot be "done" — it stays in UI/stub form until unblocked.

## K. FINAL_AI_CODING_HANDOFF_STATUS (updated per `CHONAI_API_DB_FINAL_REVIEW.md`, Phase 0D)

**READY FOR CODING:** Core/Auth, RBAC, Family module (Tasks/Calendar/Checklist/Shopping-list/Members/Invitations), Family Shopping List, Notifications, Admin (Users/Families read-only, Audit Logs), approved Profile functionality (`PATCH /users/me`), AI (Family-scoped suggestion/confirm/mutate flow).

**PARTIALLY READY (approved CRUD/read surface may be coded now; the named blocker may not be implemented or decided):** Shopping, Deal Radar, Business, AI Memory, and the cross-pillar AI tools touching them. See the table below for each domain's exact blocker, copied verbatim from `CHONAI_API_DB_FINAL_REVIEW.md` — not renamed or reinterpreted.

**BLOCKED (no sub-feature may be coded at all):** none remain fully blocked — every domain has at least a CRUD/read surface cleared for implementation. Only specific sub-features within the PARTIALLY READY domains are blocked (see table).

**REQUIRES PRODUCT DECISION:** C12 (invitation-link expiry duration) — configuration-only, does not block starting implementation elsewhere.

**REQUIRES EXTERNAL INTEGRATION/DATA SOURCING (not a product decision the coding agent can make):** merchant/price-data ingestion provider (Shopping, Deal Radar); Pro-subscription payment processor (Deal Radar); CRM/lead-routing destination and solutions-catalog maintenance process (Business); connected-retailer OAuth integrations and AI Memory retention semantics (AI Memory).

### Final domain table
| Domain | Status | Can Code Now? | Blocker |
|---|---|---|---|
| Auth/RBAC | READY | Yes, in full | — |
| Family (Tasks/Calendar/Checklist/Shopping-list/Members) | READY | Yes, in full | — |
| Notifications | READY | Yes, in full | — |
| Admin (read-only Users/Families, Audit Logs) | READY | Yes, in full | — |
| Approved Profile functionality | READY | Yes, in full | — |
| AI (Family-scoped) | READY | Yes, in full | — |
| Shopping | PARTIALLY READY | Yes — browse/detail/compare/merchant-price-list schema+API only, behind a `PriceIngestionPort` stub | No merchant/price-data ingestion source is named in any recovered board; building it would mean inventing a scraper or paid data provider |
| Deal Radar | PARTIALLY READY | Yes — watchlist/alert CRUD schema+API only, behind the same ingestion-port stub | Same price-data ingestion gap as Shopping, plus `POST /deal-radar/subscription/upgrade` has no payment processor, price, or billing cycle specified anywhere |
| Business | PARTIALLY READY | Yes — lead-capture (7-field APPROVED set) and solutions-catalog read surface, behind a `LeadRoutingPort` stub | No CRM/inbox destination is named for where a submitted lead routes operationally, and no board shows how the solutions catalog gets populated or stays current |
| AI Memory | PARTIALLY READY | Yes — preferences CRUD and memory list/delete/export schema+API only | Retention/deletion semantics are unconfirmed (UI shows the actions exist; backend behavior on invocation is unspecified), and connected-retailer-account linking has no OAuth/integration spec |

**The CHỌNAI system as a whole is not fully contract-complete.** The Family module, Auth/RBAC, Notifications, Admin, and Family-scoped AI are. Shopping/Deal Radar/Business/AI Memory each have a concrete, buildable CRUD/read contract now, with one specific external-integration boundary fenced off per domain — that boundary requires sourcing real external information (a data provider, a payment processor, a CRM choice, an OAuth registration), not a design or coding decision, and must not be guessed.

---

**STOP condition honored: this document only. No source code, migrations, application-file edits, or deployment actions were taken.**

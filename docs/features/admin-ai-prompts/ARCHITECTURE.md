# ARCHITECTURE.md — `admin-ai-prompts`

**Feature slug:** `admin-ai-prompts`. SA pass, built strictly against `USE_CASES.md`
(BA doc, Owner decisions locked 2026-09-14). `docs/design.md` deliberately **not
opened**, per this task's explicit instruction. Documentation only — zero code
touched, nothing under `apps/` modified, nothing staged/committed/pushed.

**Sources used, independently re-verified (not trusted from the BA doc summary
alone):** `apps/api/src/admin/{admin.controller.ts,admin.service.ts,admin.module.ts}`,
`apps/api/src/admin/guards/admin-auth.guard.ts`,
`apps/api/src/admin/decorators/require-admin-role.decorator.ts`,
`apps/api/src/database/entities/admin-user.entity.ts`, `apps/api/src/ai/{ai.module.ts,
ai.controller.ts}`, `apps/api/src/app.module.ts`, `apps/api/src/common/{cache.service.ts,
rate-limit.service.ts}`, `apps/api/src/common/filters/http-exception.filter.ts`,
`apps/api/src/common/interceptors/response.interceptor.ts`, `apps/api/src/main.ts`
(global `ValidationPipe({ whitelist: true, transform: true })`, no custom exception
factory), `apps/api/src/database/migrations/1755700000000-AcceptInvitationSchema.ts`
(migration shape/comment convention), `apps/web/app/home/page.tsx` (current guest/
authenticated branches, `Promise.all` at lines 45-50), `apps/web/components/AISuggestion.tsx`,
`apps/admin/app/ai/page.tsx` (existing Admin list-screen pattern), `apps/admin/lib/api.ts`
(`adminApiFetch`/`ApiClientError` shape), `apps/admin/app/users/[id]/page.tsx` (detail-screen
pattern), `docs/DECISIONS.md` D9-D11 (technical-default framing/style to match).

---

## A. Role-tier confirmation (no correction needed)

BA's §7 proposed minimum role `PLATFORM_ADMIN` for full CRUD. Verified live against the
actual RBAC implementation:

- `AdminRole` enum (`admin-user.entity.ts`) really does define exactly three tiers:
  `PLATFORM_VIEWER`, `PLATFORM_SUPPORT`, `PLATFORM_ADMIN`.
- `AdminAuthGuard.canActivate` (`admin-auth.guard.ts:46-49`) treats `RequireAdminRole(...)`
  as a **minimum-tier** check, not an exact-match allowlist: `roleOrder = [VIEWER, SUPPORT,
  ADMIN]`, and it compares `roleOrder.indexOf(admin.role) < roleOrder.indexOf(minRequired)`.
  So `@RequireAdminRole(AdminRole.PLATFORM_ADMIN)` correctly means "PLATFORM_ADMIN only"
  (nothing above it exists), exactly as BA assumed.
- Every existing Admin route today is gated at the controller level with
  `@RequireAdminRole(AdminRole.PLATFORM_VIEWER)` (`admin.controller.ts:13`) — BA's
  characterization of "PLATFORM_VIEWER is today's blanket minimum for read-only routes" is
  confirmed accurate.

**No correction to BA's role-tier assumption is needed.** `PLATFORM_ADMIN` is real,
hierarchical, and enforceable exactly as BA's doc describes. Confirmed final:
**full CRUD on `/admin/ai-prompts` requires `PLATFORM_ADMIN`.**

---

## B. Module plan

**New standalone module: `AiPromptsModule` (`apps/api/src/ai-prompts/`)** — not merged into
`AdminModule` and not merged into `AiModule`. Justification (per the standing "one module per
domain concern" constraint):

- This is neither "Admin's read-only cross-resource dashboard" (what `AdminModule` is) nor
  "real LLM-mediated conversation/action logic" (what `AiModule` is) — it is a third, distinct
  domain concern: **admin-authored static content curation**, which happens to have one
  Admin-facing CRUD surface and one public-facing read surface over the same entity. Folding it
  into either existing module would blur that module's own single responsibility and force
  unrelated changes into files (`admin.controller.ts`/`admin.module.ts` or
  `ai.controller.ts`/`ai.module.ts`) that today are each internally consistent (all-GET,
  all-family-scoped-AI, respectively).
- A new module keeps blast radius minimal: **zero lines of `admin.controller.ts`,
  `admin.service.ts`, `admin.module.ts`, `ai.controller.ts`, `ai.service.ts`, or `ai.module.ts`
  need to change** to ship this feature. Only `app.module.ts` gains one new import, the same way
  every other domain module (`DealRadarModule`, `BusinessModule`, `AiMemoryModule`, etc.) is
  wired in today.
- Matches the precedent this project already set for `accept-invitation`'s own new logic (SA
  chose a new `InvitationsController`/`InvitationsService` rather than extending
  `FamiliesService`, specifically to avoid touching a frozen sibling file) — same reasoning
  applies here: keep new, narrowly-scoped capability in its own file set.

**Module contents:**

```
apps/api/src/ai-prompts/
  ai-prompts.module.ts
  ai-prompts.service.ts
  admin-ai-prompts.controller.ts   // POST/GET/PATCH/DELETE, Admin-only
  public-ai-prompts.controller.ts  // GET, no auth
  dto/
    create-ai-prompt.dto.ts
    update-ai-prompt.dto.ts
```

- `AiPromptsService` owns all persistence logic (CRUD + `listActive()` for the public read) and
  is the only thing injected into both controllers.
- `AdminAiPromptsController` — `@Controller("admin/ai-prompts")`, `@UseGuards(AdminAuthGuard)`,
  `@RequireAdminRole(AdminRole.PLATFORM_ADMIN)` at the controller level (matches
  `AdminController`'s own controller-level `@RequireAdminRole` pattern).
- `PublicAiPromptsController` — `@Controller("ai")`, single route `@Get("suggested-prompts")`,
  **no guard at all** (first genuinely unauthenticated read endpoint in the API — confirmed by
  grep, no existing precedent to reuse, but nothing about NestJS/this codebase's guard wiring
  prevents a controller with zero `@UseGuards`).
- `AiPromptsModule` registers `AiSuggestedPrompt` via `TypeOrmModule.forFeature([AiSuggestedPrompt])`,
  imports nothing else (no dependency on `AdminModule`/`AiModule`/`AuthModule` — the Admin
  routes reuse the *existing* `AdminAuthGuard`, which only needs `JwtService`, already provided
  via its own `JwtModule.registerAsync` the same way `AdminModule` does it), and is imported
  directly into `AppModule` (`app.module.ts`, alongside `AdminModule`/`AiModule`, both
  unmodified).
- `AiSuggestedPrompt` entity is added to `app.module.ts`'s `TypeOrmModule.forRootAsync`
  `entities: [...]` array, matching how every other entity is registered project-wide (this
  project does not use `autoLoadEntities`).

---

## C. DB design

**New entity `AiSuggestedPrompt`, table `ai_suggested_prompts`:**

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | matches every other entity's PK convention |
| `text` | `varchar(200) NOT NULL` | BA §3/§9 — 200 chars, a labeled technical default |
| `display_order` | `int NOT NULL DEFAULT 0` | see naming note below |
| `is_active` | `boolean NOT NULL DEFAULT true` | |
| `created_by_admin_id` | `uuid NULL REFERENCES admin_users(id) ON DELETE SET NULL` | BA §3 |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz NOT NULL DEFAULT now()` | |

**Naming note (SA decision, not a BA-specified detail):** BA's doc names the field `order`.
Postgres allows a column literally named `order` only if every reference quotes it
(`"order"`) — TypeORM's `@Column({ name: "order" })` would technically work (it always quotes
identifiers), but every raw-SQL migration statement and any future manual `psql` inspection
would need to remember to quote it too, an easy footgun with zero benefit. The TypeScript
entity field stays named `order` (matches BA's DTO/API contract exactly), mapped to the
physical column `display_order` via `@Column({ name: "display_order" })` — a purely
cosmetic implementation detail, no behavior change, no impact on the API/DTO shape BA specified.

**Index:** `CREATE INDEX "IDX_ai_suggested_prompts_active_order" ON "ai_suggested_prompts"
("is_active", "display_order", "created_at")` — supports the public endpoint's exact query
(`WHERE is_active = true ORDER BY display_order ASC, created_at ASC`) as a single index scan.

**Migration:** new file `apps/api/src/database/migrations/1755800000000-AdminAiPromptsSchema.ts`
(next timestamp after `1755700000000-AcceptInvitationSchema.ts`, no gap). **Purely additive** —
one new table, no existing table/column/enum touched. No data migration needed (empty table at
deploy time). Safe to apply/roll back independently of any other feature's migration.

```ts
export class AdminAiPromptsSchema1755800000000 implements MigrationInterface {
  name = "AdminAiPromptsSchema1755800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ai_suggested_prompts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "text" varchar(200) NOT NULL,
        "display_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by_admin_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ai_suggested_prompts_active_order"
      ON "ai_suggested_prompts" ("is_active", "display_order", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ai_suggested_prompts";`);
  }
}
```

**Additive/safe, not a breaking change.** No Owner sign-off required beyond this doc per
`chonai-sa.md`'s own rule (only a *data* migration on existing rows would need that).

### Open item C1 — hard delete vs. soft delete (BA §5 UC-04, flagged as SA's call)

**Decision: hard delete.** `DELETE FROM ai_suggested_prompts WHERE id = :id`, no
`deletedAt`/`DeleteDateColumn`.

Justification:
1. No existing "content" table in this schema uses soft-delete — `User.deletedAt`/
   `Family.deletedAt` exist specifically for *account*-recovery semantics (a person's data),
   which doesn't apply to an Admin-authored marketing-copy row.
2. History is already preserved independently: every mutation (including delete) writes an
   `audit_logs` row carrying `actorUserId`, `action: "ADMIN_AI_PROMPT_DELETE"`, `resourceId`,
   and timestamp (§7) — an Admin can already answer "who deleted prompt X and when" from
   `audit_logs` without needing the row itself to still exist.
3. Simpler queries everywhere (no `WHERE deletedAt IS NULL` needed on every read), and the
   `isActive` toggle already gives Admin a non-destructive way to hide a prompt without losing
   it — soft-delete would be a second, overlapping "hidden" mechanism for no added value.

### Open item C2 — audit action name for toggle (BA §5 UC-03, flagged as SA's call)

**Decision: distinct `ADMIN_AI_PROMPT_TOGGLE` action, not reused `_UPDATE`.** Matches BA's own
recommendation exactly — toggling changes what every guest/user sees on next Home load
(content going live/dark), a materially different effect from an ordinary text edit, and
distinguishing it in `audit_logs` costs nothing (no schema change, just a different string
literal).

---

## D. API contract

Base path `/api/v1` (global prefix, per `main.ts`). All responses wrapped in the standard
envelope (`ResponseInterceptor`): success → `{ data, meta: { requestId } }`; error →
`{ error: { code, message, requestId } }` (`HttpExceptionFilter`).

### D1. Admin CRUD — `AdminAiPromptsController`

Guard: `@UseGuards(AdminAuthGuard)` + `@RequireAdminRole(AdminRole.PLATFORM_ADMIN)` at
controller level.

| Method | Path | Body | Response (`data`) | Audit action |
|---|---|---|---|---|
| `GET` | `/admin/ai-prompts` | — | `AiPromptAdminView[]`, all rows (active+inactive), ordered `order` asc, `createdAt` asc | `ADMIN_AI_PROMPTS_LIST_VIEW` |
| `POST` | `/admin/ai-prompts` | `CreateAiPromptDto` | `AiPromptAdminView` (201) | `ADMIN_AI_PROMPT_CREATE` |
| `PATCH` | `/admin/ai-prompts/:id` | `UpdateAiPromptDto` | `AiPromptAdminView` | `ADMIN_AI_PROMPT_UPDATE` |
| `PATCH` | `/admin/ai-prompts/:id/toggle` | — | `AiPromptAdminView` | `ADMIN_AI_PROMPT_TOGGLE` |
| `DELETE` | `/admin/ai-prompts/:id` | — | `{ deleted: true }` (matches `FamiliesController.remove`'s exact response shape) | `ADMIN_AI_PROMPT_DELETE` |

```ts
interface AiPromptAdminView {
  id: string;
  text: string;
  order: number;
  isActive: boolean;
  createdByAdminId: string | null;
  createdAt: string;
  updatedAt: string;
}
```

**DTOs** (mirrors `AdminChangePasswordDto`'s `class-validator` style exactly):

```ts
// create-ai-prompt.dto.ts
export class CreateAiPromptDto {
  @IsString()
  @IsNotEmpty({ message: "text must not be empty" })
  @MaxLength(200, { message: "text must be at most 200 characters" })
  text!: string;

  @IsOptional()
  @IsInt()
  order?: number;
}

// update-ai-prompt.dto.ts — text/order both optional (partial update), isActive
// deliberately NOT a field here (toggle is its own dedicated route, per BA's
// UC-02/UC-03 split — keeps "this is a content edit" and "this is a visibility
// flip" as two distinct, separately-audited operations).
export class UpdateAiPromptDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "text must not be empty" })
  @MaxLength(200, { message: "text must be at most 200 characters" })
  text?: string;

  @IsOptional()
  @IsInt()
  order?: number;
}
```

**Validation failure (AC1/AC2 of UC-01/02):** the global `ValidationPipe({ whitelist: true,
transform: true })` (`main.ts:29`) already rejects empty/over-length `text` with a 400 before
the controller method runs — no custom exception factory exists in this codebase, so the
response shape is the same one every other DTO validation failure produces:
`{ error: { code: "BAD_REQUEST", message: "text must not be empty; text must be at most 200
characters", requestId } }` (message is the semicolon-joined array, per
`HttpExceptionFilter.catch`'s existing `Array.isArray(r.message)` branch — no new code path).
**Rejection, not truncation** — confirms BA's own AC2 recommendation.

**Create defaulting:** if `order` is omitted, the service computes
`(SELECT COALESCE(MAX(display_order), -1) + 1 FROM ai_suggested_prompts)` so the new prompt is
appended to the end, per BA §5 UC-01 step 3. `isActive` always defaults `true` on create
(cannot be set via `CreateAiPromptDto` — not exposed, matches "isActive = true by default" from
BA's flow, with deactivation handled only via the toggle route).

**Not-found (`PATCH`/`DELETE` on a nonexistent `id`):** `NotFoundException` → `404
NOT_FOUND`, same as every other Admin `:id` route (`admin.service.ts`'s existing
`NotFoundException` pattern).

### D2. Public read — `PublicAiPromptsController`

No guard. `GET /ai/suggested-prompts` → `data: AiPromptPublicView[]`.

```ts
interface AiPromptPublicView {
  id: string;
  text: string;
}
```

**Only `id` and `text` are ever selected/returned** — `createdByAdminId`, `order` (internal
ordering detail, not needed by the client since the array is already correctly ordered),
`isActive` (redundant — everything returned is already active by construction),
`createdAt`/`updatedAt` are never included. Implemented as a service method with an explicit
`select` (or a query builder projecting only `id`/`text`), not "fetch the full entity and hope
the controller remembers to strip fields" — the projection happens at the query layer so there
is no code path that could accidentally leak an Admin-internal field later.

Query: `WHERE is_active = true ORDER BY display_order ASC, created_at ASC` (ties broken by
`createdAt` ascending, per BA §3). No pagination/limit — BA §9 explicitly declines to cap total
active-prompt count at the API layer (a content-strategy question, not a technical one); the
Home UI caps how many it *renders* (§F below).

**Empty result:** returns `{ data: [] }` — never a 404/error. Matches BA §5 UC-06/AC2 exactly
("Home renders nothing for this section, not an error state").

---

## E. Caching (BA §15, flagged as open — this doc closes it)

**Decision: cache the public read endpoint.** Justification: it is guest-reachable (no auth
gate to naturally throttle traffic), called on every Home load per BA's contract, and the
underlying data changes only on an Admin's own explicit action (rare, human-paced) — exactly
the profile `cache.service.ts`'s existing convention (D10) was designed for.

- **Key:** `ai-prompts:public:active` — single key, no parameterization needed (the public
  endpoint has no query params, no per-user variance).
- **TTL:** reuse the existing global `cacheTtlSeconds` (30s, `AppConfig`) — no new config knob.
  30s is more than adequate here (this content changes far less often than tasks/events, which
  already tolerate the same TTL).
- **Invalidation:** explicit invalidation-on-mutation, matching D10's policy exactly — every
  mutating method in `AiPromptsService` (`create`, `update`, `toggle`, `delete`) calls
  `cache.invalidate("ai-prompts:public:active")` immediately after its write succeeds. This
  directly satisfies BA's UC-03/AC1 requirement ("no caching delay that would contradict
  'immediately'... if a cache is added later, it must be invalidated on this mutation").
- Uses `CacheService.getOrSet("ai-prompts:public:active", () => this.listActivePrompts())` —
  no new caching mechanism, no new Redis usage pattern.

---

## F. Sequence diagrams

### F1. Admin creates a prompt (UC-AIPROMPT-01)

```mermaid
sequenceDiagram
    participant Admin
    participant Ctrl as AdminAiPromptsController
    participant Guard as AdminAuthGuard
    participant Svc as AiPromptsService
    participant DB as Postgres
    participant Cache as CacheService(Redis)
    participant Audit as AuditService

    Admin->>Ctrl: POST /admin/ai-prompts {text, order?}
    Ctrl->>Guard: verify JWT + role >= PLATFORM_ADMIN
    Guard-->>Ctrl: OK (adminUser attached)
    Ctrl->>Svc: create(dto, adminUserId)
    Svc->>DB: SELECT MAX(display_order) (if order omitted)
    Svc->>DB: INSERT INTO ai_suggested_prompts (...)
    DB-->>Svc: new row
    Svc->>Cache: invalidate("ai-prompts:public:active")
    Svc->>Audit: record(ADMIN_AI_PROMPT_CREATE, resourceId=new.id)
    Svc-->>Ctrl: AiPromptAdminView
    Ctrl-->>Admin: 201 { data: AiPromptAdminView }
```

### F2. Admin toggles a prompt (UC-AIPROMPT-03)

```mermaid
sequenceDiagram
    participant Admin
    participant Ctrl as AdminAiPromptsController
    participant Svc as AiPromptsService
    participant DB as Postgres
    participant Cache as CacheService(Redis)
    participant Audit as AuditService

    Admin->>Ctrl: PATCH /admin/ai-prompts/:id/toggle
    Ctrl->>Svc: toggle(id, adminUserId)
    Svc->>DB: SELECT ... WHERE id (404 if missing)
    Svc->>DB: UPDATE ai_suggested_prompts SET is_active = NOT is_active
    Svc->>Cache: invalidate("ai-prompts:public:active")
    Svc->>Audit: record(ADMIN_AI_PROMPT_TOGGLE, resourceId=id)
    Svc-->>Ctrl: AiPromptAdminView
    Ctrl-->>Admin: 200 { data: AiPromptAdminView }
```

### F3. Guest/user loads Home (UC-AIPROMPT-06)

```mermaid
sequenceDiagram
    participant Browser as Web Home (guest or user)
    participant Ctrl as PublicAiPromptsController
    participant Svc as AiPromptsService
    participant Cache as CacheService(Redis)
    participant DB as Postgres

    Browser->>Ctrl: GET /ai/suggested-prompts (no Authorization header)
    Ctrl->>Svc: listActive()
    Svc->>Cache: getOrSet("ai-prompts:public:active", loader)
    alt cache hit
        Cache-->>Svc: cached AiPromptPublicView[]
    else cache miss
        Svc->>DB: SELECT id, text FROM ai_suggested_prompts WHERE is_active ORDER BY display_order, created_at
        DB-->>Svc: rows
        Svc->>Cache: SET (TTL 30s)
    end
    Svc-->>Ctrl: AiPromptPublicView[]
    Ctrl-->>Browser: 200 { data: [...] } (never 401, no audit row written)
```

---

## G. Audit/observability

- Every mutating route (`create`/`update`/`toggle`/`delete`) calls `AuditService.record(...)`
  with the exact shape used throughout `admin.service.ts`:
  ```ts
  {
    actorUserId: ctx.adminUserId,
    actorType: "ADMIN",
    action: "ADMIN_AI_PROMPT_CREATE" | "_UPDATE" | "_TOGGLE" | "_DELETE",
    resourceType: "ai_suggested_prompt",
    resourceId: <prompt id>,
    requestId: ctx.requestId,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  }
  ```
  `familyId` is omitted (not applicable — this content is platform-wide, matches how
  `ADMIN_DASHBOARD_VIEW`/`ADMIN_USERS_LIST_VIEW` also omit it).
- The `GET /admin/ai-prompts` list read also gets an audit row (`ADMIN_AI_PROMPTS_LIST_VIEW`),
  matching the established "every Admin read also gets a `*_VIEW` row" convention
  (`admin.service.ts`'s universal pattern) — this is additive discipline, not something BA's
  doc required, but keeping the new controller consistent with its sibling avoids a silent
  inconsistency an Owner/auditor would otherwise have to explain later.
- The public `GET /ai/suggested-prompts` endpoint writes **no** audit row — matches BA §14's
  explicit reasoning (no anonymous-actor audit shape exists; `AuditEntry.actorUserId` is
  effectively required in practice by every existing call site) and the project-wide precedent
  that no other genuinely public read is audited either.
- **Secret-scanning precedent (Slice 09):** nothing in this feature's audit payloads ever
  contains prompt text or any content field — only `resourceId` (a UUID). No risk of the
  Slice-09-flagged secret-leak class recurring here (that discipline matters more for Feature B,
  see that doc's §F).

---

## H. Frontend contract

### H1. Admin CRUD screen — `apps/admin/app/ai-prompts/page.tsx`

New route, following the exact list-screen composition already used by
`apps/admin/app/ai/page.tsx` (`SearchInput` + `Skeleton`/`ErrorState`/`EmptyState` + a table) —
**no new component required**, per BA §5 UC-05's own note.

- **List:** `GET /admin/ai-prompts` on mount. Table columns: text (truncated with title
  tooltip if long), order, status badge ("Đang hiển thị" / "Đã ẩn" — satisfies UC-05/AC1's
  "visibly distinguished... without opening edit mode"), last-updated (`updatedAt`), actions
  (Sửa / Ẩn|Hiện / Xóa).
- **Create:** a "+ Thêm gợi ý" button opens an inline form or a simple modal-less section (no
  `Modal` component exists in `apps/admin/components/ui.tsx` today — confirmed by grep, same
  finding pattern as `accept-invitation`'s Toast gap — so this reuses a plain inline `<form>`
  block, the same pattern `apps/admin/app/settings/change-password/page.tsx` already uses for
  its own form) with a `text` `<textarea>`/`<input>` (helper text: "Chỉ nhập nội dung tiếng
  Việt. Tối đa 200 ký tự." — mirrors the `helperText` convention BA cited from
  `change-password/page.tsx`) and an optional `order` number input. `POST /admin/ai-prompts` on
  submit; on success, prepend/insert into the list and clear the form.
- **Edit:** clicking "Sửa" on a row opens the same form pre-filled; `PATCH
  /admin/ai-prompts/:id` on submit.
- **Toggle:** a switch/button per row calls `PATCH /admin/ai-prompts/:id/toggle` directly (no
  confirm — non-destructive, reversible with one more click).
- **Delete:** `confirm("Xóa gợi ý này?")` (native `confirm()`, matching
  `apps/web/app/family/page.tsx:84`'s exact destructive-action pattern BA cited), then `DELETE
  /admin/ai-prompts/:id` on confirmation, then remove the row from local state.
- **Errors:** `adminApiFetch` already throws `ApiClientError(code, message)` — the screen
  renders `err.message` via the existing `ErrorState` component/inline form-error text, no new
  error-handling mechanism needed.

### H2. Web Home integration — `apps/web/app/home/page.tsx`

Confirms BA §11's `AISuggestion`-chip-reuse recommendation as final, with the one nuance BA
flagged (§6) resolved concretely:

- **New, independent fetch** — a second `useEffect` (unconditional, no dependency on `family`/
  `isAuthenticated`), calling `apiFetch<{ id: string; text: string }[]>("/ai/suggested-prompts")`
  on mount, `.catch(() => setCuratedPrompts([]))` so a failure here never sets the page-level
  `error` state that the existing `Promise.all` block uses — this is the concrete fix for the
  nuance BA identified at `home/page.tsx:45-50`: the curated-prompts call is **never** added
  into that `Promise.all`, it gets its own isolated `useEffect`/`catch`, exactly like the
  existing `pendingInvitations` `useEffect` at lines 69-74 already demonstrates as a precedent
  in this same file.
- **Guest rendering:** a new chip row placed directly below the "Đăng nhập →" link (line
  ~113) and above the pillar-card grid (line ~125), using `AISuggestion` with `onPress={() =>
  router.push("/auth/login?returnTo=/ai")}` for each chip. Capped to the first 4 prompts
  (`curatedPrompts.slice(0, 4)` — matches the existing pillar-grid's 4-item precedent, closing
  BA §15's open display-cap question with the same number BA itself proposed).
- **Authenticated rendering:** inside the existing `{suggestions.length > 0 && (...)}` block
  (line 260), add an `else` branch: `suggestions.length === 0 && curatedPrompts.length > 0` →
  render the same chip row using `curatedPrompts.slice(0, 4)`, `onPress={() =>
  router.push("/ai")}` (matches today's personalized-suggestion tap behavior exactly). If
  `suggestions.length > 0`, curated prompts are not shown alongside them — matches BA §11.3's
  "keep personalized content primary" recommendation.
- **Web-only this round.** No Mobile change proposed — same precedent as `home-guest-content`'s
  own Owner decision (BA §12 already locked this; SA does not see a reason to deviate — the
  `AiSuggestedPrompt` public endpoint itself is platform-agnostic, so Mobile parity remains a
  trivial follow-up feature request through this same pipeline whenever wanted, not blocked by
  anything in this design).

---

## I. Security

- **Public endpoint cannot enumerate/leak anything sensitive:** it returns only rows the Admin
  explicitly marked `isActive = true`, projecting only `id`/`text` — never `createdByAdminId`,
  never `order`/`isActive`/timestamps. There is no way to pass a parameter to this endpoint (it
  takes none), so there is no enumeration surface (no `:id` lookup, no filter that could probe
  for existence of inactive/deleted rows).
- **XSS/injection via Admin-authored text:** confirmed how this app renders arbitrary strings
  today — `AISuggestion.tsx` renders `{text}` as a React child (`apps/web/components/
  AISuggestion.tsx:21`), and the Admin list screen would do the same. React escapes all string
  children by default (no `dangerouslySetInnerHTML` anywhere in either the existing
  `AISuggestion` component or the proposed Admin table cell) — this is sufficient protection
  against script injection for this feature. **No additional sanitization library or
  server-side HTML-stripping is needed**; introducing one would be an unrequested new
  dependency for a threat this app's existing rendering model already neutralizes.
- **SQL injection:** all queries go through TypeORM's parameterized query builder/repository
  API (`create`/`update`/`find`/`delete` with typed values) — no raw string concatenation
  anywhere in this design.
- **Rate limiting:** per BA §14, no new rate limit is proposed for the public read (cheap,
  bounded, cacheable — the 30s cache already absorbs most read pressure). Admin CRUD routes are
  **not** wrapped in `MutationRateLimitGuard` — that guard keys on `req.user?.userId` (the
  *consumer* JWT shape, `auth/decorators/current-user.decorator.ts`), which is never populated
  on an Admin-authenticated request (Admin uses a separate `req.adminUser`, a distinct token
  type). Applying it as-is would silently no-op (guard returns `true` unconditionally when
  `req.user` is undefined) rather than actually protect anything — so it is correctly **not**
  attached here rather than added for false reassurance. No admin-mutation rate limit currently
  exists anywhere in this codebase (confirmed: `AdminController` has zero non-GET routes today),
  and this feature does not need to invent one — an Admin authoring/editing marketing copy is a
  low-frequency, trusted-actor action, unlike Feature B's user-facing email-sending trigger
  (which does warrant one — see that feature's own §D).

---

## J. Extensibility notes

- The public endpoint's response shape (`{id, text}[]`) leaves room for a future "click to see
  more"/pagination without a breaking change (adding a `?limit=`/`?cursor=` query param is
  purely additive).
- `display_order` as a plain integer (not a linked-list/fractional-index scheme) is intentionally
  the simplest mechanism that satisfies "Admin can control display sequence" — if a drag-to-reorder
  UI is wanted later, the existing `PATCH /admin/ai-prompts/:id { order }` route already supports
  it per-row; a dedicated bulk-reorder endpoint would be a small, additive follow-up, not a
  redesign.
- `AiPromptsModule` is fully decoupled from `AiModule`/`AdminModule` — if the Owner later wants
  Mobile parity (§H2) or a different consumer surface (e.g. a Deal Radar-style widget), the
  same `AiPromptsService`/public controller can be extended (new route, new projection) without
  touching either existing module.
- The `AtLeastOneOf`-style cross-field validator pattern already in this codebase
  (`common/validators/at-least-one-of.decorator.ts`) was not needed here (no cross-field rule
  in this feature), but is available unchanged if a future extension needs one.

---

## K. New external dependencies / breaking changes

**None.** No new vendor/service/library. No existing endpoint's request/response shape changes.
The only new database object is one additive table + one index. `AppModule`'s entity list and
module import list both gain one line each; nothing existing is removed or altered.

## L. Open items for Owner

None genuinely blocking. Two of BA's three explicitly-flagged "SA to decide" items (hard-delete
vs soft-delete, toggle audit-action naming) are resolved above (§C1/§C2) with justification;
the third (caching) is resolved in §E. If the Owner disagrees with any of these three technical
defaults, they are cheap to change before Backend starts (no code exists yet) — flagged here per
the standing "stop and ask on decision gaps" rule, but none of the three rise to the level of a
genuine product-decision gap the way, e.g., Feature B's no-email population gap does.

**Status:** Documentation only, zero code changed. Per this task's explicit instruction, not
proceeding to Backend/Frontend/Tester — that remains the orchestrating session's call with the
Owner.

# Architecture: Tải lên ảnh đại diện (Avatar Upload / Object Storage)

**Feature slug:** `avatar-upload`
**Author:** `chonai-sa` subagent
**Date:** 2026-09-13
**Status:** SA feasibility assessment + implementation contract. Documentation only —
zero application code written or modified, `docs/design.md` not opened, nothing under
`apps/` touched, no migration/build/test/codegen run, nothing staged/committed/pushed.

**Sources read before writing this doc:** `docs/features/avatar-upload/USE_CASES.md`
(BA, final, in full); `docs/AGENTIC_PROCESS.md`; `workthrough.md` (full history, incl.
every `accept-invitation` SA/BA entry for doc-convention/depth reference);
`docs/features/accept-invitation/ARCHITECTURE.md` (conventions only, per instruction);
real current code — `apps/api/src/users/{dto/update-me.dto.ts,users.service.ts,
users.controller.ts,users.module.ts}`, `apps/api/src/database/entities/user.entity.ts`,
`apps/api/src/business/{lead-routing.port.ts,stub-lead-routing.provider.ts,
business.module.ts}`, `apps/api/src/shopping-catalog/{price-ingestion.port.ts,
seeded-price-ingestion.provider.ts,shopping-catalog.module.ts}` (the two cited
swappable-port precedents), `apps/api/src/config/configuration.ts` +
`apps/api/.env.example`, `apps/api/src/main.ts`, `apps/api/src/common/*`
(`http-exception.filter.ts`, `request-context.ts`, `guards/mutation-rate-limit.guard.ts`,
`interceptors/response.interceptor.ts`, `validators/at-least-one-of.decorator.ts`,
`exceptions/too-many-requests.exception.ts`), `apps/api/src/audit/audit.service.ts`,
`apps/api/src/database/migrations/*` (naming convention), `apps/api/package.json`
(confirms `@nestjs/platform-express` already a dependency; no multer/sharp/file-type
package present), `.gitignore`. `docs/design.md` was **not** opened, per instruction.

---

## A. Confirmed facts from code (independently re-verified, not trusted from the BA doc alone)

1. `User.avatar` (`apps/api/src/database/entities/user.entity.ts:24-25`) is a single
   nullable `text` column — no companion "storage key" / "provider" / "size" / "mime"
   column exists anywhere on `users` or elsewhere. Any "is this ours?" determination for
   old-file cleanup must be derived from the **value of this one string**, not from a new
   column — confirmed as the only option, not merely BA's preference.
2. `UpdateMeDto.avatar` (`update-me.dto.ts:15-19`) is validated with `@IsUrl()` when
   present/non-empty. This feature's new upload endpoint does **not** go through this DTO
   (it's multipart, not JSON `PATCH`), so it is free to store whatever URL shape it wants
   — but whatever shape it picks must itself still satisfy `@IsUrl()`-style well-formedness
   in spirit, since `PATCH /users/me` remains a live, parallel way to set `avatar` to an
   arbitrary absolute URL (BA §Out-of-scope item 7 — additive, not replaced).
3. `UsersService.updateMe` (`users.service.ts:20-40`) already calls
   `AuditService.record({..., action: "USER_PROFILE_UPDATE", resourceType: "user",
   resourceId: userId, metadata: { fieldsChanged: Object.keys(dto) }})`. This is the exact
   pattern the new mutations must reuse (BA NFR, Confirmed Fact 3).
4. `UsersController.updateMe` (`users.controller.ts:22-26`) returns the raw result of
   `UsersService.updateMe`, which is the **full saved `User` entity, unfiltered** —
   including `passwordHash`. `ResponseInterceptor` (`common/interceptors/
   response.interceptor.ts`) only wraps the payload in `{ data, meta }`; it does not strip
   any fields. **This is a pre-existing leak on the existing endpoint, out of scope to fix
   here** — flagged as an observation, not fixed. This design's own new response shapes
   (§G) are deliberately minimal (`{ avatar: ... }` only) specifically to avoid repeating
   this mistake on the new surface.
5. `@nestjs/platform-express` (`^10.4.0`) is already a dependency
   (`apps/api/package.json:28`) — `FileInterceptor` is available with zero new package
   installs for the multipart-handling mechanics themselves.
6. No static-file-serving mechanism exists anywhere in `apps/api` today — confirmed by
   grep for `ServeStatic`/`express.static`/`useStaticAssets`/`NestExpressApplication`
   across `apps/api/src`: zero matches. `main.ts` calls plain `NestFactory.create(AppModule)`
   (not `NestExpressApplication`). A new route must be built for serving files back; there
   is nothing existing to hook into.
7. No `file-type`/magic-byte-sniffing library, no `sharp`, no `multer` types package exists
   in `apps/api/package.json` today (confirmed by BA and independently re-confirmed here).
8. `apps/api/src/config/configuration.ts` has **no existing `STORAGE_*` block** and no
   existing precedent anywhere in this file for a driver-style `"local" | "s3"` config
   toggle — this feature introduces the first one.
9. `.gitignore` (repo root) currently ignores `node_modules/`, `dist/`, `.next/`,
   `coverage/`, `*.log`, `.env*` — no `storage/` or `uploads/` entry exists yet; one must
   be added.

---

## B. Owner's locked architecture directive (restated, not re-litigated)

Per the task brief: a pluggable `StorageProvider` port, a `LocalDiskStorageProvider`
implementation built and tested this round, room for a future `S3StorageProvider` (not
built now), selected via config (`STORAGE_DRIVER`, default `local`) — mirroring this
project's existing `PriceIngestionPort`/`LeadRoutingPort` swappable-port pattern.

---

## C. Precedent pattern review — where it fits, and the one place it does not cleanly extend

I read both existing precedents in full (`apps/api/src/business/lead-routing.port.ts` +
`stub-lead-routing.provider.ts` + `business.module.ts`; `apps/api/src/shopping-catalog/
price-ingestion.port.ts` + `seeded-price-ingestion.provider.ts` +
`shopping-catalog.module.ts`) before designing anything, per the task's explicit
instruction not to force-fit a pattern that doesn't apply.

**What both precedents share, and what this design copies exactly:**
- A `PORT_NAME.port.ts` file exporting a string DI token constant (`LEAD_ROUTING_PORT` /
  `PRICE_INGESTION_PORT`) plus a narrow, provider-agnostic TypeScript interface.
- A single concrete implementation file named `<descriptor>-<domain>.provider.ts`
  (`stub-lead-routing.provider.ts`, `seeded-price-ingestion.provider.ts`) implementing that
  interface, `@Injectable()`.
- The owning module's `providers` array binds the interface to the concrete class via the
  DI token: `{ provide: LEAD_ROUTING_PORT, useClass: StubLeadRoutingProvider }`.
- The domain service (`BusinessService`, `ShoppingCatalogService`) depends only on the
  port's interface type via `@Inject(TOKEN)`, never on the concrete class.

This design copies all four points exactly: `storage.port.ts` (token `STORAGE_PROVIDER` +
`StorageProvider` interface), `local-disk-storage.provider.ts`
(`LocalDiskStorageProvider implements StorageProvider`), and `UsersService` depending only
on `StorageProvider` via `@Inject(STORAGE_PROVIDER)`.

**Where it does *not* cleanly extend, stated explicitly rather than force-fit:**
Neither existing precedent is actually **config-driven**. Both `business.module.ts` and
`shopping-catalog.module.ts` bind their DI token with a **hardcoded** `useClass` — there is
no env var anywhere that switches `LEAD_ROUTING_PORT` or `PRICE_INGESTION_PORT` between two
implementations, because neither one has ever had a second real implementation to switch
to; each exists purely to keep an undecided *external vendor* from leaking into the domain
service, not to let an operator flip a runtime switch. This feature's Owner directive is
genuinely different: it explicitly requires a `STORAGE_DRIVER` env var, defaulting to
`local`, that determines which class gets bound — a requirement neither precedent's actual
code demonstrates. **This is not a conflict with the precedent** (the DI-token/interface/
single-caller-dependency shape is identical), but the module-wiring line itself must be a
small `useFactory` reading `ConfigService` rather than a literal `useClass`, since no
existing file in this codebase shows what a config-switched binding looks like. §D1 below
is this design's own proposal for that one new piece, flagged here explicitly rather than
silently presented as "the same pattern."

---

## D. Module plan

### D1. New `StorageModule` (`apps/api/src/storage/`)

```
apps/api/src/storage/
  storage.port.ts                 — STORAGE_PROVIDER token + StorageProvider interface
  local-disk-storage.provider.ts  — LocalDiskStorageProvider implements StorageProvider
  storage.controller.ts           — GET route that serves locally-stored files back
  storage.module.ts                — binds STORAGE_PROVIDER via config; exports it + registers the controller
```

```ts
// storage.module.ts
@Module({
  controllers: [StorageController],
  providers: [
    {
      provide: STORAGE_PROVIDER,
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const { driver } = config.get("storage", { infer: true });
        if (driver === "local") return new LocalDiskStorageProvider(config);
        // No S3StorageProvider exists yet — this is the seam, not a built implementation.
        throw new Error(`Unsupported STORAGE_DRIVER "${driver}" — only "local" is implemented this round`);
      },
      inject: [ConfigService],
    },
  ],
  exports: [STORAGE_PROVIDER],
})
export class StorageModule {}
```

`UsersModule` imports `StorageModule` and injects `STORAGE_PROVIDER` into `UsersService`
via `@Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider`. `UsersService`
and `UsersController` reference **only** the `StorageProvider` interface — never `fs`,
never a local-disk-specific type — satisfying the NFR's explicit acceptance criterion.

**Why file-handling orchestration stays in `UsersService`, not a new wrapper service:**
The task brief's instruction is "don't put file-handling *logic* directly in
`UsersService`" — the file-handling *mechanics* (writing bytes, generating a URL, deleting
a file) already live entirely inside `StorageModule`/`LocalDiskStorageProvider`, never in
`UsersService`. The remaining orchestration (validate → call `storage.upload()` → save the
DB row → audit → best-effort old-file cleanup) is a *users-domain* concern, and this
project's own precedent (`BusinessService` calls `this.leadRouting.route(...)` directly,
no intermediary wrapper) confirms that calling a port directly from the owning domain
service is the established convention, not an anti-pattern to avoid here.

### D2. `UsersModule` changes

- `users.module.ts`: add `imports: [..., StorageModule]`.
- `users.service.ts`: add `uploadAvatar(userId, buffer, mimeType, ctx)` and
  `removeAvatar(userId, ctx)` methods (§G, §I).
- `users.controller.ts`: add `POST /users/me/avatar` and `DELETE /users/me/avatar`
  (§G), reusing the controller's existing `@UseGuards(JwtAuthGuard,
  MutationRateLimitGuard)` — no new guard class needed.

---

## E. `StorageProvider` interface (`storage.port.ts`)

```ts
export const STORAGE_PROVIDER = "STORAGE_PROVIDER";

export interface StoredFile {
  /** Fully-qualified, publicly-fetchable URL — the value callers persist and render as-is (an <img src>). */
  url: string;
  /** Opaque, provider-owned key. Callers must treat this as a black box — never parse it, never construct one by hand — and pass it back only to delete(). */
  key: string;
}

export interface StorageProvider {
  /** Stores `buffer` and returns its public URL + a deletable key. `mimeType` must already be caller-validated (§H) — the provider does not police policy, only mechanics. */
  upload(buffer: Buffer, mimeType: string): Promise<StoredFile>;

  /** Deletes the file identified by `key`. Idempotent: deleting an already-gone file is not an error. */
  delete(key: string): Promise<void>;

  /**
   * Returns the provider-specific key if `url` was produced by THIS provider's own
   * upload() (any past or present instance of it — see §I on host-drift tolerance);
   * returns null if `url` is unrecognized (a legacy free-text URL, an externally-set
   * URL, or a URL a *different* provider produced). Callers must never call delete()
   * when this returns null.
   */
  extractKey(url: string): string | null;
}
```

Deliberately **3** methods, not the task brief's minimal 2 (`upload`/`delete`) — `
extractKey` is this design's own addition, needed to satisfy BA's "system-stored vs.
legacy URL" requirement (§I) without adding a new DB column (§A.1) and without leaking
any URL-shape knowledge into `UsersService` (which would break provider-agnosticism the
moment a second provider existed). No avatar-specific policy (size/MIME allowlist) is
baked into this interface, per BA's explicit instruction — that stays a caller-supplied
concern (§G), so this same interface/provider pair is reusable, unmodified, for any future
image-upload feature (banner, etc.).

A future `S3StorageProvider` implements the identical interface: `upload` calls
`PutObjectCommand` and returns the bucket URL/object key; `delete` calls
`DeleteObjectCommand`; `extractKey` recognizes its own bucket's URL pattern. Zero change to
`UsersService`, `UsersController`, or this interface itself.

---

## F. `LocalDiskStorageProvider` — concrete design

**Where files land:** a directory **outside `apps/api/src`**, so it is never compiled/
bundled and is trivially gitignored — `apps/api/storage/uploads/` (sibling to `src/`,
inside the `apps/api` app root so the app remains a single deployable unit; NOT the repo
root, since nothing else in this monorepo needs to see it). Configurable via
`STORAGE_LOCAL_UPLOAD_ROOT` (default `./storage/uploads`, resolved relative to
`process.cwd()` — the same working-directory assumption `apps/api`'s own npm scripts
already rely on). Files are written one level deeper, under a fixed `avatars/`
subdirectory: `<uploadRoot>/avatars/<uuid>.<ext>` — the `avatars/` segment is not
configurable; a future second image-upload feature (banner, out of scope this round) would
use its own subdirectory (`banners/`) under the same root, not a second `StorageModule`.

**Filename generation (security-critical, per BA):** never derived from the client's
original filename. `crypto.randomUUID()` generates the key; the extension is derived from
the **caller-validated** `mimeType` via a small fixed table (`image/jpeg` → `.jpg`,
`image/png` → `.png`, `image/webp` → `.webp`) — never from the client-supplied filename or
extension, which are never even read by this provider. This eliminates path traversal via
filename (no `../`, no null bytes, no double extensions can ever reach the filesystem) and
avatar-to-avatar filename collisions (UUID collision is cryptographically negligible).

**Write path (atomicity, per UC-04's "never leave a partial file" requirement):**
1. `mkdir(join(uploadRoot, "avatars"), { recursive: true })`.
2. Write the buffer to a temp file in the *same* directory
   (`<filename>.<randomSuffix>.tmp`) — same filesystem, so the next step is atomic.
3. `rename(tempPath, finalPath)` — atomic on POSIX and NTFS; a process crash or an I/O
   error during the write step can only ever leave an orphaned `.tmp` file (never a
   half-written file at the URL clients will actually be given), and orphaned `.tmp` files
   are never served (§F "serving route" below only matches the exact `<uuid>.<ext>`
   pattern, no `.tmp` suffix).
4. On any failure in steps 1-3: best-effort `unlink` the temp file if it exists, then throw
   a typed `StorageWriteError` (a plain `Error` subclass local to this provider — not a
   NestJS `HttpException`, since this class must stay framework-agnostic per the
   "provider is not a caller-side HTTP concern" principle; `UsersService` catches it and
   translates to `StorageWriteFailedException`, §G).

**Serving route:** `GET /storage/local/avatars/:filename` (registered on `StorageController`
inside `StorageModule`, mounted under the app's existing `/api/v1` global prefix — so the
full path is `/api/v1/storage/local/avatars/:filename`). **Deliberately unauthenticated** —
an `<img src>` tag cannot send an `Authorization` header, so the URL stored in `user.avatar`
must be independently fetchable. This is a disclosed, deliberate tradeoff (§J), not an
oversight: the only protection is the filename's own unguessability (a `randomUUID()`), the
same threat model a public-read S3 object URL would have — so this is not a regression
relative to the eventual S3 target, it is parity with it.

- `:filename` is validated against `^[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$` before any
  filesystem access; anything not matching is rejected with a bare `404` (never a `400`
  that would confirm "the pattern was almost right") before the request ever reaches
  `fs`.
- Defense in depth beyond the regex: the resolved absolute path's parent directory is
  compared against the expected `avatars/` directory (`path.resolve` + a prefix check) —
  redundant with the regex (which already forbids `/` and `..`) but cheap insurance against
  a future edit to the regex being wrong.
- On a filesystem miss (file deleted, or never existed): `404`, generic body, no path
  disclosure.
- Response headers: `Content-Type` set from the file's own extension (a fixed
  extension→MIME table, the inverse of the upload-side table above — never re-derived from
  client input since there is none on this route), a long `Cache-Control` (e.g.
  `public, max-age=31536000, immutable` — safe because every filename is content-addressed
  by a fresh UUID per upload, never reused/overwritten in place).

**`extractKey(url)` — host-drift-tolerant by design:** parses `url`, and matches only on
the **pathname** (`/api/v1/storage/local/avatars/<filename>`), deliberately ignoring the
host/port. This is not incidental: `AGENTIC_PROCESS.md` itself documents this project's
recurring local LAN-IP-drift issue (the machine's IP changes between sessions, requiring
`NEXT_PUBLIC_API_BASE_URL` to be re-checked against `ipconfig`). If `extractKey` matched on
the full URL string (including host), an avatar uploaded when the server's configured
`STORAGE_LOCAL_PUBLIC_BASE_URL` was `http://192.168.1.5:3000` would silently fail to be
recognized as "ours" after the IP changed to `http://192.168.1.9:3000` — the old file would
leak forever, never cleaned up, with no error raised anywhere (the exact "unbounded disk
growth" failure mode BA's technical default #4 exists to prevent). Matching on pathname
only closes this gap. `key` is returned as `avatars/<filename>` (folder + filename), which
is exactly what `delete()` expects.

---

## G. API contract

All under the existing `/api/v1` global prefix (`main.ts:28`), reusing
`UsersController`'s existing `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)` — own-user
scoping is structural (no `:id`/`:userId` param), identical to `PATCH /users/me`.

| Route | Guards | Request | Success | Failure |
|---|---|---|---|---|
| `POST /users/me/avatar` | `JwtAuthGuard`, `MutationRateLimitGuard` | `multipart/form-data`, single file field named `avatar` | `200 { avatar: string }` (new URL) | see table below |
| `DELETE /users/me/avatar` | `JwtAuthGuard`, `MutationRateLimitGuard` | none | `200 { avatar: null }` (idempotent if already null) | `401`/`429` only |
| `GET /storage/local/avatars/:filename` | none (deliberately public, §F/§J) | — | `200`, image bytes, `Content-Type` set, long cache header | `404` (bad pattern or missing file) |

**`POST /users/me/avatar` failure modes, mapped to BA's 4 exception flows:**

| BA use case | HTTP | Code | Vietnamese message (example) | Where enforced |
|---|---|---|---|---|
| UC-05 (no file selected, malformed direct call) | `400` | `VALIDATION_ERROR` | "Vui lòng chọn một tệp ảnh." | `ParseFilePipe({ fileIsRequired: true })` — Nest throws automatically before the controller body runs |
| UC-02 (too large) | `400` | `AVATAR_TOO_LARGE` | "Ảnh vượt quá dung lượng cho phép (tối đa 5MB)." | `FileInterceptor` `limits.fileSize` (hard cap, rejects at the multipart-parsing layer, before the full buffer is even held in memory) **and** a `MaxFileSizeValidator` in the same `ParseFilePipe` (belt-and-suspenders — the interceptor limit alone would otherwise surface as a raw Busboy stream error, not this structured code) |
| UC-03 (wrong type) | `400` | `AVATAR_INVALID_TYPE` | "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP." | Two layers: (a) `FileTypeValidator` in `ParseFilePipe` checks the client-declared `mimetype` first, fast-path reject; (b) **mandatory** magic-byte re-check in `UsersService.uploadAvatar` against the actual buffer content (§J) — required to satisfy UC-03's own AC1 ("rejected even if it arrives with a spoofed Content-Type header"), which the declared-mimetype check alone cannot satisfy |
| UC-04 (storage write failure) | `500` | `STORAGE_WRITE_FAILED` | "Không thể lưu ảnh, vui lòng thử lại sau." | `UsersService.uploadAvatar` catches `LocalDiskStorageProvider`'s thrown `StorageWriteError` and re-throws this structured exception; `user.avatar` is never touched before this point (§I ordering) |
| (standard) | `401` | `UNAUTHORIZED` | — | existing `JwtAuthGuard` |
| (standard) | `429` | `RATE_LIMITED` | — | existing `MutationRateLimitGuard` |

All four new codes (`VALIDATION_ERROR` reuses the existing generic 400 code already
produced by `ValidationPipe` failures elsewhere; `AVATAR_TOO_LARGE`/`AVATAR_INVALID_TYPE`/
`STORAGE_WRITE_FAILED` are new) are structured `{code, message}` exceptions following the
exact precedent of `TooManyRequestsException` (`common/exceptions/
too-many-requests.exception.ts`) so `HttpExceptionFilter` picks up `code` without any
filter change. Proposed location: `apps/api/src/common/exceptions/` (same directory as the
existing precedent), e.g. `avatar-too-large.exception.ts`, `avatar-invalid-type.exception.ts`,
`storage-write-failed.exception.ts` — Backend's call on exact filenames, not a contract
detail.

**Response shape is deliberately minimal (`{ avatar: string | null }`), not the full `User`
entity** — see Confirmed Fact 4 (§A): the existing `PATCH /users/me` returns the raw saved
`User` row including `passwordHash`, an existing, out-of-scope-to-fix leak. This design's
new endpoints do not repeat that mistake.

---

## H. Config / env vars

New `AppConfig.storage` block, following this file's existing per-feature-block
convention (same shape as `AppConfig.dealRadar`, `AppConfig.ai`, etc.):

```ts
storage: {
  driver: string; // "local" | "s3" — only "local" has an implementation this round
  local: {
    uploadRoot: string;    // filesystem path, resolved relative to process.cwd()
    publicBaseUrl: string; // scheme+host+port only, no path — e.g. "http://localhost:3000"
  };
  avatar: {
    maxFileSizeBytes: number;
    allowedMimeTypes: string[];
  };
};
```

```ts
storage: {
  driver: process.env.STORAGE_DRIVER ?? "local",
  local: {
    uploadRoot: process.env.STORAGE_LOCAL_UPLOAD_ROOT ?? "./storage/uploads",
    publicBaseUrl: process.env.STORAGE_LOCAL_PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? "3000"}`,
  },
  avatar: {
    maxFileSizeBytes: parseInt(process.env.AVATAR_MAX_FILE_SIZE_BYTES ?? "5242880", 10), // 5MB, BA technical default 1
    allowedMimeTypes: (process.env.AVATAR_ALLOWED_MIME_TYPES ?? "image/jpeg,image/png,image/webp").split(",").map((s) => s.trim()),
  },
},
```

**New `.env.example` entries** (Backend adds these, following the file's existing
comment-per-block convention):

```
# Storage abstraction (avatar-upload feature, docs/features/avatar-upload/ARCHITECTURE.md).
# Only "local" has an implementation this round — "s3" is a documented seam, not built.
STORAGE_DRIVER=local

# LocalDiskStorageProvider only. Path is resolved relative to apps/api's own working
# directory (process.cwd()), NOT inside src/ — must be gitignored.
STORAGE_LOCAL_UPLOAD_ROOT=./storage/uploads
# Scheme+host+port only (no path). If this machine is accessed from another device on the
# LAN, keep this in sync with the current `ipconfig` IPv4 — same documented drift issue as
# apps/web's NEXT_PUBLIC_API_BASE_URL (see docs/AGENTIC_PROCESS.md).
STORAGE_LOCAL_PUBLIC_BASE_URL=http://localhost:3000

# Avatar upload validation (BA technical defaults 1-2, docs/features/avatar-upload/USE_CASES.md).
AVATAR_MAX_FILE_SIZE_BYTES=5242880
AVATAR_ALLOWED_MIME_TYPES=image/jpeg,image/png,image/webp
```

**`.gitignore` addition needed:** `apps/api/storage/` (the repo root `.gitignore` has no
entry for it today — confirmed, §A.9).

---

## I. Old-file cleanup — determining "ours" vs. "legacy/foreign"

Exactly per BA's technical default #4, with a concrete mechanism (§E/§F already gave the
building blocks; this section states the calling sequence):

**`UsersService.uploadAvatar(userId, buffer, mimeType, ctx)`:**
1. Load the user; capture `const previousAvatar = user.avatar` (before any mutation).
2. Re-validate `mimeType` via magic-byte sniffing against the actual `buffer` content
   (§J) — authoritative check, independent of whatever the controller-level
   `FileTypeValidator` already did against the declared header.
3. `const { url } = await this.storage.upload(buffer, mimeType)` — **before** touching the
   DB. If this throws, propagate immediately: `user.avatar` is never written,
   `previousAvatar` is never touched (UC-04 AC1/AC2).
4. `user.avatar = url; await this.users.save(user)`.
5. `await this.audit.record({ ..., action: "USER_PROFILE_UPDATE", resourceType: "user", resourceId: userId, metadata: { fieldsChanged: ["avatar"] } })` — same call shape as the existing `updateMe` (§A.3).
6. **Only now**, best-effort: `if (previousAvatar) { const oldKey = this.storage.extractKey(previousAvatar); if (oldKey) { try { await this.storage.delete(oldKey); } catch (e) { /* log only — the request has already succeeded from the caller's point of view */ } } }`. If `extractKey` returns `null` (a legacy free-text URL, or any URL this provider does not recognize as its own — §F), **no delete is attempted at all**, satisfying UC-06 AC3 exactly.
7. Return `{ avatar: url }`.

**`UsersService.removeAvatar(userId, ctx)`:** identical shape — capture the current
`avatar`, set it to `null`, save, audit (`metadata: { fieldsChanged: ["avatar"] }`), *then*
attempt `extractKey`+`delete` on the just-cleared value, same null-guarded, best-effort,
never-fails-the-request pattern as step 6 above.

A delete failure (step 6, or the `removeAvatar` equivalent) is **logged, never surfaced to
the client** — the user-visible outcome (new avatar showing, or avatar cleared) has already
succeeded and been persisted; an orphaned old file on disk is a disk-hygiene concern to
monitor operationally, not a reason to report the request as failed.

---

## J. Security considerations

1. **Path traversal:** never possible by construction — filenames are always
   `randomUUID()`-generated on write (§F), and the serving route validates `:filename`
   against a closed regex before any `fs` call, with a resolved-path prefix check as
   defense in depth (§F). The client's original filename is **never read** by
   `LocalDiskStorageProvider.upload()` at all — only the buffer and the (already validated)
   MIME type are passed in.
2. **MIME-type validation on actual content, not just the declared header — recommended
   hardening, flagged as a new dependency, not silently added:** Nest's built-in
   `FileTypeValidator` only pattern-matches the client-declared `mimetype` string (trivially
   spoofable — the exact bypass UC-03 AC1 requires catching). Reliably inspecting the
   actual file's magic bytes needs a small library; none exists in `apps/api/package.json`
   today (§A.7). **Recommendation: add `file-type@^16.5.4`** (pinned to the last
   CommonJS-compatible major version — v17+ of that package is ESM-only and would not load
   cleanly under this project's current `ts-jest`/`ts-node`/CommonJS module setup without
   extra build changes this feature doesn't otherwise need). This is flagged explicitly per
   the standing "new dependency" rule, but is close to **required**, not optional, to
   literally satisfy UC-03 AC1 as written ("rejected server-side even if it arrives with a
   spoofed `Content-Type` header") — a declared-header-only check cannot satisfy that AC by
   construction. Recommend Backend add it as part of this round rather than deferring.
3. **Own-user authorization only:** identical structural pattern to `PATCH /users/me` — no
   `:id`/`:userId` param anywhere in the new routes; `@CurrentUser()` supplies the target.
4. **The serving route is intentionally unauthenticated** — disclosed and justified in §F,
   not an oversight. Unguessable UUID filenames are the only protection, matching the
   threat model of a public-read S3 object (parity with the eventual target, not a
   regression from it).
5. **No secret/credential handling this round** — `LocalDiskStorageProvider` needs no
   credentials; stated for the record per BA's NFR, satisfied trivially.
6. **Rate limiting:** reuses the existing `MutationRateLimitGuard` (60 mutations/60s per
   user, D10) — no new limiter. The public `GET /storage/local/avatars/:filename` route is
   deliberately **not** rate-limited by this design (serving already-validated, already-
   stored static content is not a mutation and not a cost-sensitive operation); flagged as
   a possible future hardening item (e.g. a CDN/reverse-proxy cache in front of it) if real
   abuse is ever observed — not built now.
7. **Multipart body size is capped at the `FileInterceptor` layer** (`limits.fileSize`),
   not only at the validator layer — this means an oversized upload is rejected while
   still streaming, before the full file is buffered in memory, bounding worst-case memory
   use per request regardless of what a client claims in advance.

---

## K. Audit/observability

Both new mutations (`uploadAvatar`, `removeAvatar`) call `AuditService.record(...)` with
`action: "USER_PROFILE_UPDATE"`, `resourceType: "user"`, `resourceId: userId`,
`metadata: { fieldsChanged: ["avatar"] }` — the exact same convention
`UsersService.updateMe` already establishes (§A.3), not a new action name invented for
this feature. `RequestContext` (`ctx`) is threaded through from the controller exactly as
`UsersController.updateMe` already does (`req.requestId`, `req.ip`,
`req.headers["user-agent"]`).

No new caching is introduced — avatar reads happen via the static serving route (§F),
which sets its own long, immutable `Cache-Control` header (content-addressed by UUID, safe
to cache indefinitely) rather than going through `CacheService`'s existing short-TTL
read-cache convention (which exists for Postgres-row reads, not static binary content —
not the same kind of cache, not reused here).

---

## L. DB design

**No migration required. No schema change of any kind.** `user.avatar` (existing nullable
`text` column) is reused exactly as-is by both new endpoints. The "is this ours?"
determination is derived structurally from the URL's own shape via
`StorageProvider.extractKey()` (§F/§I), not from a new column — a deliberate simplification
made possible by keeping the recognition logic inside the provider (which owns the URL
shape it produces) rather than inside `UsersService` or the `User` entity. This is fully
additive/safe by construction: it is the absence of any change at all.

---

## M. Sequence diagrams

### M1. `POST /users/me/avatar` — happy path and all 4 exception flows

```mermaid
sequenceDiagram
    actor U as User (browser)
    participant C as UsersController
    participant FI as FileInterceptor + ParseFilePipe
    participant S as UsersService
    participant SP as LocalDiskStorageProvider
    participant FS as Local filesystem
    participant DB as Postgres (users)
    participant A as AuditService

    U->>C: POST /users/me/avatar (multipart, field "avatar")
    C->>FI: parse + validate (size, declared mimetype, file-required)

    alt no file part (UC-05)
        FI-->>U: 400 VALIDATION_ERROR
    else file too large (UC-02)
        FI-->>U: 400 AVATAR_TOO_LARGE
    else declared type not allowed (UC-03, fast path)
        FI-->>U: 400 AVATAR_INVALID_TYPE
    else passes fast checks
        FI->>C: buffer + declared mimeType
        C->>S: uploadAvatar(userId, buffer, mimeType, ctx)
        S->>S: sniff actual magic bytes vs buffer
        alt magic bytes don't match an allowed type (UC-03, authoritative)
            S-->>C: throw AvatarInvalidTypeException
            C-->>U: 400 AVATAR_INVALID_TYPE
        else content type confirmed
            S->>S: capture previousAvatar = user.avatar
            S->>SP: upload(buffer, mimeType)
            SP->>FS: write temp file, then atomic rename
            alt write fails (UC-04)
                FS-->>SP: I/O error
                SP-->>S: throw StorageWriteError
                S-->>C: throw StorageWriteFailedException
                C-->>U: 500 STORAGE_WRITE_FAILED (user.avatar untouched, previous file untouched)
            else write succeeds
                FS-->>SP: ok
                SP-->>S: { url, key }
                S->>DB: user.avatar = url; save()
                S->>A: record(USER_PROFILE_UPDATE, fieldsChanged:[avatar])
                S->>SP: extractKey(previousAvatar)
                alt previousAvatar was system-stored
                    SP-->>S: oldKey
                    S->>SP: delete(oldKey)  (best-effort, errors logged only)
                    SP->>FS: unlink old file
                else previousAvatar null or foreign/legacy URL
                    SP-->>S: null (no delete attempted)
                end
                S-->>C: { avatar: url }
                C-->>U: 200 { avatar: url }
            end
        end
    end
```

### M2. `DELETE /users/me/avatar`

```mermaid
sequenceDiagram
    actor U as User (browser)
    participant C as UsersController
    participant S as UsersService
    participant SP as LocalDiskStorageProvider
    participant FS as Local filesystem
    participant DB as Postgres (users)
    participant A as AuditService

    U->>C: DELETE /users/me/avatar
    C->>S: removeAvatar(userId, ctx)
    S->>S: capture previousAvatar = user.avatar
    S->>DB: user.avatar = null; save()
    S->>A: record(USER_PROFILE_UPDATE, fieldsChanged:[avatar])
    S->>SP: extractKey(previousAvatar)
    alt previousAvatar was system-stored (UC-06 AC2)
        SP-->>S: oldKey
        S->>SP: delete(oldKey)
        SP->>FS: unlink file
    else previousAvatar null or legacy/foreign URL (UC-06 AC3)
        SP-->>S: null — no delete attempted
    end
    S-->>C: { avatar: null }
    C-->>U: 200 { avatar: null }
```

---

## N. Extensibility notes

- **S3StorageProvider (not built this round):** the one file that changes is
  `storage.module.ts`'s factory (`§D1`) — add a branch `if (driver === "s3") return new
  S3StorageProvider(config)`. Zero change to `storage.port.ts`, `UsersService`,
  `UsersController`, or any test written against `StorageProvider` as an interface (they'd
  only need a new fixture implementation, not new test logic). This is the concrete "seam"
  the Owner's directive asked for.
- **Keeping the local-serving route alive after a future switch to S3:** `StorageController`
  and its route are registered unconditionally by `StorageModule`, independent of the
  active `driver`. This means a future switch to `STORAGE_DRIVER=s3` does not break
  previously-uploaded local avatars still referenced by old `user.avatar` values — they
  keep resolving via the still-registered local route during any migration window. This is
  a free consequence of the design, not extra work.
- **Reuse for a future banner/other-entity image upload (explicitly out of scope to build
  this round, per BA):** any future feature calls the exact same `STORAGE_PROVIDER` token
  from its own module (import `StorageModule`), uses its own subdirectory convention
  (`banners/` instead of `avatars/`) by passing a distinct value wherever `LocalDiskStorageProvider`
  is told which subfolder to write under (a small constructor/method parameter Backend can
  add without changing the public interface — not designed further here since no such
  feature is scoped yet), and stores the resulting URL on its own entity's own column. No
  second storage system, no second `StorageModule`.

---

## O. Explicit out-of-scope (restated from BA, unchanged)

1. **`S3StorageProvider` implementation itself.** Seam only (§N) — no cloud vendor named
   or contacted, no AWS SDK dependency added this round.
2. **Image resizing/thumbnailing.** Files are stored and served as-is, subject only to the
   5MB cap.
3. **Banner/other-entity image upload.** The abstraction is generic enough to support it
   later (§N) but nothing beyond avatars is built now.
4. **Mobile (Flutter) upload UI.** Web (`/settings/profile`) only, this round; the backend
   contract (§G) is platform-agnostic and needs no rework for a later Mobile pass.
5. **Admin (portal) avatar.** No persisted Admin-user record has an `avatar` field
   (BA Confirmed Fact 6) — out of scope, not a small extension.
6. **Any change to `PATCH /users/me`'s existing `avatar` URL-string acceptance.** Kept
   exactly as-is, additive only (§A.2).
7. **Fixing the pre-existing `passwordHash`-in-response leak on `PATCH /users/me`**
   (§A.4). Recorded as an observation, not fixed here — it predates this feature and is a
   different endpoint's bug.
8. **A dedicated rate limit on the new `GET /storage/local/...` route**, or a CDN/reverse
   proxy in front of it. Noted as a deferrable hardening item (§J.6), not built now.

---

## P. Test strategy contract (for Tester, matching the `accept-invitation` pattern)

**Unit tests — `LocalDiskStorageProvider`, against a real temp directory (not mocked
`fs`):**
- `upload()` writes a file whose name matches the `<uuid>.<ext>` pattern, under
  `<tempRoot>/avatars/`; returned `url`'s pathname matches
  `/api/v1/storage/local/avatars/<same filename>`; returned `key` equals
  `avatars/<same filename>`.
- `upload()` with each of the 3 allowed mime types produces the correct extension.
- Simulated write failure (e.g. point `uploadRoot` at a path the test can make
  unwritable, or stub the fs write call to reject) → `upload()` rejects, and no file is
  left behind in the temp directory afterward (assert directory listing).
- `delete()` on an existing key actually removes the file from disk.
- `delete()` on an already-missing key does not throw (idempotency).
- `extractKey()` returns the correct key for a URL this provider just produced.
- `extractKey()` returns `null` for: an arbitrary external URL (e.g.
  `https://example.com/pic.jpg`), a URL with the right pathname prefix but an
  invalid filename segment, and (the LAN-IP-drift case, §F) the **same pathname** served
  from a *different* host/port than the provider's currently-configured
  `publicBaseUrl` — must still return the key, not `null`.

**Integration tests — real HTTP calls against a real running API + real local filesystem
(per this project's standing verification standard, not mocks):**
- `POST /users/me/avatar` with a real small JPEG/PNG/WebP fixture file → `200`, response
  `avatar` URL is independently fetchable via a plain `GET` (no auth header) and returns
  the same bytes; `users` row's `avatar` column updated; an `audit_logs` row exists with
  `action = 'USER_PROFILE_UPDATE'`.
- Upload a second avatar for the same user → the first file is confirmed **gone from
  disk** afterward (BA AC2 — checked via filesystem, not just the DB row, per BA's own
  explicit instruction).
- `DELETE /users/me/avatar` after an upload → `200 { avatar: null }`; the file is
  confirmed gone from disk; a second `DELETE` call (already null) → `200 { avatar: null }`
  again, no error.
- A user whose `avatar` was set via the legacy `PATCH /users/me` free-text-URL path, then
  uploads a real avatar → the legacy URL is **never** targeted for deletion (assert no
  delete/unlink attempt against it — this needs the legacy URL to point at something
  observable, e.g. a spy on `LocalDiskStorageProvider.delete`, since there is no real file
  at that URL to check for absence).

**Security tests (explicit per BA + this doc's §J):**
- Path traversal: attempt `GET /storage/local/avatars/..%2f..%2f..%2fetc%2fpasswd` (and
  un-encoded variants) → `404`, never a file outside `avatars/`.
- Oversized file (>5MB, real bytes, not just a `Content-Length` lie) → `400
  AVATAR_TOO_LARGE`, no file written, no DB change (verify via disk listing before/after).
- Wrong file type via **spoofed `Content-Type` header** — send a `.txt`/`.pdf`'s actual
  bytes with a multipart part whose declared `Content-Type` claims `image/jpeg` → `400
  AVATAR_INVALID_TYPE` (this is the test that actually exercises the magic-byte check,
  §J.2 — the single most important security test for this feature, since a
  declared-header-only implementation would incorrectly pass it).
- No file selected, direct malformed API call (bypassing the UI) → `400
  VALIDATION_ERROR`, never interpreted as "clear the avatar" (UC-05 AC2).
- Simulated storage-write failure (e.g. temporarily point the configured upload root at a
  read-only location) → `500 STORAGE_WRITE_FAILED`; `user.avatar` unchanged; previous
  avatar file (if any) still present and still fetchable afterward (UC-04 AC1/AC2).
- Own-user scoping: a second authenticated user's token cannot affect the first user's
  avatar via any route in §G (there is no `:id` param to attempt to spoof — the test
  documents this structurally, same as `accept-invitation`'s equivalent check for
  `PATCH /users/me`).

---

## Q. Open items / discrepancies for the Owner

1. **The `useFactory` config-driven binding (§C, §D1) is this design's own addition, not a
   literal copy of `LeadRoutingPort`/`PriceIngestionPort`'s existing code** — flagged
   explicitly per the task's own instruction, since neither precedent's actual module file
   demonstrates a config-switched binding (both are hardcoded `useClass`). The DI-token/
   interface/single-caller-dependency shape is otherwise identical. No Owner decision is
   actually required here — this is disclosure, not a blocking question — but it is the one
   place this design goes beyond literally mirroring existing code.
2. **New npm dependency recommended:** `file-type@^16.5.4` (§J.2), needed to make UC-03's
   AC1 (spoofed-`Content-Type` rejection) literally true rather than approximately true.
   Flagged per the standing "no new dependency without disclosure" rule — this is a small
   library, not an external vendor/service, but is still a new supply-chain addition.
3. **Pre-existing `passwordHash`-in-response leak on `PATCH /users/me`** (§A.4) — found
   incidentally while designing this feature's own response shapes. Recorded as an
   observation for the Owner to route to a future fix; not this feature's bug, not fixed
   here.
4. No other genuine open product/vendor/API/DB decision gap was found. Every technical
   default this document relies on (max file size, allowed types, no-resize, old-file
   deletion rule) is BA's, not invented here; this document only gives them a concrete
   implementation shape, per BA's own explicit delegation (BA Technical Default #5).

---

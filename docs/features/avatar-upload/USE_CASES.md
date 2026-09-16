# Feature: Tải lên ảnh đại diện (Avatar Upload / Object Storage)

**Feature slug:** `avatar-upload`
**Author:** `chonai-ba` subagent
**Date:** 2026-09-13
**Status:** Proposal — documentation only, no code changed by this agent.

**Trigger:** `MASTER_PRODUCT_GAP_AUDIT.md` G3 ("Object Storage / file upload entirely
unbuilt" — P2 Medium, "None — codeable now", recommended order 2). This is the first BA
pass on this feature.

## Sources read before writing this doc

- `docs/AGENTIC_PROCESS.md`, `workthrough.md` (full history — `accept-invitation` and
  `home-guest-content` entries reused for structure/format/terminology conventions:
  numbered use cases, "Confirmed facts from code," explicit out-of-scope list,
  technical-defaults-labeled-as-such pattern, stop-and-ask handling of genuine open
  questions).
- `docs/features/accept-invitation/USE_CASES.md` and `docs/features/home-guest-content/USE_CASES.md`
  (conventions only — neither is otherwise related to this feature).
- `MASTER_PRODUCT_GAP_AUDIT.md` §7 ("Object storage: Confirmed absent, explicitly"), §12
  (G3 row), and every other "Object Storage" mention in that file (re-confirmed: no
  canonical screen/field beyond the avatar comment ever called for file upload; three
  separate turns of that audit each re-confirmed the same absence).
- `docs/CHONAI_CODING_PACK/04_ENGINEERING/FINAL_AI_CODING_HANDOFF.md` §6a
  ("Infrastructure Provisioning vs Application Implementation" — the `Object Storage` row:
  *"StorageService, upload/download/presigned-URL logic"* is Coding-Agent-written
  application code; *"bucket, IAM, lifecycle, network"* is DevOps-provisioned
  infrastructure, not needed for a local-disk implementation).
- `IMPLEMENTATION_PLAN.md` §22 (original environment-strategy table: "Object storage:
  S3-compatible, exact vendor not yet specified") and §34 (Definition of Done: "object
  storage works" listed only as a generic, non-specific line — confirms the audit's
  finding that no canonical doc ever named avatar-upload's exact behavior beyond this).
- `docs/CHONAI_CODING_PACK/04_ENGINEERING/OPEN_ISSUES.md` C3 (✅ APPROVED: `PATCH
  /users/me`, fields limited to `displayName`, `avatar`; Mobile Profile screen's route
  fixed to `/settings/profile`).
- `docs/DECISIONS.md` D9–D11 (the project's established pattern for documenting
  Appendix-F-delegated technical defaults, env-driven config, vs. genuine product
  decisions — the same pattern this document follows for file-size/MIME/thumbnailing/
  old-file-deletion defaults below).
- Code read directly (current state, not assumed):
  `apps/api/src/users/dto/update-me.dto.ts`, `apps/api/src/users/users.controller.ts`,
  `apps/api/src/users/users.service.ts`, `apps/api/src/database/entities/user.entity.ts`,
  `apps/web/app/settings/profile/page.tsx`, `apps/admin/app/settings/page.tsx`,
  `apps/web/components/MemberRow.tsx`, `apps/mobile/lib/screens/profile_screen.dart`,
  `apps/mobile/lib/screens/toi_screen.dart`, `apps/api/src/business/lead-routing.port.ts`
  (existing swappable-port pattern, for terminology consistency only — this feature does
  not touch Business), `apps/api/package.json` (confirms no multer/busboy/sharp dependency
  exists yet; `uuid` is already a dependency, usable for generated filenames).
- **Not read/touched:** `docs/design.md` (a different feature's draft, stale/unrelated —
  per this task's explicit instruction), anything under `apps/` was only read, never
  modified.

---

## Confirmed facts from code (not assumptions)

1. **`avatar` is a free-text URL string today, nothing more.** `UpdateMeDto.avatar`
   (`apps/api/src/users/dto/update-me.dto.ts:15-19`) is `@IsOptional() @IsUrl() avatar?:
   string | null`, with a self-documenting comment: *"Free-text URL, per the design (a
   simple avatar-image reference) — no object-storage upload flow exists in this project,
   so this is a URL string, not a file field."* The DB column (`user.entity.ts:25`) is
   `avatar!: string | null` — a plain nullable varchar/text column, no file metadata
   (size, mime, storage key) anywhere.
2. **`PATCH /users/me`** (`users.controller.ts`) is guarded by `JwtAuthGuard` +
   `MutationRateLimitGuard`; the target is always the caller's own `sub` via
   `@CurrentUser()` — there is no `:id` param, so own-user scoping is structural, not a
   separate check (same pattern C3's own comment documents, and the same pattern
   `accept-invitation`'s SA step already relied on for `GET /auth/me`).
3. **`UsersService.updateMe`** already calls `AuditService.record({..., action:
   "USER_PROFILE_UPDATE", resourceType: "user", resourceId: userId, metadata: {
   fieldsChanged: Object.keys(dto) }})` on every displayName/avatar text change — unlike
   `acceptInvitation` in the `accept-invitation` feature, this mutation is **already**
   audited today. Any new avatar-upload mutation should follow this exact same
   already-established pattern (see NFR below), not invent a new one.
4. **No upload UI exists anywhere.** `apps/web/app/settings/profile/page.tsx` (the
   canonical Profile screen, route `/settings/profile` per OPEN_ISSUES C3) renders an
   80px circle showing only the user's initials — no `<img>`, no file input, no avatar
   preview. Its own comment states: *"No avatar-upload flow exists in this project ... the
   avatar circle shows initials only, same documented deviation as Mobile's Profile
   screen."* `apps/mobile/lib/screens/profile_screen.dart` shows the identical pattern (a
   40px-radius `CircleAvatar` with initials only), with an almost word-for-word comment
   confirming the API already accepts an `avatar` URL string even though no UI exposes it.
   `apps/mobile/lib/screens/toi_screen.dart` (the bottom-nav "Tôi" tab header) shows a
   28px-radius initials-only `CircleAvatar` too, read-only, not an edit surface.
5. **`apps/web/components/MemberRow.tsx`** (the family member list) does not render any
   avatar image or initials circle for other members at all — only `displayName`/`phone`/
   `role` text. So this feature does not need to propagate a new avatar image into any
   other existing screen; the only editable-avatar surface today is each user's own
   Profile screen.
6. **Admin (`apps/admin/app/settings/page.tsx`) has no avatar field to attach an upload
   to.** Its "avatar" is a hardcoded static "A" circle plus a `role` string read from
   `getCurrentAdminRole()` (a client-side JWT-role read, not a `GET /auth/me`-shaped call
   per that file's own comment) — there is no persisted Admin-user record with an `avatar`
   column anywhere (confirmed: only `user.entity.ts` has an `avatar` column in the whole
   `database/entities` directory). Admin is out of scope this round for a structural
   reason, not a product-decision one — see §Out of scope.
7. **No canonical doc ever specified avatar-upload's exact behavior.**
   `CHONAI_API_DB_CONTRACT.md` has zero mentions of "avatar" anywhere — the field was
   added later, purely via OPEN_ISSUES C3 (Slice 05), not part of the original approved
   API/DB contract. This means there is no existing canonical spec this document could
   contradict; everything below is this agent's own analysis plus the Owner's explicit
   architecture directive (see next point), not a reinterpretation of a locked decision.
8. **The original plan already named S3-compatible object storage as the eventual
   target** (`IMPLEMENTATION_PLAN.md` §22/§34), but the actual cloud vendor was never
   named and remains a separate, explicitly unresolved business decision
   (`MASTER_PRODUCT_GAP_AUDIT.md` G8). The Owner's local-disk-now/S3-later directive for
   this feature (see next section) is **not a conflict** with that original plan — it is a
   sequencing decision consistent with `FINAL_AI_CODING_HANDOFF.md` §6a's own
   application-vs-infrastructure split (the `StorageService` code is written now; the
   bucket/IAM/vendor is a separate, later, DevOps-gated step) and with this project's
   established pattern of swappable ports for undecided external dependencies
   (`LeadRoutingPort`, `PriceIngestionPort` — both real precedents already in
   `apps/api/src/business` and `apps/api/src/shopping-catalog`).

---

## Owner's architecture directive (locked, restated here for SA — not re-litigated)

Per this task's brief: a pluggable `StorageProvider`-style interface/port, with a
`LocalDiskStorageProvider` implementation built and tested this round, and room left for
a later `S3StorageProvider` (not built now) selected via a config toggle (e.g.
`STORAGE_DRIVER=local` | `STORAGE_DRIVER=s3`). This is a **non-functional requirement**
of this feature (see NFR section) and the primary input SA needs for `ARCHITECTURE.md` —
this BA document specifies *what* the feature must do from the user's point of view and
*that* it must be provider-swappable; the exact interface shape, DI wiring, and module
structure are SA's job, the same division of labor already used for `LeadRoutingPort`/
`PriceIngestionPort`.

---

## Feature summary

Any authenticated CHỌNAI user can replace the initials-only circle on their own Profile
screen with a real picture: pick an image file, upload it, and have their account's
`avatar` field updated to point at the stored file so it renders wherever the app already
displays the avatar (today: only the user's own Profile screen, per Confirmed Fact 5).
Storage happens through a swappable abstraction — local disk today, S3-compatible later
— so the eventual cloud-storage move (already named as the long-term intent in the
original plan, Confirmed Fact 8) needs a config change and a new provider class, not a
feature rewrite.

---

## Actors

- **Authenticated User** (any existing role — Family Owner/Admin/Member; this feature is
  identity-level, not family-scoped, and behaves identically regardless of family role).
  No new actor is introduced.
- **Admin (portal) users are explicitly out of scope** — see Confirmed Fact 6. No new
  actor named for them.

---

## Scope

**In scope this round:**
- Upload/replace the authenticated user's own avatar image from the existing Web Profile
  screen (`/settings/profile`).
- Server-side storage of the uploaded file via a swappable `StorageProvider` abstraction,
  local-disk implementation only, this round.
- Updating `user.avatar` to reference the newly stored file once upload succeeds.
- Removing/reverting to initials (clearing the avatar), including deleting the
  previously-stored local file — see UC-AVATARUPLOAD-06 and the technical defaults below.
- The four exception flows named in the task brief: file too large, wrong file type,
  upload failure (disk/write error), no file selected.

**Not in scope this round:** see §Explicit out of scope.

---

## Use cases

### UC-AVATARUPLOAD-01 — User uploads a new avatar image

- **Actor:** Authenticated User.
- **Preconditions:** User is signed in and viewing their own Profile screen
  (`/settings/profile`); the screen currently shows their initials (no avatar set) or an
  existing avatar image.
- **Main flow:**
  1. User selects "Đổi ảnh đại diện" (or equivalent affordance placed at the existing
     initials circle — exact placement/label is UI/UX's Step 2 job) and picks an image
     file from their device.
  2. Client validates the file's size and MIME type against the technical defaults below
     *before* uploading, for fast feedback (does not replace server-side validation,
     which is authoritative).
  3. Client uploads the file to the server (multipart upload) against the authenticated
     user's own identity — no `:id`/`:userId` param, same own-user-only structural
     pattern as the existing `PATCH /users/me` (Confirmed Fact 2).
  4. Server validates the file server-side (size, MIME/type) again — never trusts the
     client-side check alone.
  5. Server stores the file via the active `StorageProvider` (local disk this round).
  6. Server updates `user.avatar` to the stored file's resulting URL/path and persists it,
     following the exact same audit pattern `UsersService.updateMe` already uses
     (Confirmed Fact 3) — an `AuditService.record(...)` call with an action name
     consistent with the existing `USER_PROFILE_UPDATE` convention.
  7. If a previous avatar file existed **and it was one this system stored** (see the
     old-file-deletion technical default below), the server deletes that old file after
     the new one is successfully stored and the DB row updated — never before, to avoid a
     window where the user has no valid avatar file if storage fails.
  8. Client receives the updated avatar URL and immediately re-renders the Profile
     screen's circle with the new image, replacing the initials/previous image.
- **Postconditions:** `user.avatar` points at the newly uploaded file; the old file (if
  any, and if system-owned) no longer exists on disk; an audit record exists for the
  change.
- **Acceptance criteria:**
  - AC1: A valid image file (within size/MIME limits) uploaded via the Profile screen
    results in `user.avatar` being updated and the new image rendering on next load
    without a manual page refresh.
  - AC2: The old locally-stored file (if the previous avatar was uploaded through this
    same feature) is deleted from disk after the new file is confirmed stored and the DB
    updated — verified by checking the filesystem, not just the DB row.
  - AC3: The upload request is authenticated (`JwtAuthGuard` or equivalent) and always
    targets the caller's own account — never accepts a target-user parameter.
  - AC4: An audit log entry exists for the change, following the existing
    `USER_PROFILE_UPDATE`-style pattern.
  - AC5: The feature works identically regardless of the user's family role (Owner/
    Admin/Member) — no family-scoping logic applies to this endpoint.

### UC-AVATARUPLOAD-02 — Exception: file too large

- **Actor:** Authenticated User.
- **Preconditions:** User selects a file exceeding the max-file-size default (see
  technical defaults).
- **Main flow / exception:**
  1. Client-side check (if the file size is already known before upload) shows an
     immediate Vietnamese error and does not start the upload; OR the server rejects an
     oversized upload with a distinguishable error if the client check is bypassed
     (direct API call, browser quirk, etc.).
  2. `user.avatar` and any previously stored file are left completely unchanged — a
     rejected upload must never partially write a file or update the DB.
- **Postconditions:** No change to `user.avatar`, no orphaned partial file on disk.
- **Acceptance criteria:**
  - AC1: A file exceeding the max size is rejected both client-side (fast path) and
    server-side (authoritative path) — tested by bypassing the client check.
  - AC2: The error message is Vietnamese and distinguishable from the wrong-file-type
    error (UC-AVATARUPLOAD-03) — the user must be able to tell *why* it failed.
  - AC3: No partial/temp file is left on disk after a rejected oversized upload.

### UC-AVATARUPLOAD-03 — Exception: wrong file type

- **Actor:** Authenticated User.
- **Preconditions:** User selects a file whose MIME type/extension is not in the allowed
  set (see technical defaults) — e.g. a `.pdf`, `.svg`, `.gif`, or a renamed non-image
  file.
- **Main flow / exception:**
  1. Client-side check (via `<input accept="...">` and/or a MIME check) discourages
     selection of a disallowed file; server-side validation is authoritative regardless
     (never trust the `Content-Type` header or file extension alone — sniff actual file
     content server-side, since both are trivially spoofable).
  2. Rejected with a distinguishable Vietnamese error; `user.avatar` unchanged.
- **Postconditions:** No change to `user.avatar`, no file stored.
- **Acceptance criteria:**
  - AC1: A non-allowed file type is rejected server-side even if it arrives with a
    spoofed `Content-Type` header claiming an allowed type (server sniffs actual content,
    does not trust the header/extension alone).
  - AC2: The error message is Vietnamese, distinguishable from the too-large error.

### UC-AVATARUPLOAD-04 — Exception: upload/storage failure (disk full, write error)

- **Actor:** Authenticated User.
- **Preconditions:** File passes size/type validation, but the storage write itself fails
  (disk full, permission error, unexpected I/O exception on the local-disk provider).
- **Main flow / exception:**
  1. Server catches the storage-layer failure and returns a generic-but-honest server
     error to the client (Vietnamese copy, e.g. "Không thể lưu ảnh, vui lòng thử lại
     sau.") — never a raw stack trace or filesystem path.
  2. `user.avatar` is **not** updated — a storage failure must never leave the DB
     pointing at a file that doesn't exist.
  3. If a previous avatar existed, it is **not** deleted (the old-file-deletion step,
     UC-AVATARUPLOAD-01 step 7, only runs after the *new* file is confirmed stored) — the
     user keeps their previous working avatar rather than ending up with neither.
- **Postconditions:** `user.avatar` unchanged; no orphaned/partial new file; previous
  avatar (if any) still intact and still displayed.
- **Acceptance criteria:**
  - AC1: A simulated storage-write failure leaves `user.avatar` at its pre-upload value.
  - AC2: A simulated storage-write failure never deletes the previous avatar file.
  - AC3: The error surfaced to the user is a generic, non-leaking Vietnamese message —
    never exposes internal file paths or stack traces (consistent with this project's
    existing `HttpExceptionFilter` error-shape convention).

### UC-AVATARUPLOAD-05 — Exception: no file selected

- **Actor:** Authenticated User.
- **Preconditions:** User opens the upload affordance but does not pick a file (cancels
  the file picker, or submits with an empty selection).
- **Main flow / exception:**
  1. Client never fires an upload request — the "upload" action is a no-op until a file
     is actually chosen (same category of guard as a disabled submit button on an empty
     form elsewhere in this app).
  2. If a request with no file attached somehow reaches the server (e.g. a malformed
     direct API call), the server rejects it with a validation error (`400`) — it must
     never be interpreted as "clear the avatar" (that is UC-AVATARUPLOAD-06's own,
     explicit action, not an accidental side effect of an empty upload).
- **Postconditions:** No change to `user.avatar`.
- **Acceptance criteria:**
  - AC1: The client cannot trigger an upload request with zero files selected through
    normal UI interaction.
  - AC2: A server request with no file part is rejected with a `400`-class validation
    error, distinguishable from "clear my avatar."

### UC-AVATARUPLOAD-06 — User removes their avatar (revert to initials)

- **Actor:** Authenticated User.
- **Preconditions:** User currently has an avatar set (via this feature or, for a
  pre-existing account, via the old free-text-URL path).
- **Main flow:**
  1. User explicitly chooses a "remove avatar"/"xóa ảnh đại diện" action (distinct from
     simply not selecting a new file — see UC-AVATARUPLOAD-05).
  2. Server sets `user.avatar` to `null` (the existing `UpdateMeDto`/`updateMe` pattern
     already supports this — Confirmed Fact 1/3 — this feature reuses it, extended with
     the file-deletion step below rather than replacing it).
  3. If the avatar being removed was a file this system stored, the server deletes that
     file from disk after the DB update succeeds. If it was a legacy free-text URL this
     system never stored (see the technical default below), no delete attempt is made —
     only the DB field is cleared.
  4. Client immediately reverts the Profile screen's circle to showing initials again.
- **Postconditions:** `user.avatar` is `null`; any system-stored file for that user is
  deleted; the UI shows initials.
- **Acceptance criteria:**
  - AC1: After removal, `user.avatar` is `null` and the UI shows initials without a
    manual refresh.
  - AC2: If the removed avatar was a system-stored local file, that file no longer exists
    on disk afterward.
  - AC3: If the removed avatar was a legacy externally-set URL (not stored by this
    system), removal only clears the DB field — the server never attempts to delete a
    path/URL it did not itself create (see technical default below).

---

## Technical defaults (this agent's own reasonable defaults, per Appendix F delegation — not product decisions, stated explicitly rather than silently assumed)

1. **Max file size: 5 MB per upload.** A plain, simplest-possible technical default for a
   profile-picture use case (same delegation pattern as D9's calendar-reminder default or
   D10's cache TTL) — generous enough for a phone-camera photo, small enough to keep local
   disk usage and upload latency reasonable. Enforced both client-side (fast feedback) and
   server-side (authoritative).
2. **Allowed types: JPEG, PNG, WebP** (`image/jpeg`, `image/png`, `image/webp`;
   extensions `.jpg`/`.jpeg`/`.png`/`.webp`). Covers the overwhelming majority of
   phone/camera/screenshot output without allowing formats with their own security
   surface for a server that will re-serve them raw (no SVG — script-injection risk in
   inline SVG; no GIF/animated formats — unnecessary for a static avatar). Server-side
   validation sniffs actual file content/magic bytes, not just the declared
   `Content-Type` header or filename extension (both are trivially spoofable).
3. **Resizing/thumbnailing: NOT in scope this round.** The uploaded file is stored and
   served as-is (subject to the size cap above, which already bounds worst-case
   dimensions/file weight for a profile picture). Flagged as a possible future
   enhancement (server-side resize/thumbnail generation, e.g. via `sharp`, is a natural
   follow-up once this feature's core plumbing exists) — kept out of scope now to keep
   this feature minimal, per the task's own guidance.
4. **Old-file deletion: delete the previous local file when a new avatar is uploaded, or
   when the avatar is explicitly removed** — a real operational concern specific to
   "store on local disk now" (Confirmed Fact 8's own reasoning): with no lifecycle/
   expiration policy on a raw local directory, every replaced avatar that is never
   cleaned up is unbounded disk growth over the product's lifetime. The delete only ever
   targets a file this system itself wrote (recognizable by its own generated storage
   key/path shape, e.g. under a dedicated `avatars/` directory with a generated filename
   — exact shape is SA's call) — never an arbitrary externally-supplied URL a user might
   theoretically have set via a direct API call under the old free-text-URL contract
   (Confirmed Fact 1), since this system has no authority or ability to delete a resource
   it did not create. Deletion always happens *after* the new file is confirmed stored and
   the DB row updated (UC-AVATARUPLOAD-01 step 7 / UC-AVATARUPLOAD-04 AC2) — never before,
   so a storage failure can never leave a user with no working avatar at all.
5. **Storage path/URL shape, exact multipart field name, and route naming** are left to
   SA/Backend (`ARCHITECTURE.md`) — this document specifies required behavior, not a wire
   contract.

---

## Non-functional requirements

- **Provider-swappable storage (hard requirement, Owner directive — not a technical
  default, restated from the "Owner's architecture directive" section above):** the
  implementation must not hardcode "write to local disk" as the only possible code path.
  A `StorageProvider`-style interface/port must exist, with a `LocalDiskStorageProvider`
  as the only implementation built and tested this round, selected via configuration
  (e.g. an env var such as `STORAGE_DRIVER=local`), leaving room for a later
  `S3StorageProvider` implementation to be dropped in without changing any code that
  calls the port — the same pattern already proven in this codebase by
  `LeadRoutingPort`/`PriceIngestionPort`. **Acceptance criterion for this NFR:** the
  feature's business logic (controller/service) must depend only on the `StorageProvider`
  interface, never directly on Node's `fs` module or any local-disk-specific API — SA/
  Backend must be able to point to the exact seam where a second provider would plug in.
- **Own-user authorization only:** identical to the existing `PATCH /users/me` pattern
  (Confirmed Fact 2) — no `:id`/`:userId` param exists anywhere in this feature's
  endpoint(s); the target is always the JWT's own subject.
- **Audit logging:** every avatar change (upload, or explicit removal) must produce an
  `AuditService.record(...)` entry, following the exact pattern `UsersService.updateMe`
  already establishes (Confirmed Fact 3) — this is a direct extension of an
  already-implemented convention, not a new requirement being invented for this feature.
- **Rate limiting:** reuse the existing, already-applied `MutationRateLimitGuard` (D10:
  60 mutations/60s per authenticated user) — no new, feature-specific rate limit is
  proposed; an avatar upload is an ordinary authenticated mutation, not a
  cost-sensitive/high-abuse-risk action like the AI Gateway's own stricter limit (D11).
- **Vietnamese-only UI copy:** every new string (button labels, all four exception
  messages, the "remove avatar" action) must be Vietnamese, per the project's closed
  VI/EN Gate — zero exceptions found or requested for this feature.
- **No family-scoping/isolation logic applies:** avatar is a user-identity attribute, not
  a family-scoped resource — this feature introduces no new family-isolation surface to
  test (unlike Tasks/Calendar/Checklists/Shopping).
- **No secret/credential handling this round:** a `LocalDiskStorageProvider` needs no
  credentials at all; this NFR is stated now only so that whenever an `S3StorageProvider`
  is eventually added, its credentials follow the existing "environment-variable
  references only, secret manager provisions the actual value" convention
  (`FINAL_AI_CODING_HANDOFF.md` §6a's `Secrets` row) — not built or wired this round.

---

## Explicit out of scope (this round)

1. **Banner / marketing-image upload.** The Owner has mentioned a "banner" concept in
   passing, but it has never been specified as a real, scoped feature anywhere in the
   canonical docs or `workthrough.md` — per the standing stop-and-ask rule, this document
   does **not** design, name a screen for, or otherwise scope a banner feature. **Recorded
   here explicitly so the reason for the generic `StorageProvider` design isn't lost:** if
   the Owner ever specifies a banner (or any other) image-upload feature later, it should
   be built to **reuse this same storage abstraction** (the `StorageProvider` port and its
   `LocalDiskStorageProvider`/future `S3StorageProvider` implementations), not require a
   second, parallel storage system — this is precisely why the abstraction is being
   designed generically (any-image-file-in, URL-out) rather than avatar-specific
   (e.g. no avatar-only validation baked into the port interface itself; SA should keep
   file-size/MIME-type policy as a caller-supplied concern, not hardcoded inside the
   provider).
2. **Resizing/thumbnailing** — see technical default 3 above; flagged as a future
   enhancement, not built this round.
3. **Admin (portal) avatar.** No persisted Admin-user record has an `avatar` field today
   (Confirmed Fact 6) — adding one would be new schema/product scope for a different
   actor entirely, not a small extension of this feature. Not addressed here.
4. **Mobile (Flutter) upload UI.** This agent's own reasonable default, stated explicitly
   rather than silently assumed (same basis `home-guest-content` used for its own
   Web-only-this-round call): Web (`/settings/profile`) is the only client UI built this
   round. The server-side upload endpoint and `StorageProvider` abstraction are
   platform-agnostic by design, so a Mobile parity pass (adding the equivalent picker/
   upload flow to `profile_screen.dart`, using Flutter's own image-picker tooling) can
   follow later as its own pass through this same pipeline, calling the same backend
   contract, with no backend rework required. If the Owner wants Mobile in this same
   round instead, that is a straightforward scope expansion, not a redesign — flagged as
   the one open item below.
5. **`S3StorageProvider` implementation.** Per the Owner's explicit directive, only the
   seam (interface) is designed for it this round; no real S3-compatible implementation
   is built, and no cloud vendor is selected (that remains `MASTER_PRODUCT_GAP_AUDIT.md`
   G8's separate, unresolved business decision).
6. **Propagating the avatar image into other screens** (e.g. `MemberRow`, notifications,
   any header/nav avatar beyond the Mobile "Tôi" tab's own existing initials treatment) —
   per Confirmed Fact 5, no other screen currently renders any user's avatar image at all
   (only initials), so there is nothing existing to update; adding avatar images to those
   surfaces would be a separate, additive UI-only enhancement, not part of this feature's
   "upload and store" scope.
7. **Changing the existing `PATCH /users/me` contract.** This feature adds a new
   upload-capable surface; it does not require removing or changing `UpdateMeDto.avatar`'s
   existing ability to accept/clear a free-text URL directly (kept as-is for backward
   compatibility and for any future non-file avatar-setting need) — SA should treat this
   as an additive endpoint, not a replacement, unless SA finds a concrete reason
   otherwise.

---

## Open questions for the Owner

Deliberately minimal — most of this feature is technical-default territory (Appendix F),
not a product decision, per the task's own framing.

1. **Mobile parity timing** (§Out of scope item 4): build the Web upload UI only this
   round (this agent's recommended default, consistent with the `home-guest-content`
   precedent), or include the equivalent Flutter Mobile picker/upload flow in the same
   round? Non-blocking either way — the backend contract is designed to support both
   without rework.

No other genuine product/vendor/API/DB decision gap was found — the cloud-storage-vendor
question (G8) is explicitly out of this feature's scope by the Owner's own directive (that
is exactly what the `StorageProvider` seam defers), not an open item of this document.

---

**Status:** Documentation only, zero code changed, `docs/design.md` not opened or
touched, nothing under `apps/` modified. Per this task's explicit instruction, not
proceeding to or coordinating with UI/UX/SA/Backend/Frontend/Tester — that remains the
orchestrating session's call with the Owner.

# Engineering Decisions Log

Records tooling/version choices delegated to the coding agent per `IMPLEMENTATION_PLAN.md` §4/§10 and `FINAL_AI_CODING_HANDOFF.md` Appendix F ("what the AI Coding Agent IS allowed to decide"). Nothing here changes product behavior, API/DB contracts, design tokens, or RBAC — those remain exactly as specified in `docs/CHONAI_CODING_PACK/`. This file lives outside `CHONAI_CODING_PACK/` so that package stays an untouched reference.

**Post-acceptance security hardening (2026-08-16):** see `../SLICE_01_SECURITY_HARDENING_REPORT.md` for the OTP-logging removal, OTP rate-limiting technical defaults, and Helmet/CORS decisions made after the Slice 01 acceptance audit. Summarized there, not duplicated here.

## Environment inventory (2026-08-15, this machine)
- Node.js **v24.15.0**, npm **11.12.1** — already installed, used as-is.
- Docker Desktop **4.86.0** (Engine 29.7.2, Compose plugin v5.3.1) — installed this session, WSL2 backend.
- PostgreSQL **16** — already installed natively as a Windows service (`postgresql-x64-16`), running. Used directly for local dev instead of a Dockerized Postgres (see below).
- Redis — no native Windows build exists; run via Docker Compose (`redis:7-alpine`).
- Flutter/Android SDK — not installed as of this decision; Mobile (Slice 01) implementation is tracked separately, gated on that install.

## D1. Package manager: npm
No pnpm/yarn installed on this machine; npm ships with Node.js. Using npm avoids an unnecessary extra install. `npm workspaces` (native to npm ≥7, available in 11.12.1) is used for the monorepo instead of a separate tool like Turborepo/Nx, keeping the dependency surface minimal for Slice 01's scope.

## D2. Backend framework/runtime versions
NestJS (latest stable at scaffold time) on Node.js v24.15.0, TypeScript. No version pin beyond "latest stable of each" is asserted here since none was specified upstream; `package.json` lockfiles are the source of truth for exact resolved versions going forward.

## D3. Database driver/ORM: TypeORM
Chosen over Prisma because `@nestjs/typeorm` integrates directly with NestJS's dependency-injection/repository pattern, matching the layering already specified in `IMPLEMENTATION_PLAN.md` §11 (Controller → Application/Service → Repository → Infrastructure) without an extra generated-client layer. Migrations are authored as versioned TypeScript migration classes under `apps/api/src/database/migrations/`, run via the TypeORM CLI. This satisfies Appendix F's only constraint ("provided migrations remain versioned and reversible").

## D4. Local PostgreSQL: Docker Compose, per the original plan
This machine already has PostgreSQL 16 running natively as a Windows service, but its `postgres` superuser password is unknown (not set by this session, and this session has no admin rights to reset it or read `pg_hba.conf` to relax auth temporarily). Rather than guess a password or ask the user to go hunting for it, local Postgres runs via `infra/docker-compose.yml` (`postgres:16-alpine`) exactly as `IMPLEMENTATION_PLAN.md` §24 specifies — credentials are set directly in the compose file / `.env`, fully under this repo's control. No deviation from the plan; the native Windows Postgres service is simply left alone and unused by this project.

## D5. Redis and BullMQ: Docker Compose (reference); portable redis-server.exe (this machine)
Redis has no supported native Windows build, so `infra/docker-compose.yml` defines it via `redis:7-alpine`, per plan — this remains the portable, CI-equivalent path for any machine with working Docker and adequate disk space. BullMQ connects to this Redis instance for the `notifications` queue (Slice 01 scope).

**Update after the user freed disk space (see D8):** Docker Desktop still would not start reliably on this machine even after cleanup, so this machine specifically runs Redis via the portable, no-install `tporadowski/redis` Windows build (`E:\tools\redis\redis-server.exe`, v5.0.14.1) instead — started directly as a background process, no service registration, no admin rights needed. **This was actually exercised**: the full producer → BullMQ queue → worker → `notifications` row pipeline was verified live (task-assign and task-complete both produced real, correctly-deduped notification rows). BullMQ logs a compatibility warning recommending Redis ≥6.2.0 (this is 5.0.14.1) but functioned correctly for Slice 01's usage. A machine with a working Docker install should prefer `redis:7-alpine` via Compose instead.

## D4a. Local PostgreSQL — update: standalone cluster via portable binaries (this machine)
D4 above assumed Docker Compose would run; it did not on this machine (Docker Desktop's engine would not start even with disk space freed — repeated `docker info` hangs across clean reinstalls, cause not fully diagnosed, possibly WSL2/virtualization-layer specific to this host). Rather than block all runtime verification on a Docker install that wasn't cooperating, a second, independent PostgreSQL 16 cluster was initialized on `E:\pgdata\chonai` using EnterpriseDB's portable Windows binaries zip (`E:\tools\pg16`) — chosen over the machine's pre-existing native PostgreSQL service because (a) that service's `postgres` password is unknown (D4's original reason) and (b) the native install's own `initdb.exe` turned out to be missing `lib\dict_snowball.dll`, breaking `initdb` even for a fresh cluster; the portable binaries zip includes the complete `lib/` directory. This cluster runs on **port 5433** (not 5432, to avoid colliding with the native service) via `pg_ctl`, with credentials fully controlled by this repo's `.env`. **This was exercised for real**: `initdb`, cluster start, `createdb` for both `chonai_dev`/`chonai_test`, the Slice 01 migration, and the seed script all ran successfully against it. A machine with a working Docker install should prefer `postgres:16-alpine` via Compose instead, per D4.

## D8. Disk-space crisis, resolution, and what it blocked/unblocked
Early in Slice 01, this machine's C: drive dropped to as low as **0.1GB free**, causing Docker Desktop, then Memurai, then even routine process-spawning (a Bash/PowerShell tool EPERM) to fail. The user ran Disk Cleanup (admin-level "Clean up system files") twice, raising C: from ~0.4GB to ~3GB and then, after further tool-driven installs consumed some of that back down, hovering around 1.7–2.2GB for the remainder of the session. All subsequent installs (PostgreSQL portable binaries, Redis portable binary, Flutter SDK, Dart pub cache) were deliberately downloaded/extracted/cached to **E:**, never C:, to avoid re-triggering the crisis. Flutter SDK (`E:\tools\flutter`) and its pub cache (`E:\pub-cache`, via the `PUB_CACHE` env var) were installed this way and used successfully to build the Mobile app for the web target (Android SDK was deliberately *not* installed — see Mobile section of the Slice 01 report for why and what that does/doesn't verify).

## D6. Testing tools
- Backend: Jest (NestJS default) for unit tests; Supertest for API integration tests against the local dev DB; a dedicated test database (`chonai_test`) is used so integration tests never touch `chonai_dev` seed/dev data.
- Frontend (User Web / Admin Web): Jest + React Testing Library for component/unit tests.
- E2E: Playwright, run against the local dev stack where the local environment supports it (per the task's own instruction).

## D7. Disk-space note (this machine only, not a product decision)
This machine's C: drive had very little free space during Slice 01 setup. To avoid worsening that: npm's global cache was redirected to `E:\npm-cache`, and Docker Desktop's WSL2 distro storage was relocated to `E:\wsl-data`. This is a local machine-hygiene note, not a repository or product convention.

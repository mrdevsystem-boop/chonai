# Dependency-Upgrade Pass — Risk Assessment + Wave Plan (G5)

**Feature slug:** `dependency-upgrade`. Maintenance task, not a new user-facing feature —
BA/UI-UX intentionally skipped per orchestrator's call. This is a read-only investigation
document; **no `npm audit fix`, `npm install`, `package.json`, or lockfile change was made
producing this plan.** All commands below were run as `npm audit` / `npm view` / `npm ls`
only.

**Author:** SA pass, 2026-09-13. Confirms/refines `MASTER_PRODUCT_GAP_AUDIT.md` §G5.

---

## 0. Headline correction to the G5 background brief

The dispatch brief said "`apps/web`/`apps/admin`: 6 high each... consistent with no
drift." A fresh `npm audit` this session shows **7 advisories each (6 high + 1
critical)**, not 6 high only — the critical is **`next` itself** (`GHSA-p293-qw3h-jr36`,
unauthenticated RCE on Windows-hosted servers, among 22 other Next.js CVEs bundled under
the same package range). This is a materially worse starting point than the brief assumed
and changes the recommendation for Web/Admin below (still "defer," but now for a
higher-severity reason). Flagging per this project's "don't assume, verify" standard
rather than silently reporting the brief's number back.

The `apps/api` critical (`tar` via `@mapbox/node-pre-gyp` via `bcrypt`) **is confirmed
accurate** — build-time-only, zero runtime exposure, detailed in §1 below.

---

## 1. `apps/api` — exact advisory breakdown (29 total: 1 critical, 9 high, 15 moderate, 4 low)

| Package (top of chain) | Sev | Vulnerable via | Runtime or build-time? | Real fix |
|---|---|---|---|---|
| `tar` (→ `@mapbox/node-pre-gyp` → `bcrypt@5.1.1`, direct dep) | **Critical** | Native-binary build/download step for `bcrypt` | **Build-time only** — `tar`/`node-pre-gyp` run once at `npm install` to fetch bcrypt's prebuilt binary; never imported/executed by the running server | `npm audit`'s own "non-force" claim is **misleading** — no patched `tar` 6.x release exists (latest 6.x is 6.2.1, already installed; the advisories require ≥7.5.21) and `@mapbox/node-pre-gyp@1.0.11` pins `tar: ^6.1.11`, so `npm audit fix` cannot actually satisfy this without also moving `node-pre-gyp`. The real, durable fix is upgrading **`bcrypt` `^5.1.1` → `^6.0.0`**: confirmed via `npm view bcrypt@6.0.0 dependencies` that v6 dropped `@mapbox/node-pre-gyp`/`tar` entirely in favor of `node-gyp-build`+`node-addon-api` (prebuildify). This removes the vulnerable chain at the root instead of patching it. `bcrypt`'s JS API (`hash`/`hashSync`/`compare`/`compareSync`/`genSalt`) is unchanged between 5.x and 6.x — only the native-binding delivery mechanism changed. `engines.node: ">=18"` (repo already runs Node 24 locally) |
| `@nestjs/core` (`<=11.1.17`) + `@nestjs/bull-shared`, `@nestjs/bullmq`, `@nestjs/platform-express`, `@nestjs/testing`, `@nestjs/typeorm` | Moderate | Output-injection issue in `@nestjs/core` itself | **Runtime** (core framework) | Confirmed `@nestjs/core@11.2.3` (last pre-"12"-renumbering release) is *not* in the vulnerable range (`<=11.1.17`) — a Nest **10→11** bump (not all the way to 12) closes this. But `@nestjs/platform-express@11.2.3` bundles **Express 5.2.1** (major jump from the current Express 4 chain) — real breaking-change surface (route-pattern syntax via `path-to-regexp@8`, removed legacy middleware defaults, promise-based error handling). This is a genuine framework migration, not a drop-in patch. |
| `body-parser` (`<1.20.6`), `multer` (`<=2.2.0`) | High/Moderate | Bundled inside `@nestjs/platform-express` | Runtime | Same Nest 10→11 bump above already carries `multer@2.2.0` (patched) and a patched `body-parser`; no separate action needed once platform-express moves |
| `lodash` (`<=4.17.23`) → `@nestjs/config` (`^3.3.0`, direct dep) | High | Config module | Runtime (startup-time env parsing, not request-path) | Confirmed `@nestjs/config@4.0.4` (still Nest-10/11-compatible per its own `peerDependencies: {"@nestjs/common": "^10.0.0 \|\| ^11.0.0"}`) bundles `lodash@4.18.1` (patched). **This is a same-day, no-core-bump fix** — bump `@nestjs/config` `^3.3.0` → `^4.0.4` alone, no Nest 11 migration required. Public API (`ConfigModule.forRoot`, `ConfigService.get`) unchanged 3.x→4.x. |
| `uuid` (`<11.1.1`) → `@nestjs/typeorm`'s nested copy + app's own direct `^10.0.0` dep | Moderate | Buffer bounds check in v3/v5/v6 UUID generation | Runtime, but **confirmed zero application usage** — `grep` for `from ['"]uuid['"]` across `apps/api/src/**` returns **no matches**; every "uuid" hit in a broader grep is `@IsUUID()` (class-validator) or a `uuid` column type, not the npm package. The app does not call the `uuid` package directly. | Bump direct dep `^10.0.0` → `^14.0.2`. Confirmed `uuid@14.0.2` still ships a `require` condition (`dist/cjs/index.js`) — not an ESM-only break like `file-type` (below). Effectively zero blast radius given no direct imports. |
| `ajv`, `glob`, `webpack`, `picomatch` (CLI chain), `tmp`/`inquirer`/`external-editor` → `@nestjs/cli@^10.4.5` (devDependency) | High/Moderate | Nest CLI's own build tooling (schematics, webpack dev builds) | **Build-time only** — `@nestjs/cli` is never imported by the running server; its `peerDependencies` are only `@swc/cli`/`@swc/core` (both optional), **not** `@nestjs/core** — confirmed via `npm view @nestjs/cli@11.0.10 peerDependencies`. It is decoupled from the runtime Nest major version. | Confirmed `@nestjs/cli@11.0.24` (last pre-"12" release) already bundles `glob@13.0.6`, `webpack@5.106.2`, `@angular-devkit/core@19.2.27` — all outside the vulnerable ranges reported (`glob 10.2.0-10.4.5`, `webpack 5.49.0-5.104.0`, `@angular-devkit/core ≤19.2.22`). Bump devDependency `@nestjs/cli` `^10.4.5` → `^11.0.24` (and `@nestjs/schematics` to its matching `^11.x`) — **no runtime code touched, no Express/Nest-core migration needed.** |
| `js-yaml`, `qs`, `picomatch` (test-tool chain: eslint/jest/ts-jest/supertest) | High/Moderate | Dev/test tooling only | Build/test-time only | `npm audit` itself already reports these as **non-force fixable** (i.e., a compatible patched version exists within the current dependents' declared ranges). Safe to include in the `npm audit fix` (non-force) sweep. |
| `file-type` (`13.0.0-21.3.1`, direct dep `^16.5.4`) | Moderate | ASF-parser infinite loop / ZIP-bomb DoS | **Runtime — and security-critical**: this is the exact package `UsersService.uploadAvatar` uses for magic-byte MIME sniffing on avatar uploads (per the avatar-upload feature's UAT, "the single most important security test for this feature") | **NOT safe for this pass.** Confirmed `file-type@22.1.0` is **pure ESM** (`"type": "module"`, no `require` export condition) **and requires `engines.node: ">=22"`**. NestJS's CommonJS build (`ts-loader`/`tsc` → `require()`-based `dist/`) cannot `import` a pure-ESM package without either (a) converting the whole build to ESM output, or (b) using dynamic `await import()` at the call site plus module-resolution changes — a real code change to `UsersService`, not a version-number edit. Combined with the `engines.node >=22` floor (need to confirm the actual deploy target's Node version, not just the local dev machine's), this must be its own reviewed change with the same live magic-byte-spoofing regression test the avatar-upload UAT already ran (`.jpg`-renamed-`.txt` spoof probe) — **do not fold into the same-day dependency sweep.** |

---

## 2. `apps/web` / `apps/admin` — identical dependency graphs, identical breakdown (7 each: 1 critical + 6 high)

Both apps carry the same `next: ^14.2.15`, resolved to **`next@14.2.35`** in both — confirmed
this **is already the newest release on the 14.x line**: `npm view next dist-tags` shows the
maintained `next-14` tag pinned at exactly `14.2.35`, and `npm view next versions` shows no
`14.3.x` beyond abandoned `-canary` prereleases that never shipped stable. **There is no
"newer 14.2.x patch" to move to — the installed version already is the latest patch, and it
is still vulnerable.** Per the task's question in item 2: the fix genuinely requires a major
bump (to 15.x or 16.x), not a same-line patch.

| Package | Sev | Detail | Fix |
|---|---|---|---|
| `next` | **Critical** | 23 advisories bundled under the `next` package range, most seriously `GHSA-p293-qw3h-jr36` (unauthenticated RCE on Windows-hosted servers) and `GHSA-2xp9-vwfh-vxw4` (unauthenticated RCE in Image Optimization API via AVIF) | Requires Next.js 15 or 16 — **real App Router breaking changes**: `cookies()`/`headers()`/`params`/`searchParams` become `Promise`-based in the App Router (Next 15), default `fetch` caching semantics change from cache-by-default to no-cache-by-default, React 19 becomes a peer requirement. This is exactly the class of change flagged in `CLAUDE.md`/`MASTER_PRODUCT_GAP_AUDIT.md` §13 as needing dedicated, non-trivial rework — **not safe to force into this pass.** |
| `postcss` | High | Bundled inside `next`'s build pipeline (XSS in stringify output, source-map path traversal) | Resolved automatically by the Next.js major bump above; no independent action possible while pinned to 14.2.x |
| `glob` (`10.2.0-10.4.5`) → `@next/eslint-plugin-next` → `eslint-config-next@14.2.15` | High | Lint tooling only | `npm audit` flags this fix as **force-only** because it wants to jump `eslint-config-next` straight to `16.3.5` (tied 1:1 to the `next` major); it is real dev-tooling risk-free but is gated behind the same Next major decision |
| `js-yaml`, `picomatch` | High | eslint's own transitive chain | **Confirmed non-force fixable** (`npm audit fix` without `--force` resolves these per the audit output) — independent of the Next.js major decision, safe to take now |

---

## 3. Classification summary

**(a) Safe — `npm audit fix` outright, patch/minor only, no breaking change:**
- `apps/api`: `js-yaml`, `qs` (test-tool transitive chain)
- `apps/web`, `apps/admin`: `js-yaml`, `picomatch` (eslint transitive chain)

**(b) Needs a manual version bump, but confirmed build-time-only or zero-usage — low blast radius:**
- `apps/api`: `bcrypt` `^5.1.1→^6.0.0` (removes `node-pre-gyp`/`tar` entirely; build-time native binding only)
- `apps/api`: `@nestjs/cli` `^10.4.5→^11.0.24` + `@nestjs/schematics` matching (devDependency, no peer on `@nestjs/core`, build-time only)
- `apps/api`: `uuid` `^10.0.0→^14.0.2` (confirmed zero direct imports in `src/`)
- `apps/api`: `@nestjs/config` `^3.3.0→^4.0.4` (runtime, but peer-compatible with current Nest 10 core, API-stable, lodash fixed at the source)

**(c) Needs a real major-version migration with its own regression risk:**
- `apps/api`: `@nestjs/core`/`platform-express`/`typeorm`/`bullmq`/`bull-shared`/`testing` 10→11 — **Express 4→5 breaking change** inside `platform-express`
- `apps/api`: `file-type` `^16.5.4→^22.1.0` — **pure-ESM + Node ≥22 requirement**, touches the security-critical avatar-upload magic-byte check
- `apps/web`/`apps/admin`: `next` 14.2.x→15/16 — **App Router async-API breaking changes**, React 19 bump, cache-semantics change

---

## 4. Ordered wave plan

### Wave 1 — Zero-risk automatic fixes (same session, ~5 min)
**Scope:** `apps/api`, `apps/web`, `apps/admin` — non-force `npm audit fix` only.

```bash
cd apps/api && npm audit fix
cd apps/web && npm audit fix
cd apps/admin && npm audit fix
```

**Expected outcome:**
- `apps/api`: 29 → ~27 advisories (removes `js-yaml`, `qs`; both moderate/high, non-runtime)
- `apps/web`/`apps/admin`: 7 → ~5 advisories each (removes `js-yaml`, `picomatch`; both dev-only)

**Regression-test requirement (do all of these, not just re-run `npm audit`):**
1. `npm run typecheck` + `npm run lint` + `npm run build` (or `nest build`) in each workspace — must stay clean.
2. `apps/api`: full `npm test` suite — expect the same 33 suites / 336 tests passing (per the last full-suite baseline in `workthrough.md`); zero regressions.
3. `apps/web`/`apps/admin`: `next build` succeeds, all existing static routes still listed in the build output.
4. Live smoke check: start the real stack (Postgres/Redis/API/Web/Admin per the established recovery pattern), hit `POST /auth/register`, `GET /auth/me`, one Task CRUD round-trip, and load `/` (Web) and the Admin login screen in a real browser tab — confirm no new console errors, no changed HTTP status codes vs. pre-upgrade baseline.
5. `git diff package-lock.json` review — confirm only the expected packages moved (no incidental unrelated bumps slipped in via range resolution).

### Wave 2 — Confirmed low-blast-radius manual bumps, `apps/api` only (separate small PR, same day or next)
**Scope:** `bcrypt`, `@nestjs/cli`+`@nestjs/schematics`, `uuid`, `@nestjs/config` — four independent edits, can be done as one PR since none touch overlapping code paths, but each should get its own commit for easy `git bisect`/revert.

```bash
# apps/api/package.json edits (manual, not npm audit fix --force):
#   "bcrypt": "^5.1.1"      -> "^6.0.0"
#   "@nestjs/cli": "^10.4.5" -> "^11.0.24"     (devDependency)
#   "@nestjs/schematics": "^10.2.3" -> "^11.0.1" (devDependency, matches @nestjs/cli@11 peer)
#   "uuid": "^10.0.0"       -> "^14.0.2"
#   "@nestjs/config": "^3.3.0" -> "^4.0.4"
npm install   # regenerate lockfile after manual edits
npm audit     # re-check counts
```

**Expected outcome:** critical count 1→0 (tar/bcrypt chain gone), advisory total drops by roughly 12-14 (the entire `@mapbox/node-pre-gyp`/`tar` tree, the entire `ajv`/`glob`/`webpack`/`tmp`/`inquirer`/`@angular-devkit/*` tree under the old CLI, `uuid`, `lodash`). Remaining should be only the `@nestjs/core`-family moderate/high items and `file-type`.

**Regression-test requirement:**
1. `npm run typecheck && npm run lint && nest build` — clean.
2. Full `npm test` suite — 336/336 passing, specifically re-run `auth.service.spec.ts` (uses `bcrypt` directly) and any spec touching `ConfigService`.
3. **Live, not mocked:** register a real user via `POST /auth/register` (exercises `bcrypt.hash` on a freshly-built native binding), then `POST /auth/login` with the same credentials (exercises `bcrypt.compare`) — must succeed. This is the one case where "compiles and unit tests pass" is not sufficient per this project's verification standard, because a `bcrypt` native-binding swap is exactly the kind of change that can pass `tsc`/Jest (mocked or using a stale prebuilt binary) while silently failing at actual native-module load time in a real process.
4. Confirm `nest start` (or `start:dev`) boots cleanly with the new `@nestjs/cli` — CLI build-output shape unchanged (`dist/main.js` present, `nest build` exit code 0).
5. Confirm `ConfigService.get(...)` calls still resolve real `.env` values correctly on boot (smoke: hit any endpoint that depends on config, e.g. DB connection itself succeeding is already proof `TypeOrmModule` read config correctly).
6. `npm audit` recount — confirm the critical is gone and the advisory total matches the expected drop above; do not just trust the tool's own "fixed" language — the live login round-trip in step 3 is the actual proof for `bcrypt`.

### Wave 3 — DEFER, own dedicated pass (NOT part of this dispatch)
**Scope A — `apps/api` NestJS 10→11 core bump** (`@nestjs/core`, `common`, `platform-express`, `typeorm`, `bullmq`, `bull-shared`, `testing`): real Express 4→5 migration inside `platform-express`. Needs a full route/middleware audit (wildcard route patterns, any raw Express middleware registered via `app.use()`, multipart/`multer` config, CORS/helmet interaction with Express 5's changed header/query handling) plus the full live-endpoint regression matrix (similar in spirit to the cross-family-isolation UAT already run for G1), not just `npm test`.

**Scope B — `apps/api` `file-type` `^16→^22`**: pure-ESM + Node≥22 floor, touches the avatar-upload magic-byte security check directly. Must re-run the exact spoofed-`.jpg`/magic-byte probe from the avatar-upload UAT (`AVATAR_INVALID_TYPE` on a renamed plain-text file) as a hard gate before merging, plus confirm the actual deploy/CI Node version meets `>=22` (not just the local dev machine, which happens to run Node 24).

**Scope C — `apps/web` + `apps/admin` Next.js 14→15/16**: App Router `cookies()`/`headers()`/`params`/`searchParams` becoming `Promise`-based is a mechanical-but-pervasive change across every Server Component/Route Handler that reads them — needs a full grep-and-fix pass across both apps, a React 19 compatibility check, and a fetch-caching-semantics review (Next 15 flips default caching off, which can silently change behavior for any un-cached-by-assumption data fetch). Given the Web/Admin critical is a **Windows-hosted-server unauthenticated RCE** and an **AVIF Image-Optimization RCE**, this is higher urgency than the framing in the original G5 line implied — but the fix is still not safe to force into a same-day pass. Recommend flagging to the Owner as "elevated urgency, still needs its own dedicated pass" rather than downgrading the priority.

**Why separate:** all three of these are genuine major-version migrations with real regression surfaces specific to how this codebase uses the package (Express route patterns, ESM/CJS boundary + magic-byte security check, App Router async APIs) — not generic "bump and see." Folding them into Wave 1/2 would hold the safe, already-verified wins (Wave 1/2 above) hostage to a much larger, slower review, exactly the outcome the "don't force a risky change to close a number" discipline in `CLAUDE.md`/`MASTER_PRODUCT_GAP_AUDIT.md` §13 warns against.

---

## 5. Recommendation for next dispatch (Backend)

**Execute now:** Wave 1 (automatic non-force fixes, all three workspaces) + Wave 2
(`apps/api` manual low-blast-radius bumps: `bcrypt`, `@nestjs/cli`/`@nestjs/schematics`,
`uuid`, `@nestjs/config`). Dispatch to Backend as a single scoped task with this document
as the spec; expect `apps/api` to go from 29→~15-17 advisories (critical eliminated,
CLI-chain and config-chain eliminated) and `apps/web`/`apps/admin` from 7→~5 each, with the
regression-test requirements in §4 as the acceptance gate — not `npm audit`'s own report.

**Defer, do not dispatch this round:** Wave 3 in full (NestJS 10→11/Express 5, `file-type`
ESM major, Next.js 14→15/16). Each is a legitimate standalone task with its own
BA-skip-justified-but-SA-scoped architecture note if the Owner wants to schedule it — in
particular, the Next.js migration should probably get a short dedicated `ARCHITECTURE.md`
of its own given the App Router async-API change touches many files, not because it needs
new BA/UI-UX input but because Backend/Frontend will want a concrete file-by-file punch
list rather than open-ended "upgrade Next.js."

## 6. Open question for the Owner

Minimal, as expected for a technical risk-management call — one item genuinely needs an
Owner decision rather than an engineering judgment call:

**Sequencing/urgency of Wave 3 Scope C (Next.js major bump).** The freshly-confirmed
critical severity (unauthenticated RCE, not just "6 high" as the original brief assumed)
is a materially different risk profile than G5's original P2-Medium priority assumed.
Recommend the Owner explicitly re-confirm P2-Medium still stands given this, or bump it
ahead of G6/G7/G9-G12 in the next-work-order list — this is a priority call, not a
technical one, so it is surfaced here rather than decided unilaterally.

---

**Status:** Documentation only. No `package.json`/lockfile touched. No `npm audit fix`,
`npm install`, or build/test run against real code as part of producing this plan (all
verification commands above are prescriptive, for Backend to run in the next dispatch —
not executed by this SA pass). No git add/commit/push.

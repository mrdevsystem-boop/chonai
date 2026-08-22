# CHỌNAI — Production Readiness Review

**Date:** 2026-08-22
**Scope:** Slices 01–09 (Foundation through Integration/Hardening/Ops)
**Baseline commit:** `a2b9af8 feat: complete slice 08` (Slice 09 not yet committed at time of writing)
**Prepared per:** `IMPLEMENTATION_PLAN.md` §34 Definition of Done, §35 Slice 09, and the Owner's Slice 09 Implementation-Approved decisions.

---

## 1. Go/No-Go

```
STAGING    = BLOCKED — cloud provider not yet selected
PRODUCTION = NO-GO
```

This conclusion is unchanged from the expectation stated in the Owner's Slice 09 approval message. Nothing found during Slice 09 changes it — if anything, Slice 09 surfaced two additional real defects (§5) that further support NO-GO until they, too, are confirmed fixed in a reviewed, committed state.

**Why NO-GO, precisely:** not "tests are failing" (they are not — see §2) but a structural one: **no cloud environment exists to deploy to**, no CI has ever executed for real (only authored and locally validated this slice — see §4), no Staging environment has ever been reached, and 4 of the product's PARTIALLY READY domains (Shopping, Deal Radar, Business, AI Memory) can never reach "done" per `IMPLEMENTATION_PLAN.md`'s own Definition of Done (§34) until their named external integration is resolved by someone with the authority to source it — none of which is a testing gap, all of which are pending real-world decisions outside engineering's control.

---

## 2. What is verified

| Area | Evidence |
|---|---|
| Backend unit tests | **245/245 passing** (`apps/api`, Jest) |
| Backend E2E tests | **66/66 passing** in one consolidated run (`app.e2e-spec.ts` 47 + `contract-regression.e2e-spec.ts` 9 + `rbac-matrix.e2e-spec.ts` 10), against real Postgres + Redis, real BullMQ queues, real (mocked-provider) AI Gateway calls |
| Backend lint/typecheck | Clean (`eslint`, `tsc --noEmit`) |
| Web lint/typecheck/build | Clean — `next lint` (newly configured this slice, see §5), `tsc --noEmit`, `next build` (23 routes) |
| Admin lint/typecheck/build | Clean — same, 17 routes |
| Mobile analyze/test/build | Clean — `flutter analyze` (0 issues), `flutter test` (2/2), `flutter build web` |
| Migration rollback drill | Executed live against Local/Dev: reverted Slice 07 + Slice 08 migrations, confirmed tables physically absent via direct `psql` query, re-applied both, re-seeded, full E2E re-run green. A real Postgres limitation was found and documented, not silently worked around (§6) |
| RBAC regression matrix | Dedicated new suite (10 tests): Family OWNER/ADMIN/MEMBER route-level enforcement, Admin PLATFORM_VIEWER/SUPPORT/ADMIN hierarchy, and — critically — structural separation proven both directions (a consumer token rejected by AdminAuthGuard, an Admin token rejected by JwtAuthGuard) |
| Contract regression | Dedicated new suite (9 tests): `LeadRoutingPort`/`PriceIngestionPort` confirmed still bound to their stub classes at the DI level (not just behaviorally), zero outbound `fetch` calls proven via spy, `subscription/upgrade` still 501, `ai-memory/connected-accounts` confirmed to not exist as a route, `connected_retailer_accounts` confirmed absent from the schema via direct query |
| Observability | Real, Prometheus-compatible instrumentation live-verified in Local/Dev: `GET /metrics` (HTTP latency/count, AI call latency/outcome, cache hit/miss, queue depth, queue outcome totals, DB/Redis up, DB active connections, Node process metrics), `GET /health` + `GET /health/ready`, structured JSON access logs correlated by `request_id`. All proven with real traffic (a real login, a real cached read, a real LLM call, a real BullMQ queue state), not just code review — see §7 |
| CI pipeline | Authored (`.github/workflows/ci.yml`) and every step's underlying command executed successfully locally against the exact same commands the workflow runs, including a from-clean `design-tokens` rebuild. The workflow itself has **not** been executed by GitHub Actions (this repo has never been pushed with CI wired up — see §4) |
| Security review | Dependency scan run for all 3 JS workspaces (findings below), `audit_logs` table scanned end-to-end for leaked secrets/tokens/OTP codes (zero matches across the full accumulated table), confirmed no `.env`/credential files tracked in git, confirmed `.gitignore` still covers `.env` |
| Live end-to-end verification | Real browser sessions this slice: family create → 2-step-confirm delete → verified soft-deleted (not hard-deleted) via direct Postgres query → verified excluded from subsequent list reads; Admin login → dashboard → Audit Logs page showing real, live-generated rows including this session's own actions |

## 3. What is NOT verified

- **No real Staging or Production environment has ever existed for this project.** Every verification above ran against Local/Dev only.
- **The CI workflow has never actually executed inside GitHub Actions** — it is authored, YAML-validated, and every step's command was proven to work locally, but a GitHub-hosted-runner execution (with its own OS, its own fresh checkout, its own service-container networking) is not identical to a local run. First real CI run should be treated as a verification step in its own right, not assumed to succeed just because the local equivalent did.
- **No object storage exists anywhere in this project** (§34 Definition-of-Done item "object storage works" is unmet — explicitly out of scope for Slice 09 per Owner Decision 4, tracked as a deferred gap, not silently marked done).
- **Full manual regression of all 77 individual screens was not performed.** Compile-level regression (build/lint/typecheck) covers all 77. Live browser verification this slice covered a representative, targeted subset (family create/delete flow, Admin login/dashboard/audit-logs, a responsive-width spot-check) — chosen specifically to exercise the code changed this slice, not an exhaustive click-through of every screen.
- **Mobile live/interactive browser verification remains the same standing limitation** documented in every report since Slice 05: the Browser pane's intermittent "not displayed, so the page is not compositing frames" error against Flutter-Web output. Not newly attempted or claimed fixed this slice.
- **TLS, secrets-manager, least-privilege service accounts, private-network DB/Redis, and container/dependency scanning inside a real CI run** — all §28 Security items that are meaningful only in a real deployed environment — remain unverified because no such environment exists.

## 4. CI/CD status

```
CI                    = implemented (authored, locally validated; not yet run by GitHub Actions)
Staging deployment    = blocked by cloud-provider decision
Production deployment = blocked
```

`.github/workflows/ci.yml` covers exactly the stages the Owner approved: install → build design tokens → lint → typecheck → unit test → (backend only) run migrations + seed against a real Postgres/Redis service container → E2E → build → dependency/security scan (`npm audit`, non-blocking pending triage). Four jobs: `backend`, `web`, `admin`, `mobile`. It stops there — no container build/push, no Terraform, no Kubernetes, no staging/production deploy step exists anywhere in the file.

## 5. Real defects found and fixed this slice

Slice 09's stated purpose — hardening and error-handling passes — caught two genuine, previously-uncaught bugs, both found by the two brand-new dedicated test suites this slice added, and both fixed:

1. **`DELETE /families/:familyId` (the OWNER-only C13 route) had never been exercised by any test since Slice 01 and was completely broken** — `FamiliesService.delete` called `.softDelete()`, but `Family.deletedAt` was declared as a plain `@Column`, not `@DeleteDateColumn`, so TypeORM threw `MissingDeleteDateColumnError` on every call, surfacing as an unhandled 500. Fixed (`family.entity.ts`, and `user.entity.ts` for the same latent issue) and proven live end-to-end: real browser click-through of the 2-step delete-confirmation UI, a real `200` response, and a direct Postgres query confirming the row is soft-deleted (row present, `deleted_at` set) and correctly excluded from subsequent reads.
2. **Any malformed non-UUID `:id` path parameter, across every `:id`-shaped route in the entire backend (~35 route parameters), crashed with an unhandled 500** instead of a clean 4xx — found via the contract-regression suite's `DELETE /ai-memory/connected-accounts` check (the literal string "connected-accounts" reached a `WHERE id = $1` on a uuid column). Fixed centrally in `HttpExceptionFilter` (maps Postgres error code `22P02` to `400 BAD_REQUEST`) rather than patching ~35 individual controller methods — a single, low-risk, systemic fix. Covered by 4 new unit tests plus the live E2E check.

## 6. Real Postgres limitation found and documented (not a bug — a permanent constraint)

The migration rollback drill (§2) surfaced that `Slice02Schema`'s and `Slice06Schema`'s `down()` migrations (`ALTER TYPE notification_type_enum ADD VALUE 'CALENDAR_REMINDER'` / `'PRICE_ALERT_TRIGGERED'`) do **not** reverse the enum addition on rollback. Confirmed live via a throwaway-enum experiment: PostgreSQL has no `ALTER TYPE ... DROP VALUE` syntax at all (`ERROR: syntax error at or near "VALUE"`) — reversing an enum-value addition requires recreating the entire type and every column that uses it, which these two migrations' `down()` methods do not attempt. This is a permanent PostgreSQL constraint, not something a code fix can resolve within the existing migration shape; documented here rather than silently glossed over. Every other migration's `down()` (Slice 01, 04, 07, 08 — no `ALTER TYPE ADD VALUE`) was proven to round-trip cleanly (Slice 07 + Slice 08 exercised live this slice; Slice 01/04 reviewed and contain no irreversible operations).

## 7. Observability — what's live in Local/Dev right now

Real evidence gathered this slice (not aspirational):
```
GET /health        -> {"status":"ok"}
GET /health/ready   -> {"status":"ready","db":true,"redis":true}
GET /metrics        -> Prometheus exposition format, e.g.:
  http_request_duration_seconds_count{method="POST",route="/api/v1/ai/business/advisor",status_code="201"} 1
  ai_requests_total{operation="assessBusinessNeeds",outcome="success"} 1
  cache_operations_total{result="hit"} 2
  cache_operations_total{result="miss"} 1
  queue_depth{queue="price-check",state="failed"} 1
  db_up 1
  redis_up 1
  db_active_connections 1
```
A structured JSON access log line is emitted per request, correlated by the existing `request_id` (Slice 01 middleware), e.g.:
```
{"requestId":"a74f3b74-...","method":"POST","route":"/api/v1/ai/business/advisor","statusCode":201,"durationMs":3203}
```
No production Grafana/Prometheus platform was built or is required — per Owner Decision 2, the cloud provider is unspecified, so there is nowhere to deploy one yet. Any local or future Prometheus instance can scrape `GET /metrics` today with zero code changes.

## 8. Object Storage — explicit deferred status

**Out of scope for Slice 09 (Owner Decision 4).** No object storage, bucket/key convention, upload endpoint, avatar-upload infrastructure, or S3/MinIO integration exists anywhere in this project, across any slice. Both Mobile's and Web's Profile screens have carried a documented "no avatar-upload flow exists" deviation since Slice 05. This is a real, standing gap against `FINAL_AI_CODING_HANDOFF.md` §42 / `IMPLEMENTATION_PLAN.md` §34's Definition of Done ("object storage works") — **explicitly recorded here as a deferred production dependency, not silently marked complete.**

## 9. External integration boundaries — unchanged, still blocked

None of these were touched by Slice 09 (correctly — Slice 09 is hardening only, no new product scope):

| Domain | Blocker | Status |
|---|---|---|
| Shopping / Deal Radar | Merchant/price-data ingestion source unnamed | `PriceIngestionPort` stub confirmed still bound (§2) |
| Deal Radar | Pro-subscription payment processor/price/billing cycle unnamed | `subscription/upgrade` confirmed still `501` (§2) |
| Business | CRM/inbox lead-routing destination unnamed | `LeadRoutingPort` stub confirmed still bound (§2) |
| Business | Solutions-catalog maintenance process unnamed | Catalog remains seeded/demo (7 vendors), unchanged |
| AI Memory | Connected-retailer OAuth integration unnamed | Confirmed still entirely absent — no route, no table (§2) |
| AI Memory | Retention/deletion semantics | Resolved in Slice 08 (hard delete, Owner Decision) — no longer open |

Per `IMPLEMENTATION_PLAN.md` §34: these four domains (Shopping, Deal Radar, Business, AI Memory) **cannot reach "done" status** until their respective external boundary is resolved by someone with the authority to source that integration — this is a standing, structural fact restated here, not a new finding.

## 10. Staging status

Never reached. `infra/docker-compose.yml` (Slice 01) covers only Postgres+Redis and was never actually exercised on this development machine (Docker Desktop would not start reliably here — see `docs/DECISIONS.md` D4/D4a/D5); the actual Local/Dev stack runs on portable Windows binaries instead. No backend/workers container, no Dockerfile for any of the four applications, and no staging-equivalent environment has ever existed. The cloud provider for Staging/Production remains **unspecified** (`IMPLEMENTATION_PLAN.md` §8/§23/§30) — the single named blocker for this entire section, unchanged since the plan was first approved.

## 11. Design-fidelity finding (not fixed this slice — documented)

The Slice 09 frontend regression pass found that `apps/web/components/NavShell.tsx` (the shared sidebar used by all 25 User Web screens) has **no responsive behavior at all** — no media query, no icon-rail collapse, no hamburger-drawer collapse at mobile width — despite `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §7/§11 explicitly requiring "sidebar collapses to icon rail on tablet, to a hamburger drawer on mobile-width" for every User Web screen. This predates Slice 09 (present since the shell was first built) and is not a regression introduced by any of this slice's changes. Given the Owner's explicit "no new product scope" instruction and that a correct, accessible responsive-navigation implementation is itself a meaningful piece of UI work touching a component shared by every Web screen, it was **not** attempted under this slice's time budget — flagged here for an explicit, separate decision rather than either silently fixed under pressure or silently left unmentioned.

## 12. Dependency / security scan findings

| Workspace | Findings | Assessment |
|---|---|---|
| `apps/api` | 29 advisories (1 critical, 8 high, 17 moderate, 3 low) | The critical (`tar`, via `@mapbox/node-pre-gyp`, a transitive build-time dependency of `bcrypt`'s native-binary tooling) and most highs (`webpack`, via `@nestjs/cli`) are **devDependency/build-time only** — never loaded by the running `node dist/main.js` production process. The one runtime-relevant finding (`uuid`, moderate, via `@nestjs/typeorm`) has no known exploit path in this codebase's usage. **No forced upgrade applied** — every available fix requires `--force` (a major, breaking version bump to `@nestjs/cli`/`uuid`), which risks destabilizing the toolchain mid-hardening-slice and is better scheduled as its own dedicated, reviewed dependency-upgrade pass. |
| `apps/web`, `apps/admin` | 6 high each, identical — PostCSS (transitive via Next.js 14.2.15's build pipeline) | Build-time-only; this application never processes user-supplied CSS. Fix requires a Next.js 15/16 major upgrade — same reasoning as above, deferred rather than forced. |

`npm audit fix` (non-forcing) resolves nothing in any of the three workspaces — every available fix is a breaking change. All three are wired into the new CI pipeline as a non-blocking (`continue-on-error: true`) reporting step pending a dedicated triage/upgrade pass.

## 13. Recommendation

Engineering-level readiness (code correctness, test coverage, RBAC, observability, CI authorship, error-handling hardening) is strong and improved concretely this slice — two real bugs fixed, two real gaps (a Postgres constraint, a responsive-nav omission) surfaced and documented rather than hidden. None of that changes the Go/No-Go conclusion in §1: **Staging is blocked on a business decision (cloud provider) this engagement cannot make, and Production cannot be considered until Staging exists and has been validated for real.** The next unblocking action is not more engineering work — it is the Product/Architecture Owner (or whoever holds that authority) selecting a cloud provider.

# Family OS — AI Coding Quickstart

Read this first. It tells you exactly what to do before writing any code.

## 1. What to read first, in order
1. `FINAL_AI_CODING_HANDOFF.md` — the implementation contract (this quickstart is its companion).
2. `OPEN_ISSUES.md` — every product decision made during design, plus the one still-open item (C12). Read the whole thing; don't skim.
3. `SPEC_DELTA.md` — the authoritative API/Database/Authorization/Audit delta. This supersedes the original uploaded docs wherever they differ.
4. `PRE_CODING_REVIEW.md` — why the package is considered implementation-ready, and exactly what's intentionally left open.
5. The four design files — open each in a browser and click through every screen and every state: `Component Library.dc.html`, `Mobile.dc.html`, `User Web.dc.html`, `Admin Web.dc.html`. Each screen's right-hand doc panel is the UI/UX spec for that screen (route, components, states, actions, navigation, API intent, authorization, responsive behavior).
6. The original uploaded specs (`docs/*.md`, `family-os-frontend-implementation/*`, `family-os-design-handoff/*`) for anything §1–5 don't cover.

## 2. What to run/do first
1. If a code repository is connected, inspect its current structure before assuming anything about layout, tooling, or existing implementation. Do not assume an empty repo.
2. If no repository is connected, ask the user whether one should be connected before scaffolding a new one from scratch.
3. Do not run any deployment, infrastructure-provisioning, or database-migration command yet — those come later, inside a slice (see §21 of the handoff), after `IMPLEMENTATION_PLAN.md` is approved.

## 3. What must be configured (not guessed)
- **Cloud provider** — not specified. Ask, or treat as an environment variable to be supplied before production deployment. Do not default to AWS/GCP/Azure.
- **`INVITATION_EXPIRY_SECONDS`** (or equivalent config name) — the invitation link expiry duration is intentionally unset (C12). Implement it as a config value with a placeholder default, never hardcoded in business logic or UI copy.
- Database, Redis, and object-storage connection strings/credentials — per environment (dev/staging/prod), never shared, never committed.
- FCM/APNs credentials for mobile push — obtain from the user/product owner, never invent.
- LLM provider credentials for the AI Gateway — backend-only, never in frontend code.

## 4. What must NOT be guessed
- Any business rule not already written down in `OPEN_ISSUES.md`, `SPEC_DELTA.md`, or a screen's doc panel. If you can't find it, that's a signal to ask/propose/report — not invent.
- The invitation expiry duration (C12) — see §3.
- Any Admin mutation for Users or Families (suspend/disable/delete/lock) — explicitly rejected (C16). Admin is read-only for these resources in the MVP, full stop.
- A cloud provider — see §3.
- Component names — reuse the exact names in `Component Library.dc.html` (e.g. `TaskRow`, `AIActionCard`, `MemberRow`). Never rename or version-suffix them.
- Anything about the two role systems being the same thing — family roles (OWNER/ADMIN/MEMBER) and Admin platform roles (PLATFORM_VIEWER/PLATFORM_SUPPORT/PLATFORM_ADMIN) are unrelated. Don't conflate them or derive one from the other.

## 5. How to create the implementation plan
Write `IMPLEMENTATION_PLAN.md` covering: repository structure (per platform: Mobile/Flutter, User Web/Next.js, Admin Web/Next.js, Backend/NestJS), frontend architecture for all three platforms, backend architecture (module breakdown per domain), database (migration strategy, seed data approach), Redis usage, queue/worker setup (BullMQ, per-queue retry/backoff/concurrency), AI Gateway integration, infrastructure shape (dev via Docker; staging/prod shape per handoff §17, with cloud provider flagged as TBD), CI/CD pipeline, testing strategy (unit/integration/E2E, tied to the critical flows in handoff §20), and the deployment approach. End the plan with the implementation order (the 9 vertical slices from handoff §21), and **stop — do not proceed to Slice 01 without explicit approval of the plan.**

## 6. How to start Slice 01
Slice 01 = Authentication + Family + Task + Notification, end-to-end (migration → API → frontend on all 3 platforms → tests → docs). Once `IMPLEMENTATION_PLAN.md` is approved:
1. Write the Slice 01 migrations (users, families, family_members, family_invitations minus expiry-duration hardcoding, tasks, notifications, audit_logs).
2. Implement the Slice 01 backend endpoints per `API.md` + `SPEC_DELTA.md` (auth OTP flow, family CRUD + invite + role matrix enforcement, task CRUD + lifecycle transitions, notification list + read-all).
3. Implement the Slice 01 screens on all 3 platforms per the design files (Login, OTP, Home, Tasks, Create Task, Task Detail, Family, Invite Member, Family Settings, Notifications — plus Admin's read-only Dashboard/Users/Families equivalents).
4. Write the Slice 01 tests (critical flows #1–4, #10–13 from handoff §20 that apply to this slice).
5. Update documentation for what was actually built (deviations from the plan, if any, must be reported — not silently made).
6. **Stop and report** before starting Slice 02.

## 7. How to report progress
After each slice, report: what was built, what tests pass, any deviation from `IMPLEMENTATION_PLAN.md` or the design artifacts (and why), any new ambiguity discovered (log it as a new issue — C18+ — following the exact format already used in `OPEN_ISSUES.md`: issue, assumption if any, impact area, decision status; never resolve it silently), and what's next. Never claim a deployment or test suite passed without having actually run it and observed the result.

---

Do not include real credentials or secrets in any file you write, including this one's future edits. When in doubt: ask, propose, or report — never invent.

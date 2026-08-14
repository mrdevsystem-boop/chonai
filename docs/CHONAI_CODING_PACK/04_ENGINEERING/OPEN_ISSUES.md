# Family OS — Open Issues & Assumptions Log

Living document. Every stub, gap, or inference made while designing is logged here instead of being silently resolved. Items marked **Needs product decision** are open. Items in section **E** were approved by the product owner on 2026-08-13 — the original issue/assumption text is kept as history, with the approved decision appended below each. Design artifacts (Mobile screens, SPEC_DELTA.md, COMPONENT_SPEC.md) have been updated to match the approved decisions — see `MOBILE_FINAL_DESIGN_REVIEW.md` for the full change log.

Format per item: Issue → Assumption made (so design work could proceed) → Impact area → Decision status.

---

## A. Design tokens (still open)

### A1. Elevation tokens missing from handoff
- **Issue:** `tokens/` handoff folder had colors, typography, spacing, radius, dimensions — no elevation (shadow) scale.
- **Assumption:** Added `tokens/elevation.json` (sm/md/lg shadow values) in a restrained, low-contrast style consistent with the flat/minimal palette.
- **Impact:** UI only. **Status:** Proposed / pending design review.

### A2. Motion tokens missing from handoff
- **Issue:** No duration/easing tokens in handoff.
- **Assumption:** Added `tokens/motion.json` (120/200/320ms, standard/decelerate/accelerate cubic-beziers).
- **Impact:** UI only. **Status:** Proposed / pending review.

---

## B. Component corrections (still open)

### B1. PriorityPicker's Urgent color
- **Issue:** DATABASE.md's 4-value enum requires a visual treatment for URGENT distinct from HIGH.
- **Status:** Corrected to 4 values (LOW/NORMAL/HIGH/URGENT = grey/blue/amber/red). **Needs product decision:** confirm the color mapping is the intended one — not part of the C1–C11 approval batch.

### B2. Component briefs that were stub headers only
`bottom-sheet.md`, `checklist-item.md`, `toast.md`, `input.md`, `event-row.md`, `shopping-item.md` had no detail; full specs were authored from patterns in the fully-specified components. **Status:** Needs product/design review — not part of the C1–C11 batch.

### B3. ShoppingItem missing CANCELLED state
- **Issue:** DATABASE.md's shopping enum includes CANCELLED; ShoppingItem's states don't show it.
- **Assumption:** Cancelled items assumed filtered out of the default list view.
- **Status:** **Needs product decision** — not part of the C1–C11 batch.

---

## C. New issues opened during C1–C11 implementation

### C12. Invitation link expiration duration unspecified
- **Issue:** Approved decision C10 requires invitation links to expire, but no duration was specified.
- **Assumption:** Design shows "hết hạn sau 7 ngày / expires in 7 days" as illustrative copy only.
- **Impact:** Security + UX. **Needs product decision:** confirm the actual expiration window (7 days used as a placeholder, not a committed value).

---

## D. Not yet resolved
A1, A2, B1, B2, B3, C12 remain open. None have been resolved by guessing.

---

## E. Resolved / Approved (2026-08-13)

### C1 — More hub ✅ APPROVED
> Original issue: "More" tab had no dedicated screen in the 19-screen list; a minimal hub was assumed.
**Decision:** Keep the More hub as designed: Checklists, Shopping, Notifications, Family, Settings. Confirmed as navigation-only — introduces no new business feature.
**Status:** No design change needed — original assumption matched the approved decision exactly.

### C2 — Routes ✅ APPROVED
> Original issue: Add Shopping Item, Invite Member, AI Action Confirmation, and Profile had no route in `mobile_routes.json`.
**Decision:** Add Shopping Item → BottomSheet over `/shopping`. Invite Member → BottomSheet over `/family`. AI Action Confirmation → inline AIActionCard inside `/ai`, not a route. Profile → `/settings/profile`.
**Status:** No design change needed — matches the original assumption exactly. Formalized in `SPEC_DELTA.md`.

### C3 — Profile update endpoint ✅ APPROVED
> Original issue: no PATCH endpoint existed for profile edits; assumed `PATCH /auth/me`.
**Decision:** Add `PATCH /users/me`, fields limited to `displayName`, `avatar`.
**Status:** Mobile Profile screen's API intent updated to `PATCH /users/me`. Old `PATCH /auth/me` assumption removed. See `SPEC_DELTA.md`.

### C4 — Event Detail ✅ APPROVED
> Original issue: no Event Detail screen existed for tapping an event.
**Decision:** No separate screen — reuse the Create Event sheet in edit mode (prefilled, adds Update + Delete).
**Status:** Create Event sheet updated with a Delete-event affordance representing edit mode; Calendar's event-tap navigation note updated to say "→ Edit Event (Create Event sheet, edit mode)".

### C5 — Create Checklist ✅ APPROVED
> Original issue: no screen/sheet existed for creating a checklist.
**Decision:** Lightweight Create Checklist BottomSheet (title field only) from the Checklists FAB.
**Status:** New `createChecklist` sheet added to the Mobile screen set (Checklists → + → sheet → Create → Checklist Detail).

### C6 — AI suggestions on Home ✅ APPROVED
> Original issue: no data source specified for Home's AI suggestion chip.
**Decision:** Add read-only `GET /ai/suggestions`. Suggestions never mutate directly — tapping one opens AI Assistant/AIActionCard for review and explicit confirmation.
**Status:** Home and AI screens' API intent updated. Confirmed the existing design already routed suggestion taps through AIActionCard confirm — no mutation shortcut existed to remove.

### C7 — Family role matrix ✅ APPROVED
> Original issue: no role permission matrix existed; a generic "admin/parent-only" gate was assumed.
**Decision:** OWNER/ADMIN/MEMBER matrix (see `SPEC_DELTA.md` for the full table). Backend authorization is authoritative; UI hiding is a convenience, not a security boundary.
**Status:** Family screen updated to show explicit OWNER/ADMIN/MEMBER roles (Minh=OWNER, Linh=ADMIN, Bin=MEMBER) and to note that Invite/role actions are gated by role, enforced server-side.

### C8 — Task status transitions ✅ APPROVED
> Original issue: Task Detail only exposed TODO → COMPLETED.
**Decision:** TODO → IN_PROGRESS → COMPLETED, plus TODO/IN_PROGRESS → CANCELLED (confirm required). COMPLETED/CANCELLED are read-only.
**Status:** Task Detail redesigned with 4 status states (TODO/IN_PROGRESS/COMPLETED/CANCELLED) each with the approved action set, selectable via the screen's state switcher.

### C9 — Notification permission nudge ✅ APPROVED
> Original issue: no nudge existed for OS-level notification permission denial.
**Decision:** Show an in-app nudge ("Notifications are disabled" + "Open Settings") when permission is denied. Backend cannot override OS permission.
**Status:** Settings screen gained a `permissionDenied` state showing the nudge banner above the notification toggle.

### C10 — Invitation link ✅ APPROVED
> Original issue: "Copy link" implied a capability not confirmed in API.md.
**Decision:** Family invitations support a shareable link with `invitationId`, `familyId`, `invitedBy`, `expiration`, `status`, `usedAt`. Must expire; must not expose sensitive family data.
**Status:** Invite Member sheet updated to show the generated link preview + expiration copy alongside Copy Link. Exact expiration duration is a new open item — see C12.

### C11 — Mark all read ✅ APPROVED
> Original issue: "Mark all read" implied a bulk endpoint not in API.md.
**Decision:** Add `PATCH /notifications/read-all`, scoped to the authenticated user, may return updated count.
**Status:** Notifications screen's API intent updated to include `PATCH /notifications/read-all`.

---

### C13. OWNER's "edit family"/"delete family" actions ✅ APPROVED
> Original issue: The approved Family role matrix grants OWNER "edit family" and "delete family", but no screen existed for either.
**Decision:** Add a Family Settings screen (Mobile: BottomSheet at `/family/settings`; Web: full page at `/family`, entered via a "Family Settings" button) reached from Family, Owner-only. Edit Family Name (uses the existing `GET/PATCH /families/:familyId` — no new endpoint needed). Delete Family requires 2-step confirmation and uses a new `DELETE /families/:familyId` (added to `SPEC_DELTA.md`). ADMIN/MEMBER never see the entry point; backend independently enforces OWNER-only on both endpoints.
**Status:** Implemented and verified on both Mobile.dc.html and User Web.dc.html — Family Settings screen added with Editing/Loading/Error/Confirm-delete states.

### C14. MEMBER-restricted Family view ✅ APPROVED
> Original issue: The MEMBER-restricted view of the Family screen was documented but not built as a distinct visual state.
**Decision:** Reuse the same Family screen; render actions conditionally by the viewer's role rather than building a separate screen. OWNER sees Invite, per-member Remove/Change-role (any member), and Family Settings. ADMIN sees Invite and Change-role/Remove on MEMBER rows only (not on OWNER or other ADMIN rows). MEMBER sees the member list only — no Invite, no per-row actions, no Family Settings entry point. Backend re-checks authorization independently of what the UI shows.
**Status:** Implemented on both platforms as an interactive "Viewing as: Owner/Admin/Member" control on the Family screen (a design/demo affordance representing which family member is signed in) — verified all three role views render the correct action set.

---

See `SPEC_DELTA.md` for the consolidated API/Database/Authorization/AI/Notification contract changes, and `MOBILE_FINAL_DESIGN_REVIEW.md` for the full list of files/screens touched in this pass.

---

## F. New issues surfaced while designing User Web (2026-08-13)

### C13. OWNER's "edit family" / "delete family" capabilities have no screen
- **Issue:** The approved Family role matrix (`SPEC_DELTA.md`, C7) grants OWNER "edit family" and "delete family". No screen for either exists in the 19/21-screen Mobile set or the 19-screen User Web set — both were scoped to the brief's minimum screen list, which never named an "Edit Family" or "Family Settings" screen.
- **Assumption:** None made — deliberately left undesigned rather than inventing a screen not in the approved scope.
- **Impact:** UX/IA gap. **NEEDS PRODUCT DECISION:** should Edit/Delete Family get a dedicated screen (e.g. `/family/settings`), be folded into the existing Family screen as an Owner-only section, or is it deferred past this release? Not resolved here.

### C14. MEMBER-role view of Family screen not mocked as a distinct state
- **Issue:** Family screen (`Mobile.dc.html`, `User Web.dc.html`) shows only the OWNER's full-access view; the MEMBER view (Invite/role-change actions hidden per the matrix) is described in the doc-panel authorization note but not built as a selectable visual state.
- **Assumption:** Text documentation of the rule was treated as sufficient handoff detail; no visual mock of the restricted view was authored.
- **Impact:** Design-completeness gap only — no business-logic ambiguity (the matrix itself is fully specified in `SPEC_DELTA.md`). **NEEDS PRODUCT DECISION:** is a documented rule sufficient handoff for the coding agent, or should a MEMBER-view mock be added before implementation?

### C13/C14 — Family Settings + role-gated Family view ✅ APPROVED
- **Do NOT resolve:** none pending — decision below applies.
- Both C13 (OWNER Edit/Delete Family) and C14 (MEMBER-restricted view) resolved on 2026-08-13. See `OPEN_ISSUES.md` section E for the full record.

Both C13 and C14 were reported, not resolved via invention — no screen or behavior was added beyond what the product owner approved above.

---

## G. New issues surfaced while designing Admin Web (2026-08-13)

### C15. No Admin API namespace or RBAC model exists — foundational gap
- **Issue:** `API.md` defines only the family/user-facing MVP API. It has zero endpoints for platform-level admin operations (listing/searching users, families, tasks, calendar, checklists, shopping, notifications, or AI actions across the whole platform; a dashboard summary; audit log queries). `DATABASE.md` and `ARCHITECTURE.md` likewise define no admin-role table or RBAC model — only the in-family OWNER/ADMIN/MEMBER roles (C7), which are a different concept from "who can access the Admin Web console at all."
- **Assumption made so design could proceed:** Every Admin Web screen's documented API intent uses a **proposed, unconfirmed** `/admin/*` namespace (e.g. `GET /admin/users`, `GET /admin/dashboard/summary`) mirroring existing resource names, clearly marked "(đề xuất — xem C15)" / "(proposed — see C15)" in every screen's doc panel. No endpoint is presented as if it already exists.
- **Impact:** API + Authorization + Database. This is the single biggest gap blocking real implementation of Admin Web.
- **Affected screens:** All 21 Admin Web screens.
- **Recommended options:** (a) Add a dedicated `/api/v1/admin/*` namespace backed by a new `admin_users`/`admin_roles` table and its own JWT claim, entirely separate from family membership roles; or (b) reuse existing resource endpoints but gate them behind an internal "platform staff" flag on the `users` table. Option (a) better matches ADMIN.md's framing of Admin Web as "Internal operational console, separate from the family user experience."
- **Status:** NEEDS PRODUCT DECISION. Not resolved — Admin Web is designed with clearly-labeled mock data and proposed-but-unconfirmed API shapes throughout, per the instruction to use "realistic but clearly mock/demo data."

### C16. No "user status" or "family status" concept exists
- **Issue:** The Admin Web brief asks for "User status/actions where supported" and "Family status/actions where supported," but `DATABASE.md` defines no status/lifecycle field for `users` or `families` (only `deleted_at` for soft deletes, mentioned generically under "Common"). No suspend/reactivate/disable action is specified anywhere in the provided specs.
- **Assumption made so design could proceed:** User Detail and Family Detail were designed **view-only** — no status badge, no suspend/disable button — rather than inventing a status enum or moderation action that isn't backed by spec.
- **Impact:** UX + Database + Business logic.
- **Affected screens:** User Detail, Family Detail.
- **Recommended options:** (a) Add a `status` enum (e.g. `ACTIVE, SUSPENDED`) to `users` and/or `families` plus admin-only suspend/reactivate endpoints, if platform moderation is in scope for this release; or (b) confirm Admin Web is intentionally read-only for user/family lifecycle in this release and defer moderation tooling.
- **Status:** NEEDS PRODUCT DECISION. Not resolved.

### C17. Audit log schema fields are unspecified
- **Issue:** `DATABASE.md` lists `audit_logs` as a table name only — no columns are defined (actor, action, target, timestamp, before/after payload, etc. are all assumed, not specified).
- **Assumption made so design could proceed:** Audit Logs list/detail screens show a plausible minimal shape (actor, action, target, timestamp) as illustrative mock data only, explicitly not presented as a confirmed schema.
- **Impact:** Database + API.
- **Affected screens:** Audit Logs, Audit Event Detail.
- **Recommended options:** (a) Define the audit_logs schema explicitly (actor_id, action, target_type, target_id, before, after, created_at, ip/user-agent if needed) so the UI and a `GET /admin/audit-logs` endpoint can be built against real columns; the shape used in this design is a reasonable starting proposal.
- **Status:** NEEDS PRODUCT DECISION. Not resolved.

None of C15–C17 were silently resolved — every affected screen's doc panel carries an inline flag (`issueRef`) pointing back to the relevant issue number, and `ADMIN_WEB_DESIGN_REVIEW.md` reports them again in its issues section.

---

## H. Resolved / Approved (2026-08-13, second pass)

### C15 — Admin API + RBAC ✅ APPROVED
> Original issue: no Admin API namespace or RBAC model existed at all.
**Decision:** Dedicated `/api/v1/admin/*` namespace, fully separate from user API semantics. Three new roles — `PLATFORM_VIEWER`, `PLATFORM_SUPPORT`, `PLATFORM_ADMIN` — distinct from in-family OWNER/ADMIN/MEMBER (C7). All Admin MVP endpoints are read-only (`GET` only) and require minimum `PLATFORM_VIEWER`. SUPPORT/ADMIN role tiers are approved for a future support/system-administration capability, but **no such mutation exists yet** — the role hierarchy is defined ahead of the capability, not the other way around, and no mutation may be added later without its own product decision. Full endpoint table in `SPEC_DELTA.md`.
**Status:** Admin Web's screen metadata updated — every API intent now cites a concrete `/api/v1/admin/*` route from the approved table instead of "(đề xuất — xem C15)"; every authorization note now cites the 3-role model.

### C16 — User/Family read-only ✅ APPROVED
> Original issue: brief asked for "status/actions where supported" but no status model or moderation action is specified anywhere.
**Decision:** Admin MVP is read-only for User and Family lifecycle. No `ACTIVE/SUSPENDED/DISABLED/DELETED` status field, no suspend/disable/delete/lock action, added anywhere. This is the approved final MVP behavior, not a placeholder.
**Status:** User Detail and Family Detail screens' purpose text updated from "view-only — no action exists **yet**" to a definitive "read-only by design for this release" — removing any implication that a status action is coming imminently.

### C17 — Audit Log schema ✅ APPROVED
> Original issue: `audit_logs` table name existed with no column definitions.
**Decision:** Full column list approved — `id, actor_user_id, actor_type, action, resource_type, resource_id, family_id, request_id, ip_address, user_agent, metadata, created_at`. Append-only; never stores secrets (passwords/OTPs/tokens/API keys). Full table in `SPEC_DELTA.md`.
**Status:** Admin Web's Audit Logs list and Audit Event Detail screens updated to show these exact fields (actor, actor_type, action, resource_type/resource_id, family, request_id, timestamp) instead of the earlier loose mock shape.

---

## I. Not yet resolved
Only **C12** (invitation link expiration duration) remains open, by explicit instruction — neutral "expires" wording only, no duration anywhere in Mobile, User Web, or Admin Web. A1, A2, B1, B2, B3 (pre-existing, lower-priority token/component items) also remain open, unrelated to this pass.

No C18+ issues were discovered while applying C15–C17 — the approved directions were concrete enough to implement into the design without surfacing new ambiguity.

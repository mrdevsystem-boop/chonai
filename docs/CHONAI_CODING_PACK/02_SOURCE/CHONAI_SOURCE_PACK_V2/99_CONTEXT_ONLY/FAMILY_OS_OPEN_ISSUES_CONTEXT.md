```
# Family OS â€” Open Issues & Assumptions Log

Living document. Every stub, gap, or inference made while designing is logged here instead of being silently resolved. Nothing here is a final product decision â€” items marked **Needs product decision** require sign-off before an AI coding agent should treat them as spec.

Format per item: Issue â†’ Assumption made (so design work could proceed) â†’ Impact area â†’ Decision status.

---

## A. Design tokens

### A1. Elevation tokens missing from handoff
- **Issue:** `tokens/` handoff folder had colors, typography, spacing, radius, dimensions â€” no elevation (shadow) scale.
- **Assumption:** Added `tokens/elevation.json` (sm/md/lg shadow values) in a restrained, low-contrast style consistent with the flat/minimal palette.
- **Impact:** UI only (shadows on sheets, modals, cards). No business logic impact.
- **Status:** Proposed / pending design review. Used consistently across Component Library and Mobile screens so it's at least internally consistent while awaiting sign-off.

### A2. Motion tokens missing from handoff
- **Issue:** No duration/easing tokens in handoff.
- **Assumption:** Added `tokens/motion.json` (120/200/320ms, standard/decelerate/accelerate cubic-beziers) â€” conventional Material/HIG-adjacent values.
- **Impact:** UI only (sheet/modal/toast transition timing).
- **Status:** Proposed / pending review.

---

## B. Component corrections

### B1. PriorityPicker had 3 levels, database enum has 4
- **Issue:** `docs/DATABASE.md` defines `Priority: LOW, NORMAL, HIGH, URGENT` (4 values). The first pass of PriorityPicker in the Component Library was built with 3 (Low/Medium/High) before this doc was cross-checked.
- **Correction (not silent):** PriorityPicker updated to the 4 authoritative values. Flagging here because it changes a component's variant count â€” anything already built against the 3-value version needs to be re-checked.
- **Impact:** UI + data. The 4th value (Urgent) needs a visual treatment (color) â€” used red/urgent tone distinct from High's orange. **Needs product decision:** confirm Urgent's intended color/urgency treatment (currently: High = amber, Urgent = red).

### B2. Component briefs that were stub headers only
`bottom-sheet.md`, `checklist-item.md`, `toast.md`, `input.md`, `event-row.md`, `shopping-item.md` contained only a title, no props/states/a11y detail.
- **Assumption:** Full specs authored from the fully-detailed components (Button, TaskRow, AIActionCard) as pattern, plus IMPLEMENTATION_RULES.md.
- **Impact:** UI/behavior detail only â€” no domain/API behavior invented.
- **Status:** Needs product/design review to confirm authored props & states match intent.

### B3. ShoppingItem missing CANCELLED state
- **Issue:** `docs/DATABASE.md` shopping enum includes `CANCELLED`; ShoppingItem component states currently list needed/in-cart/purchased/disabled only.
- **Assumption:** Cancelled items are assumed filtered out of the default list view rather than shown with a visual state (common pattern â€” no confirmation this is intended).
- **Impact:** UI + possibly data filtering logic. **Needs product decision.**

---

## C. Screen / navigation gaps

### C1. "More" tab has no dedicated screen in the original 19-screen list
- **Issue:** Mobile nav is `Home | Calendar | Tasks | AI | More` (product nav spec) and routes.json lists `/more`, but the 19 numbered screens never include a "More" screen â€” Checklists/Shopping/Notifications/Family/Settings are reachable only "via More" with no defined hub layout.
- **Assumption:** Added a minimal More hub (list: Checklists, Shopping, Notifications, Family, Settings) purely to make the specified nav structurally functional. No new feature â€” just an entry list to already-specified screens.
- **Impact:** UX/IA. **Needs product decision:** confirm this hub's exact content/order, or replace with a different More pattern if one was intended.

### C2. Four screens from the 19-screen list have no route in `mobile_routes.json`
`mobile_routes.json` lists 12 routes; the 19-screen brief also names Create Event, Add Shopping Item, AI Action Confirmation, Invite Member, and Profile, of which only Create Event maps cleanly (`/calendar/create`).
- **Add Shopping Item** â€” no route. **Assumption:** presented as a BottomSheet over `/shopping`, same pattern as Create Task. Needs confirmation it isn't meant to be its own push route.
- **Invite Member** â€” no route. **Assumption:** BottomSheet over `/family`.
- **AI Action Confirmation** â€” no route. **Assumption:** not a separate screen at all â€” it's the AIActionCard rendered inline in the `/ai` conversation thread (consistent with SCREEN_MATRIX.md's `/ai` states including "action states"). Designed as an AI-screen state, not a standalone frame.
- **Profile** â€” no route anywhere (not in `mobile_routes.json`, not in `API.md` as a PATCH endpoint â€” only `GET /auth/me` exists). **Assumption:** nested at `/settings/profile`; read fields from `GET /auth/me`. **Needs product decision:** confirm route and whether a profile-update endpoint exists (API.md has no `PATCH /users/me` or equivalent â€” see C3).
- **Impact:** Navigation/IA + API. Flagging rather than inventing routes/endpoints permanently.

### C3. No API endpoint found for editing profile
- **Issue:** `API.md` has `GET /auth/me` but no PATCH/PUT for updating the current user's own name/photo.
- **Assumption:** Profile screen's Save action is designed but shown as disabled/needs-backend in documentation; wired to an assumed `PATCH /auth/me` for now.
- **Impact:** API. **Needs product decision** â€” confirm the real endpoint before wiring this screen to code.
- **Status:** Reported, not silently guessed into ACCEPTANCE.md or API.md.

### C4. Calendar has no separate "Event Detail" screen in the 19-screen list
- **Issue:** Tapping an event needs somewhere to go (edit/cancel/view attendees), but only "Create Event" is specified.
- **Assumption:** Reused the Create Event sheet in an edit mode (same form, pre-filled, "Save" becomes "Update", adds a "Delete" action) rather than designing a new screen type.
- **Impact:** UX. **Needs product decision** if a distinct read-only Event Detail view was actually intended.

### C5. Checklists list has no "Create Checklist" screen
- **Issue:** `checklist-detail` implies checklists exist, but nothing in the 19 screens covers creating one.
- **Assumption:** Minimal inline sheet (single title field) triggered from the Checklists list FAB, consistent with the lightweight pattern of other creation sheets.
- **Impact:** UX. **Needs product decision.**

### C6. AI "suggestions" on Home have no listed data source
- **Issue:** `SCREEN_MATRIX.md` lists Home's API/domain as "Tasks/Calendar/Notifications/AI" but `API.md` has no endpoint that returns proactive suggestions (only conversation/message endpoints).
- **Assumption:** Home's AISuggestion chip is designed as a UI slot; treated as sourced from the AI conversation layer, exact trigger/endpoint left unspecified.
- **Impact:** API. **Needs product decision.**

### C7. Family member role management not detailed
- **Issue:** `DATABASE.md`/`API.md` confirm family membership + roles exist (`PATCH/DELETE members/:memberId`) but no spec defines which roles can invite/remove/change roles of whom.
- **Assumption:** Only a generic "Invite" action designed; role-change/remove actions on MemberRow are shown but gated behind an assumed "admin/parent-only" permission, per IMPLEMENTATION_RULES' authorization principle, not a confirmed role matrix.
- **Impact:** Business logic / authorization. **Needs product decision** before backend wiring.

---

### C8. Task Detail only exposes TODO â†’ COMPLETED, not IN_PROGRESS/CANCELLED
- **Issue:** `docs/DATABASE.md` defines 4 task statuses (`TODO, IN_PROGRESS, COMPLETED, CANCELLED`); Task Detail (screen 06) only designs a "Complete" action, matching `ACCEPTANCE.md`'s one tested transition.
- **Assumption:** IN_PROGRESS/CANCELLED are treated as system/derived or not user-facing from this screen, since no spec text describes a user action that sets them.
- **Impact:** UX + business logic. **Needs product decision:** should the user be able to set IN_PROGRESS or cancel a task from Task Detail?

### C9. No permission-denied / nudge state designed for notifications
- **Issue:** Settings has a push-notifications toggle, but no screen state shows what happens if OS-level notification permission is denied (a common real case on both iOS and Android).
- **Assumption:** Left undesigned pending a decision on whether the product wants an in-app nudge (banner/row) versus relying solely on OS settings.
- **Impact:** UX. **Needs product decision.**

### C10. Invite Member's "Copy link" implies a shareable-link capability not in API.md
- **Issue:** `API.md` only defines `POST /families/:familyId/invitations`; nothing indicates it returns a shareable link (versus an emailed/SMS'd invite with no client-visible link).
- **Assumption:** Designed a "Copy link" action as a common pattern, without backend confirmation it's supported.
- **Impact:** UI implies backend behavior not confirmed. **Needs product decision** â€” confirm the invitation delivery mechanism before implementation.

### C11. Notifications "Mark all read" has no matching API.md endpoint
- **Issue:** `API.md` lists no bulk-read endpoint for notifications (only implied `GET /notifications`).
- **Assumption:** Action designed on the assumption such an endpoint exists or will be added.
- **Impact:** UI implies backend behavior not confirmed. **Needs product decision.**

## D. Not yet resolved
Items above marked **Needs product decision** remain open. None have been resolved by guessing â€” screens are designed to be visually/structurally complete so review can proceed, but the flagged behaviors should be confirmed before an AI coding agent treats them as final.

See `MOBILE_DESIGN_REVIEW.md` for the formal review pass that surfaced C8â€“C11 and additional non-product implementation findings.
```
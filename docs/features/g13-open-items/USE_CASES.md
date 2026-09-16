# G13 — Small Open Items Batch: Use Cases & Decision Requests

**Feature slug:** `g13-open-items`
**Source:** `MASTER_PRODUCT_GAP_AUDIT.md` §12 (G13) + `docs/CHONAI_CODING_PACK/04_ENGINEERING/OPEN_ISSUES.md` §A/B/C (items A1, A2, B1, B2, B3, C12).
**Nature of this doc:** this is **not** one new feature — it is 6 independent, small, low-interdependency open items bundled only because the audit batched them together for tracking convenience (G13). Each is scoped, verified, and decided (or flagged for decision) **separately** below. The Owner can approve/reject/defer each one independently; approving one does not imply approving another.

Every "current state" claim below was independently re-verified against the actual code/design files in this repo this session — not copied from `OPEN_ISSUES.md`'s summary. Several verified states **differ from** what `OPEN_ISSUES.md` currently says; each discrepancy is called out explicitly where found.

---

## Actors

- **Family Owner/Admin/Member** — end users of Web/Admin/Mobile (A1, A2, B1, B3 are UI-visible to these roles).
- **Owner (product)** — the CHỌNAI product owner who must sign off on each decision below. Referred to as "the Owner" throughout, consistent with prior `docs/features/*/USE_CASES.md` usage.
- **BA/UI-UX/SA/Backend/Frontend/Tester** — downstream pipeline agents who would pick up whichever items the Owner approves for implementation. None are dispatched by this document.

No new actor/role is introduced by any of the 6 items.

---

## Item A1 — Elevation (shadow) tokens

### Current actual state (verified)

- **`tokens/elevation.json` does not exist anywhere in this repository.** A repo-wide file search (`find . -iname "elevation*.json"`) returned zero results. `docs/CHONAI_CODING_PACK/01_DESIGN/tokens/` contains only `colors.json`, `typography.json`, `spacing.json`, `radius.json`, `dimensions.json` — confirmed via `Glob`. `OPEN_ISSUES.md`'s A1 entry and `FAMILY_OS_OPEN_ISSUES_CONTEXT.md` both assert the file "was added," but no such file is present in this repo today. This is a **discrepancy the Owner should be aware of**, not a re-litigation of the decision itself: whatever elevation values were originally authored were not carried into (or were later removed from) this repo's `tokens/` folder.
- `docs/CHONAI_CODING_PACK/01_DESIGN/Component Library.dc.html` still references the intended files by name only, inside a visible disclaimer banner: *"Lưu ý: token elevation và motion không có trong bộ handoff gốc... (xem tokens/elevation.json, tokens/motion.json) là đề xuất, cần được duyệt"* (line 977) — i.e. even the design mockup treats these as proposed-but-unapproved, consistent with `OPEN_ISSUES.md`'s "Proposed / pending design review" status.
- **True baseline usage in shipped code (`apps/web`, `apps/admin`, `apps/mobile`), checked fresh:**
  - `apps/web/app/globals.css` and `apps/admin/app/globals.css` each contain exactly **one** `box-shadow` rule, both identical: `box-shadow: 0 0 0 3px var(--color-action-secondary);` — this is a keyboard **focus ring**, not a surface-elevation shadow. No token-driven or hardcoded elevation/shadow scale exists on any Card, BottomSheet, or Modal in Web/Admin today.
  - `apps/mobile/lib` was grepped for `BoxShadow`/`elevation:` — zero matches on any Flutter widget. Flutter `Card` widgets are used in ~10 screens but always with Flutter's default (unthemed) elevation, never a CHỌNAI-token-driven value.
  - **Conclusion: the true current baseline is zero elevation tokens wired into any component on any platform.** Nothing regresses by leaving this exactly as-is; nothing currently depends on `tokens/elevation.json` existing.

### The genuine decision needed

Should CHỌNAI adopt a shadow/elevation scale at all, and if so, is the originally-proposed sm/md/lg restrained/low-contrast scale (in the spirit of the flat/minimal palette) acceptable as the values, once re-authored into `tokens/elevation.json`?

**Recommendation (not a decision made here):** Adopt a minimal 2-step scale, not 3 — `sm` (subtle separation, e.g. for Cards that need to lift off a busy background) and `md` (for BottomSheet/Modal surfaces, which already visually float above a scrim). Skip `lg` until a concrete component actually needs a third, more dramatic tier — CHỌNAI's flat/minimal design language and the "zero elevation used anywhere today" baseline both suggest a heavier 3-tier scale is speculative scope, not a near-term need. This is the lowest-risk default: it re-creates the file, keeps the restrained/low-contrast intent `OPEN_ISSUES.md` already committed to, but trims scope to what's actually likely to be consumed first (BottomSheet/Modal, which are the only surfaces in `COMPONENT_SPEC.md` that visually imply elevation today).

### Acceptance criteria (if approved)

1. `tokens/elevation.json` exists under `docs/CHONAI_CODING_PACK/01_DESIGN/tokens/` with the Owner-approved value set (sm/md, or sm/md/lg if the Owner prefers the original 3-tier proposal).
2. The Component Library disclaimer banner (`Component Library.dc.html` line ~977/1007) is updated to remove "chưa được duyệt / not yet approved" framing once approved.
3. At least BottomSheet and Modal surfaces (the two component types in `COMPONENT_SPEC.md` that describe a floating/overlay treatment) are updated to consume the new token(s) — this is implementation work for a later pipeline step (UI/UX → Frontend), not done by this BA pass.
4. `OPEN_ISSUES.md` A1 entry is updated from "Proposed / pending design review" to "Approved" with the final value set recorded.

---

## Item A2 — Motion (duration/easing) tokens

### Current actual state (verified)

- **`tokens/motion.json` does not exist anywhere in this repository**, for the same reason as A1 — confirmed by the same file search. Same discrepancy against `OPEN_ISSUES.md`'s "Added `tokens/motion.json`" wording applies here too.
- **True baseline usage, checked fresh:**
  - `apps/web/app/globals.css` and `apps/admin/app/globals.css`: zero `transition`, `animation`, `@keyframes`, or `duration` CSS rules of any kind. No element anywhere in Web or Admin currently animates.
  - `apps/mobile/lib`: no `AnimationController`, no `AnimatedContainer`/`AnimatedOpacity`/etc. anywhere. Two unrelated literal `Duration(milliseconds: ...)` usages exist — `ai_screen.dart:82` (`200ms`, `Curves.easeOut`, for auto-scrolling the AI chat to the latest message) and `product_list_screen.dart:40` (`400ms`, a search-input debounce timer). Neither is a visual transition duration, and neither references a token — they're hardcoded, unrelated utility timers. (Coincidentally, the AI chat scroll's `200ms` matches the proposed "standard" duration in the OPEN_ISSUES.md description, but this is not sourced from any token — it would need to be if A2 is approved and enforced.)
  - **Conclusion: the true current baseline is zero motion tokens and zero CSS/Flutter transition usage anywhere in shipped code.** Nothing currently depends on `tokens/motion.json`.

### The genuine decision needed

Should CHỌNAI adopt a duration/easing scale at all, and if so, is 120/200/320ms + standard/decelerate/accelerate cubic-béziers (Material/HIG-adjacent, as originally proposed) acceptable?

**Recommendation (not a decision made here):** Approve the original proposal as-is (120/200/320ms; standard/decelerate/accelerate). Unlike A1, there's no reason to trim this scope — a 3-value duration scale with 3 standard easing curves is already the minimum a design system needs (enter/exit/emphasis), it costs nothing to keep unused until a component needs it, and Material/HIG-adjacent values are a safe, well-understood default that won't need revisiting later. The only real recommendation is sequencing: **don't wire any component to motion tokens until BottomSheet/Modal enter/exit transitions are actually built** (today they appear instantly, with no animation at all, on every platform) — approving the token values now doesn't obligate immediate implementation.

### Acceptance criteria (if approved)

1. `tokens/motion.json` exists under `docs/CHONAI_CODING_PACK/01_DESIGN/tokens/` with the Owner-approved duration/easing values.
2. The same Component Library disclaimer banner is updated to drop the "not yet approved" framing for motion.
3. No component is required to change as part of approving the token file itself — actual enter/exit animation wiring (e.g. BottomSheet slide-up, Modal fade) is separate implementation work for a later pipeline step, only in scope if the Owner explicitly requests it beyond token approval.
4. `OPEN_ISSUES.md` A2 entry updated from "Proposed / pending review" to "Approved."

---

## Item B1 — PriorityPicker's URGENT color / priority color-coding

### Current actual state (verified — differs materially from `OPEN_ISSUES.md`'s framing)

- **`OPEN_ISSUES.md` B1 states:** "Corrected to 4 values (LOW/NORMAL/HIGH/URGENT = grey/blue/amber/red). Needs product decision: confirm the color mapping is the intended one."
- **The actual shipped `PriorityPicker` (`apps/web/components/PriorityPicker.tsx`) does not implement any grey/blue/amber/red mapping at all.** Read in full: it renders all 4 priority values (LOW/NORMAL/HIGH/URGENT) as a segmented control where styling is driven only by **selected vs. unselected** state — selected uses `--color-action-primary`/`--color-action-secondary`, unselected uses `--color-border-default`/`--color-text-secondary`. Every priority value looks visually identical to every other one in its own state (all 4 "unselected" buttons are the same grey; the one currently selected is the same purple regardless of whether it's LOW or URGENT). **There is no per-priority-value color distinction anywhere in the coded component.**
- `apps/web/components/TaskRow.tsx` (the list view where a task's priority would most usefully be scannable at a glance) colors tasks **only by status** (TODO/IN_PROGRESS/COMPLETED/CANCELLED) — priority is not shown or colored at all in the task list.
- The canonical `COMPONENT_SPEC.md` entry for PriorityPicker (line 287-296) itself only describes 3 values in its EN/VI description ("low, medium, high" / "thấp, trung bình, cao" — URGENT/"khẩn cấp" isn't even mentioned in the prose, only inferable from the enum), states variants as "segmented, radio-list," and — most importantly — its own accessibility note says explicitly: **"Priority conveyed by label, not color alone."** This is the opposite framing from `OPEN_ISSUES.md` B1, which discusses a specific color-per-priority mapping as if it were already a settled design intent needing only a name-check.
- Grep of the visual mockup (`Component Library.dc.html`) found 4 Vietnamese radio labels for priority (Thấp/Bình thường/Cao/Khẩn cấp) but no evidence in this repo of an actual rendered grey/blue/amber/red swatch mapping tied to those labels.

**Bottom line: the "grey/blue/amber/red mapping" `OPEN_ISSUES.md` asks the Owner to confirm does not exist in this repo's shipped code today.** What exists is a spec note saying color should *not* be relied on for priority at all, and a component that indeed doesn't use per-priority color. This is a more foundational question than `OPEN_ISSUES.md` implies.

### The genuine decision needed

Does CHỌNAI want per-priority color-coding (e.g. so a busy parent can scan a task list and spot an URGENT item by color, not just by reading "Khẩn cấp") — and if yes, what are the 4 colors? Or does the Owner prefer to keep the current label-only, no-per-priority-color approach (which is arguably the *safer*, already-partially-implemented, accessibility-friendlier default, and matches `COMPONENT_SPEC.md`'s own stated intent)?

**Recommendation (not a decision made here):** Keep the current label-only approach as the accepted final behavior, and close B1 as "no change" rather than retrofitting a color mapping. Reasoning: (a) it's what `COMPONENT_SPEC.md`'s own accessibility note already calls for, (b) it avoids relying on color alone for a safety/urgency signal — a real accessibility concern for color-vision-deficient users on a family-safety-adjacent app, (c) it requires zero new work. If the Owner instead wants scannable color-coding (a reasonable, common product ask), the lowest-risk default mapping — reusing tokens that already exist in `colors.json` rather than inventing new ones — is: LOW = `--color-text-tertiary` (muted grey, already used for de-emphasized text), NORMAL = `--color-action-primary` (the existing brand purple, already the "neutral default" color elsewhere), HIGH = a warning/amber token if one exists in `colors.json` (needs to be confirmed against the actual token file — not verified in this pass), URGENT = `--color-status-error` (the existing red, already used for CANCELLED/error states app-wide). This reuses existing tokens rather than inventing new hex values, keeping the "never hardcode a value where a token already defines it" rule from `MASTER_PRODUCT_GAP_AUDIT.md` §13 intact.

### Acceptance criteria (if approved to add color-coding)

1. `PriorityPicker.tsx` (Web/Admin) and its Flutter/Mobile equivalent each render a distinct, Owner-approved color per priority value, in addition to (not instead of) the existing text label — per `COMPONENT_SPEC.md`'s own accessibility rule, color must remain supplementary, never the sole signal.
2. `TaskRow.tsx` (and any Mobile/Admin equivalent list row) is updated to show the same per-priority color as a small badge/indicator, if the Owner also wants list-view scannability (a separate, explicitly optional extension of this same decision — flag it if wanted, since `OPEN_ISSUES.md` B1 only names PriorityPicker itself).
3. All 4 colors are sourced from existing `tokens/colors.json` entries — no new hex value is introduced without its own token.
4. `COMPONENT_SPEC.md`'s PriorityPicker entry is updated to state the approved mapping explicitly (currently it names no mapping at all).
5. `OPEN_ISSUES.md` B1 updated to reflect the actual resolution (either "no color-coding — confirmed as final" or "color-coding approved: <mapping>").

---

## Item B2 — Component briefs that were stub headers only (documentation only, no implementation)

### Current actual state (verified — this item is effectively already resolved)

- The 6 files `OPEN_ISSUES.md` names as stub-headers-only — `bottom-sheet.md`, `checklist-item.md`, `toast.md`, `input.md`, `event-row.md`, `shopping-item.md` — **do not exist anywhere in this repository** (`Glob` for each filename and for any `component-briefs/` directory returned zero results).
- Instead, **`docs/CHONAI_CODING_PACK/01_DESIGN/COMPONENT_SPEC.md`** — the single canonical component reference this repo actually uses — contains a full, non-stub entry for all 6: `Input` (line 55), `EventRow` (line 175), `ChecklistItem` (line 186), `ShoppingItem` (line 197), `BottomSheet` (line 232), `Toast` (line 300). Each entry follows the same complete template as every other component in the file (Description EN/VI, Props, Variants, States, Accessibility, Dimensions, Design→Code mapping) — there is no visible difference in completeness between these 6 and the components that were never flagged as stubs.
- **Conclusion:** whatever standalone stub `.md` files originally existed (presumably in an earlier version of the design-pack source, before this repo's current `COMPONENT_SPEC.md` consolidation) have already been superseded by full specs inside `COMPONENT_SPEC.md`. This matches the framing `OPEN_ISSUES.md` itself allows for ("full specs were authored from inferred patterns") — that authoring already happened and already landed in the file this codebase actually references.

### The genuine decision needed

This is not an implementation decision — it's a **documentation sign-off**: does the Owner accept the 6 specs already written into `COMPONENT_SPEC.md` as final, or do any of them need correction because the "inferred from patterns" authoring guessed wrong on some prop/variant/state?

**Recommendation (not a decision made here):** Accept all 6 as final as-is. Spot-checking two of them against actually-shipped code this session (`ShoppingItem`'s spec vs. the real `apps/web/components/ShoppingItem.tsx`, and `PriorityPicker`'s use of `Radio`-family patterns vs. `Checkbox`/`Radio` entries) found no contradiction between the written spec and the real implementation — the inferred patterns held up. Recommend closing B2 without a line-by-line re-review unless the Owner has a specific concern about one of the 6.

### Scope note

**No implementation work results from approving B2** — per this task's own instruction, this item is documentation-only. If the Owner wants a specific correction to one of the 6 entries, that's a small doc edit to `COMPONENT_SPEC.md` (which BA does not modify — it's canonical, per `.claude/agents/chonai-ba.md` rule "never modify anything under `docs/CHONAI_CODING_PACK/`" — a future task would need to route this correction through whatever process governs canonical-doc edits, which is outside this BA pass's authority to perform or decide).

---

## Item B3 — ShoppingItem missing CANCELLED state

### Current actual state (verified — differs materially from `OPEN_ISSUES.md`'s framing)

- **`OPEN_ISSUES.md` B3 states:** "ShoppingItem's states don't show [CANCELLED]... Assumption: Cancelled items assumed filtered out of the default list view." **This assumption does not match the actual shipped code.**
- **Backend (`apps/api/src/shopping/shopping.service.ts`), read in full:** `getListById` returns **all** items for a list regardless of status — there is no `WHERE status != 'CANCELLED'` filter anywhere in the service. `CANCELLED` is a valid value `UpdateShoppingItemDto` can set (`if (dto.status !== undefined) item.status = dto.status`), but **no client-side UI anywhere (Web, Admin, Mobile) currently exposes an action that sets an item to CANCELLED** — the enum value is fully supported end-to-end for display and storage, but nothing in the product today lets a user actually cancel an item. It would only ever appear via direct API use or a future feature.
- **Frontend (`apps/web/app/shopping/page.tsx`), read in full:** items are split into two buckets — `needed = items.filter(i => i.status !== "PURCHASED")` and `purchased = items.filter(i => i.status === "PURCHASED")`. Since this filter only excludes `PURCHASED`, **a CANCELLED item would land in the "Cần mua" (needed) bucket**, not be hidden.
- **`apps/web/components/ShoppingItem.tsx` (`ShoppingItemRow`), read in full: already has real CANCELLED handling**, contrary to "not shown" — it renders the Vietnamese label "Đã hủy" (in `--color-status-error`, the same red used for CANCELLED tasks elsewhere), sets `opacity: 0.6` on the whole row, and disables the toggle button (`const disabled = item.status === "CANCELLED"`) so a cancelled item can't be toggled back to needed/purchased. The component's own code comment already documents this exact ambiguity: *"CANCELLED stays non-interactive (no reversal action is specified anywhere in canonical; B3's own note is 'no UI/filter treatment invented here' for that status)"* — i.e. a prior session already implemented a reasonable display treatment while explicitly not inventing a reversal/cancel action, and left the open question exactly where `OPEN_ISSUES.md` still has it.
- **Mobile (`apps/mobile/lib/screens/shopping_screen.dart`)** also displays CANCELLED (and PURCHASED) items with a trailing status label, but shows the **raw enum string `"CANCELLED"`** rather than a localized Vietnamese label — a minor VI/EN-gate-style inconsistency versus Web's "Đã hủy," worth folding into whatever implementation task picks this item up, though it's a smaller finding than the main B3 question.

**Bottom line: CANCELLED items are already shown today (not filtered out), already visually de-emphasized and non-interactive, on Web.** The genuine open question is narrower than `OPEN_ISSUES.md` implies: it's not "should we show CANCELLED at all" (already done) but **where CANCELLED items should live in the list layout, and whether any cancel/uncancel action should exist at all.**

### The genuine decision needed

1. Should CANCELLED items keep appearing inline in the "Cần mua" (needed) section forever (current de facto behavior), or should they move to their own section/be collapsed/hidden behind a "show cancelled" toggle, similar to how PURCHASED already gets its own section?
2. Should any UI ever let a user actually set an item to CANCELLED (today: impossible via any client) or un-cancel one (today: also impossible, by design per the existing code comment)?
3. Mobile's raw-enum-string label should be localized to match Web's "Đã hủy" — low-risk, likely uncontroversial, but still listed since it's a real, verified small gap.

**Recommendation (not a decision made here):** (1) Give CANCELLED its own section (mirroring the existing PURCHASED pattern) rather than leaving it mixed into "Cần mua" — a cancelled item sitting in the "needed" bucket is confusing regardless of its dimmed styling, since the section header still says "things to buy." (2) Do **not** add a cancel action in this pass — no canonical doc specifies why/when an item would be cancelled (vs. simply deleted, which already exists via `deleteItem`), so inventing a cancel-trigger UI now would be a new, undocumented product behavior, not a fix to an existing gap. Recommend leaving CANCELLED as a display-only, backend-settable state (as it is today) unless the Owner has a specific real-world scenario in mind for when an item gets cancelled rather than deleted. (3) Fix Mobile's raw-string label to "Đã hủy" as a small, low-risk consistency fix — recommended regardless of how (1)/(2) resolve.

### Acceptance criteria (if approved)

1. If a separate CANCELLED section is approved: `apps/web/app/shopping/page.tsx`'s bucketing logic gains a third `cancelled = items.filter(i => i.status === "CANCELLED")` array, rendered in its own labeled section (e.g. "Đã hủy") below Purchased, using the existing `ShoppingItemRow` unchanged (it already renders correctly for this status).
2. If a cancel action is explicitly requested by the Owner beyond this pass: needs its own follow-up decision (trigger point, confirmation requirement, whether it's reversible) — out of scope for this recommendation.
3. Mobile's shopping screen trailing label maps `CANCELLED` → "Đã hủy" the same way Web's `statusLabel` map already does, closing the VI-copy inconsistency.
4. `OPEN_ISSUES.md` B3 updated to reflect the corrected current-state finding (CANCELLED is shown today, not filtered) and whichever section-placement/cancel-action decision the Owner makes.

---

## Item C12 — Invitation link expiration duration

### Current actual state (verified) — RECOMMENDATION: ALREADY RESOLVED, CLOSE THIS ITEM

- `OPEN_ISSUES.md` C12 (and its restated form in §I) frames the 7-day/604800-second invitation expiry as still needing formal product confirmation — the original design-phase note explicitly said "hết hạn sau 7 ngày" was **illustrative copy only, not a committed value.**
- **This session's own `workthrough.md` record (BA entry, `accept-invitation` feature, 2026-09-12) already locked this exact question as Open Question 2 and resolved it same-day:** *"C12 (invitation expiry duration) — locked: the existing 7-day (`INVITATION_EXPIRY_SECONDS=604800`) technical default is accepted as-is for this feature, not changed, not blocking."* This was reconfirmed unchanged through every subsequent `accept-invitation` revision (draft 3, Step 2C/draft 4, Step 2D/draft 5, and SA's Revisions 3/4) — none of those later passes reopened or altered the 7-day figure; every one treated it as settled.
- `docs/DECISIONS.md` documents the identical pattern for other technical defaults chosen the same way in earlier slices (D9's 30-minute calendar reminder lead, D10's 30-second cache TTL) — i.e. accepting a plain, simplest-possible default as final rather than escalating it is the established norm on this project when no canonical doc specifies an exact value, not a special case being made here.
- **`OPEN_ISSUES.md` itself has not yet been updated to reflect this resolution** — it still lists C12 under "Needs product decision" in §C and again in §I ("Only C12... remains open"), because that update was explicitly out of scope for the `accept-invitation` BA task that resolved it (that task's own instruction was to update `USE_CASES.md`, not the shared `OPEN_ISSUES.md` log).

### Recommendation

**Treat C12 as fully closed, not as new work in this batch.** The 7-day/604800-second duration is an accepted technical default, locked by the same Owner-decision mechanism used elsewhere on this project (`docs/DECISIONS.md`'s pattern), already implemented (`INVITATION_EXPIRY_SECONDS=604800` in the accept-invitation contract), and re-confirmed unchanged across 4 subsequent revisions without objection. There is no remaining question to answer — the only remaining action is administrative: update `OPEN_ISSUES.md` §C/§I to mark C12 resolved and point to the `accept-invitation` feature's `workthrough.md`/`USE_CASES.md` record as the closing decision, so the shared open-issues log stops listing it as outstanding. **Recommend the Owner simply confirm this closure** (a one-line "yes, C12 is closed" is sufficient) rather than treating it as a design/product question requiring fresh analysis.

### Acceptance criteria (if the Owner confirms closure)

1. `OPEN_ISSUES.md` §C's C12 entry is updated to append a resolution note (mirroring the format already used in §E/§H for C1-C17): *"C12 — Invitation expiry duration ✅ RESOLVED (2026-09-12, via `accept-invitation` feature). Decision: 7-day / 604800-second technical default accepted as final, not a placeholder. See `docs/features/accept-invitation/USE_CASES.md` Owner decision 2 and `docs/DECISIONS.md` D9/D10 for the established pattern this follows."*
2. `OPEN_ISSUES.md` §I's summary line ("Only C12... remains open") is corrected to state that A1/A2/B1/B2/B3 are the only remaining open pre-existing items, C12 no longer among them.
3. No code change of any kind — `INVITATION_EXPIRY_SECONDS=604800` stays exactly as implemented.

---

## Non-functional requirements

- **Vietnamese-only UI copy** applies to any user-visible output of A1/A2 (none — tokens have no user-facing copy), B1 (priority labels, already Vietnamese), and B3 (status labels — Web is already Vietnamese; Mobile's raw-`CANCELLED`-string gap above is exactly this rule being violated today and should be fixed as part of any B3 follow-up work).
- **Family data isolation**: none of these 6 items touch cross-family data access; no new authorization surface is introduced by any of them.
- **Audit logging**: no new mutation type is introduced by A1/A2/B2/C12. B1 (if color-coding is added) and B3 (if a cancel action is added) introduce no new mutation beyond what `ShoppingItemUpdate`/task-priority-set already audit today — no new audit event type needed.
- **Token discipline**: per `MASTER_PRODUCT_GAP_AUDIT.md` §13's "never hardcode a value where a token already defines it" rule, A1/A2's eventual implementation and B1's color mapping (if approved) must all be sourced from `tokens/*.json`, not new hardcoded hex/ms values.

---

## Summary table for the Owner

| Item | Type | Current verified state | Needs Owner decision? |
|---|---|---|---|
| A1 (elevation tokens) | Design token, not yet implemented | File doesn't exist in repo; zero elevation used anywhere in shipped code | Yes — adopt scale + values (recommendation: sm/md only) |
| A2 (motion tokens) | Design token, not yet implemented | File doesn't exist in repo; zero transitions/animations used anywhere in shipped code | Yes — adopt scale + values (recommendation: approve as originally proposed) |
| B1 (PriorityPicker color) | Component behavior | No per-priority color exists in code today; spec explicitly says color-alone shouldn't be relied on | Yes — keep label-only (recommended) or add color-coding with a named mapping |
| B2 (component briefs) | Documentation only | Already fully written into `COMPONENT_SPEC.md`, not stub headers; original stub files don't exist in this repo | Sign-off only — recommend accept as-is |
| B3 (ShoppingItem CANCELLED) | Component + list behavior | CANCELLED already displayed (not filtered), already de-emphasized/non-interactive on Web; Mobile shows raw enum string | Yes — separate-section placement + whether a cancel action should ever exist; Mobile label fix is low-risk regardless |
| C12 (invitation expiry) | Already resolved elsewhere | 7-day/604800s locked as final by the `accept-invitation` feature this session, unchanged through 4 later revisions | No new decision — just confirm closure of the stale `OPEN_ISSUES.md` entry |

---

## Explicit out of scope

- No code is written or modified by this document.
- No canonical file under `docs/CHONAI_CODING_PACK/` is modified by this document (per BA's standing rule) — every recommended edit to `OPEN_ISSUES.md`/`COMPONENT_SPEC.md` above is a **proposal for whichever future task is authorized to touch those files**, not performed here.
- UI/UX, SA, Backend, Frontend, and Tester are not dispatched for any of these 6 items by this task, per explicit instruction.
- This document does not reopen or re-litigate C12 as a design question — it recommends closing it.

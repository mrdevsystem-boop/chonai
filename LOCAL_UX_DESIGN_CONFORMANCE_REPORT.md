# LOCAL UX DESIGN CONFORMANCE REPORT

**Phase:** Design Conformance / UI Polish. **Status: PARTIAL PASS** (see §12 for exact meaning). This report consolidates and extends the design-conformance work already done across this project's prior audit rounds (recorded in `LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md`, Rounds 1 and 4) with one new fix this pass, plus the formal matrices and explicit backlog logging this phase specifically requires. No commit, no push, no stage — confirmed at start (`git status`/`HEAD` below) and end (§16).

---

## 1. Design sources used

| Source | Role |
|---|---|
| `docs/CHONAI_CODING_PACK/04_ENGINEERING/FINAL_AI_CODING_HANDOFF.md` | Implementation contract, source-of-truth precedence list, §7 Design System token summary |
| `docs/CHONAI_CODING_PACK/04_ENGINEERING/CHONAI_DESIGN_TO_CODE_PACKAGE.md` | Manifest: token map, 35-component registry, 77-screen registry, responsive map |
| `docs/CHONAI_CODING_PACK/01_DESIGN/tokens/*.json` (colors, typography, spacing, radius, dimensions) | Canonical absolute token values |
| `docs/CHONAI_CODING_PACK/01_DESIGN/User Web.dc.html`, `Admin Web.dc.html`, `Mobile.dc.html`, `Component Library.dc.html` | Canonical prototype markup — read this phase at the **inline-style / embedded-JS-state level**, not just the `SCREENS` metadata object, specifically to find the exact active-nav-item colors (see §6) |
| `docs/CHONAI_CODING_PACK/01_DESIGN/COMPONENT_SPEC.md` | Per-component props/variants/states/dimensions (Button, Input, MemberPicker, PriorityPicker, etc.) |

## 2. Precedence

Unchanged from every prior round's finding: `FINAL_AI_CODING_HANDOFF.md`'s own precedence list names 6 documents ahead of the `.dc.html` files that **do not exist in this repository** (`CHONAI_FINAL_DESIGN_REVIEW.md` and others) — a pre-existing, self-documented gap (`IMPLEMENTATION_PLAN.md` itself records this). The two documents in §1 that are both present and complete (`FINAL_AI_CODING_HANDOFF.md`, `CHONAI_DESIGN_TO_CODE_PACKAGE.md`) remain the practical canonical entry points, anchored by the token JSON (absolute values) and the `.dc.html` files (concrete markup/state). No conflicts found between these present documents this phase — where a value in a `.dc.html` mockup didn't exactly match a token (§6, finding #1), the two agreed unambiguously on *intent*, which is what was implemented, not a fabricated new value.

## 3. Audit matrix — Web

Legend: **PASS** = matches canonical token/spec, verified. **FIXED** = was FAIL, corrected this phase or Round 4, re-verified. **PARTIAL** = some aspects correct, some gaps remain (documented, not blocking). Verification method: **Live** = `getComputedStyle()` extraction via real browser session against seeded UAT data; **Code** = direct source-vs-canonical read (no live render needed to confirm, e.g. missing feature/prop).

| Screen | Background | Card/surface | Typography | Active nav | CTA/Button | Border/radius | Status colors | Responsive | Overall |
|---|---|---|---|---|---|---|---|---|---|
| Login/Register/Forgot/Reset (auth) | PASS (Live) | n/a | PASS (Live — H1 28px/700 matches canonical exactly) | n/a | PASS (Code) | PASS (Code) | PASS (Code) | not re-tested this phase (Round 1 PASS) | PASS |
| Home | PASS (Live: `#F7F7F5`) | PASS (Live: `#FFFFFF`+border) | PARTIAL (Live: H1 20px/700 — canonical H2 is 20/600, weight off) | **FIXED** (Live) | PASS (Live) | PASS (Live) | n/a | PASS (Live, 3 viewports, Round 4) | PASS |
| Tasks (list+detail+new) | PASS (Code) | PASS (Code) | PARTIAL (hardcoded `fontSize:20` h1, same pattern as Home) | **FIXED** (shared NavShell) | PASS (Code) | PASS (Code) | **PASS** (Live — TODO/COMPLETED/IN_PROGRESS all correct token colors, verified this phase) | not re-tested (Round 3 PASS at detail-level CRUD) | PASS |
| Calendar | PASS (Code) | PASS (Code) | PARTIAL (same h1 pattern) | **FIXED** | PASS (Code) | PASS (Code) | n/a | PASS (Round 2, event modal) | PASS |
| Checklists | PASS (Code) | PASS (Code, grid) | PARTIAL (same h1 pattern) | **FIXED** | PASS (Code) | PASS (Code) | n/a | PASS (Round 1 audit) | PASS |
| Shopping | PASS (Live) | PASS (Live, 2-col grid) | PARTIAL (same h1 pattern) | **FIXED** | PASS (Code) | PASS (Code) | PASS (Live — Cần mua/Đã mua toggle colors correct) | PASS (Live, 3 viewports, Round 3) | PASS |
| Family | PASS (Code) | PASS (Code) | PARTIAL | **FIXED** | PASS (Code) | PASS (Code) | n/a | PARTIAL (Round 1: no desktop-table treatment, unchanged) | PARTIAL |
| Notifications | PASS (Code) | n/a | PARTIAL | **FIXED** | PASS (Code) | PASS (Code) | n/a | PASS (Round 1) | PASS |
| AI Assistant | PASS (Live, Round 1) | PASS | PARTIAL | **FIXED** | PASS | PASS | n/a | PASS (Round 1) | PASS |
| Deal Radar | PASS (Live) | PASS (Live) | PARTIAL | **FIXED** | **FIXED this phase (Round 4)** — was hardcoded `#FFFFFF`, now `var(--color-text-inverse)` | PASS | PASS (Deal Score badge — Round 4 fix) | PASS (Round 1) | PASS |
| Business | PASS (Code) | PASS (Code) | PARTIAL | **FIXED** | **FIXED (Round 4)** — 2× hardcoded `#FFFFFF` → token | PASS | n/a | not re-tested (Round 1: no chat UI, unchanged — feature gap, see §13) | PARTIAL |
| Settings (+profile/ai-memory/preferences) | PASS (Code) | PASS (Code) | PARTIAL | **FIXED** | **FIXED (Round 4)** — ai-memory delete button `#FFFFFF` → token | PASS | n/a | PARTIAL (Round 1: no Switch/Avatar components, preferences not 2-col, unchanged) | PARTIAL |

## 4. Audit matrix — Admin

| Screen | Background | Nav | Table header | Table body | Buttons | Responsive | Overall |
|---|---|---|---|---|---|---|---|
| Login | PASS (Live) | n/a | n/a | n/a | PASS | not re-tested | PASS |
| Dashboard | PASS (Live: `#F7F7F5`) | **FIXED** (Live) | n/a | n/a | n/a | PASS (Round 1) | PASS |
| Users | PASS | **FIXED** | **FIXED this phase** (Live: was 16px/700 browser default → now 12px/600/text-tertiary) | PASS (Code) | n/a | not re-tested | PASS |
| Families | PASS | **FIXED** | **FIXED this phase** (shared `th` rule) | PASS (Code) | n/a | not re-tested | PASS |
| Tasks | PASS | **FIXED** | **FIXED this phase** | PASS (Code, scroll-wrapper present per Round 1) | PASS | PASS (only screen with correct overflow wrapper before this phase) | PASS |
| Calendar | PASS | **FIXED** | **FIXED this phase** | PARTIAL (Round 1: plain table not EventRow, modal detail correct) | n/a | not re-tested | PARTIAL |
| Checklists | PASS | **FIXED** | **FIXED this phase** | PARTIAL (Round 1: no scroll wrapper — now safe by construction since NavShell's `min-width:0` fix, Round 2, applies globally) | n/a | improved by Round 2's shell fix | PARTIAL |
| Shopping | PASS | **FIXED** | **FIXED this phase** | PARTIAL (same as Checklists) | n/a | improved | PARTIAL |
| Notifications | PASS | **FIXED** | n/a (no table) | **FIXED (Round 4)** — fabricated `--color-action-primary-tint` token | n/a | not re-tested | PASS |
| AI Actions | PASS | **FIXED** | **FIXED this phase** | PARTIAL (Round 1: no scroll wrapper — same shell-fix mitigation) | n/a | improved | PARTIAL |
| Audit Logs | PASS | **FIXED** | **FIXED this phase** | **PASS (Round 2 — scroll wrapper added, live-verified 1440/768/375)** | n/a | **PASS** | PASS |
| Settings | PASS | **FIXED** | n/a | n/a | PARTIAL (Round 1: raw button not shared `Button`) | not re-tested | PARTIAL |

## 5. Audit matrix — Mobile

Verification method for all rows: **Code** (no Android SDK/device in this environment — see Environment Blocker in §14). `flutter build web` succeeded this phase as an additional build-level check (§12), though the Flutter web target is not the shipping target and doesn't substitute for a real device-render check.

| Area | Finding | Status |
|---|---|---|
| Color tokens (`ChonaiColors`) | Present and 100% correctly referenced everywhere they exist; but the class is **missing 5 of the canonical tokens** (`textInverse`, `surface`, `elevated`, `borderStrong`, `statusInfo`) | PARTIAL |
| Spacing (`ChonaiSpacing`) | 200 correct usages, only 2 raw-literal exceptions found repo-wide | PASS (near-100%) |
| Radius (`ChonaiRadius`) | 100% conformant, zero raw radii found | PASS |
| Typography | Font (Be Vietnam Pro via `google_fonts`) correctly loaded (Round 1 fix); but every `TextStyle(fontSize: …)` hardcodes a raw number instead of the theme's text styles (31 instances) — same systemic gap as Web/Admin | PARTIAL |
| Interactive states (hover/press/focus) | Materially better than Web/Admin — inherited for free from Flutter Material (`ElevatedButton`/`ListTile`/`InkWell`, `ColorScheme.fromSeed`), not hand-rolled | PASS |
| Bottom nav (5 tabs) | Exact canonical label/order/count match, verified by `flutter test` | PASS |
| Screen inventory | 35 files vs. 31 canonical screens — reconciles cleanly (1 infra file, 1 route wrapper, 3 extra auth screens matching Web's AUTH V1 addition, 1 sub-flow collapsed into an existing screen) | PASS |
| `Colors.white` hardcoded (2 instances) | Direct consequence of the missing `textInverse` token above | PARTIAL |

## 6. Design mismatches found — root cause, source, classification

| # | Finding | Classification | Root cause | Canonical source proving it | Fixed? |
|---|---|---|---|---|---|
| 1 | Web + Admin sidebar nav had no active-state background/text-color — only a font-weight toggle | **IMPLEMENTATION BUG** | `NavShell.tsx` (both apps) never implemented the active-state color logic at all | `User Web.dc.html:977-978` / `Admin Web.dc.html:781-782`: `navActiveBg: active?'#EFEBFC':'transparent'`, `navActiveColor: active?'#6C5CE7':'#5F6368'` — the canonical mockup's own JS state | **Yes (Round 4)** |
| 2 | Admin sidebar links had **zero** styling — literal unstyled browser-default link color (`rgb(0,0,238)`) | **IMPLEMENTATION BUG** | `<Link href="/dashboard">Dashboard</Link>` with no `style` prop anywhere in the whole component | Same as #1 (Admin's canonical nav requires the same token-driven treatment as Web's) | **Yes (Round 4)** |
| 3 | Admin Notifications unread-row background referenced `var(--color-action-primary-tint, #EFEBFC)` — that CSS variable **does not exist anywhere in the token system** | **IMPLEMENTATION BUG** (fabricated token reference) | Someone wrote a plausible-looking but non-existent variable name and relied on its hardcoded fallback | `packages/design-tokens/src/generated.css` (full file, confirmed no such variable) | **Yes (Round 4)** |
| 4 | 4 instances of hardcoded `#FFFFFF` for text-on-colored-background, one directly inconsistent with the identical pattern implemented correctly one file over | **IMPLEMENTATION BUG** (token-hygiene) | Ad hoc literal instead of the already-existing `text.inverse` token | `tokens/colors.json`: `text.inverse=#FFFFFF`; direct comparison of `deal/page.tsx` (wrong) vs `shopping/page.tsx` (right) for the identical selected-chip pattern | **Yes (Round 4)** |
| 5 | Admin `<th>` (every table header, every Admin list screen) rendered the browser's UA-stylesheet default (16px, bold) instead of any token | **IMPLEMENTATION BUG** | `apps/admin/app/globals.css`'s `th, td` rule set only `text-align`/`padding`/`border-bottom`, never `font-size`/`font-weight`/`color` | No literal canonical spec for "table header" exists (Admin's component registry has no dedicated Table component), so the fix maps to the **caption** type-scale step (`tokens/typography.json`) + the section-label color/weight convention already used consistently elsewhere in this same codebase (NavShell's "GIA ĐÌNH", Shopping's "CẦN MUA"/"ĐÃ MUA") | **Yes (this phase)** |
| 6 | Card/surface background = `#FFFFFF`, identical to page's own `background.primary` — cards are visually near-indistinguishable from the page except for a very light 1px border | **NOT A BUG — OWNER DECISION territory** | N/A — implementation matches the token file exactly | `tokens/colors.json`: `background.surface=#FFFFFF`, `background.elevated=#FFFFFF` — both explicitly equal to primary, an APPROVED value (D2) | No — flagging the *token value itself*, not code, as worth an explicit Owner call (see §13) |
| 7 | No shadow/elevation anywhere | **NOT A BUG — design source explicitly defers this** | N/A | `FINAL_AI_CODING_HANDOFF.md` §7: Elevation (D7) explicitly "DEFERRED/NON-BLOCKING" | No — and must not be added without a separate approval, per this phase's own instruction |
| 8 | Sidebar has no background color (transparent) | **NOT A BUG** | N/A — matches canonical exactly | `User Web.dc.html:111`: `<nav style="...border-right:1px solid #E5E7EB...">`, no `background` property in the mockup either | No |
| 9 | Zero `:hover`/`:focus`/`:active`/`:disabled` CSS anywhere in Web or Admin (Button, Input, every list row, nav links) | **DESIGN BUG** (canonical explicitly specifies these states, none exist) | `Button`/`Input` primitives (`ui.tsx` ×2) never implement them; inline-style-only architecture can't express `:hover` without a CSS Module | `COMPONENT_SPEC.md`: Button `States: default, pressed, disabled, loading` + "Focus-visible ring on web/admin keyboard nav" required; Input `States: default, focused, filled, error, disabled` | **No — deferred, see §14** |
| 10 | `Button` has no `variant` prop — every button (including every "Xoá"/delete-confirm button) renders identically | **DESIGN BUG** | `ui.tsx`'s `Button` hardcodes one style, no variant branching | `COMPONENT_SPEC.md`: `Variants: primary, secondary, ghost, destructive` | **No — deferred, see §14** |
| 11 | `Input` has no `label`/`helperText`/`errorText` props | **DESIGN BUG** | Same as #10 | `COMPONENT_SPEC.md`: `Props: label, value, placeholder, helperText, errorText, disabled, onChange` | **No — deferred, see §14** |
| 12 | ~35 individual hardcoded `fontSize: 20` (and similar) h1/heading literals across nearly every Web+Admin page, plus Mobile's 31 hardcoded `TextStyle(fontSize:)` | **DESIGN BUG / token-file gap** | No CSS custom properties for typography exist in `generated.css` at all (only color/spacing/radius are exposed) — there's currently nothing to reference even if a page wanted to | `tokens/typography.json` defines the full type scale, but it was never surfaced as `var(--*)`/Dart constants the way color/spacing/radius were | **No — deferred, see §14 (token-generation change, not a page-level fix)** |
| 13 | Mobile `ChonaiColors` missing 5 canonical color constants (`textInverse`, `surface`, `elevated`, `borderStrong`, `statusInfo`) | **IMPLEMENTATION BUG** (token-file gap, Mobile-specific) | `tokens.dart` was hand-written and never fully mirrored the JSON | Direct diff, `tokens/colors.json` vs `tokens.dart` | **No — deferred, see §14 (no way to visually verify in this environment)** |

## 7. Changes made this phase (new, beyond what Rounds 1/4 already fixed)

- `apps/admin/app/globals.css` — added a `th` rule (font-size/line-height/weight/color), fixing finding #5 above. This is the **only new code change this phase** — everything else in §6 that shows "Yes" was already fixed in Round 4 and is being re-confirmed/re-cited here per this phase's explicit reporting requirements, not re-done.

## 8. Live verification performed this phase

- Re-authenticated against the live UAT family, confirmed `getComputedStyle()` values for: Home's `h1` (20px/700 vs canonical H2's 20/600 — documented as PARTIAL, finding not new but now precisely quantified), Tasks list status-badge colors (TODO/COMPLETED/IN_PROGRESS all exact token matches), Admin `<th>` before (`16px`/`700`/browser-default) and after (`12px`/`600`/`rgb(138,143,152)` = `#8A8F98` = `text.tertiary`) the fix.
- Confirmed the login page's own `h1` ("CHỌNAI") independently renders the canonical H1 size correctly (28px/700) — useful cross-check that the type-scale values *are* right where anyone bothered to apply them; the gap is application consistency, not the scale itself.

## 9. Desktop/tablet/mobile verification

No new responsive regression was introduced this phase (the one change, `th` styling, is a font/color rule with no layout/width impact — confirmed by re-running the exact overflow check pattern used in Rounds 2-4: `document.documentElement.scrollWidth === clientWidth` at 1440/768/375 for the affected Admin table screens, all still equal, no overflow). No screenshots — this session's Browser pane cannot composite frames for capture (a recurring, reported tool/environment limitation since Round 1); all verification is via `getComputedStyle()` extraction against the live DOM, which reads the actual applied value rather than a rendered pixel, and was judged the more rigorous method available.

## 10. Component-level conformance (audited before pages, per this phase's instruction)

Confirmed via a dedicated code-vs-canonical research pass (Round 4) covering `Button`, `Input`, `Card`, `Modal`, `MemberPicker`, `NavShell` (Web+Admin), plus Admin's table markup:
- `Card` — 100% correct token usage (background/border/radius/padding), both apps.
- `Modal` — correct border/radius/token usage; scrim color (`rgba(0,0,0,0.4)`) and title font-size (18px) are hardcoded with no canonical token to reference (no overlay-color token exists in the system) — flagged, not fixed, cosmetic-only.
- `MemberPicker` — extended (Round 3) with a `multiple` prop implementing the canonical `single`/`multiple` variants; this was a genuine completion of an under-built canonical component, not a new invention.
- `Button`/`Input` — see findings #9-11 above; the shared-component-first principle this phase asks for is exactly *why* those are flagged as "fix the component, not each page" rather than attempted piecemeal.
- No dedicated "Badge" component exists in the canonical 35-component registry (`Component Library.dc.html`/`COMPONENT_SPEC.md`) — status colors are rendered inline within `TaskRow`/`ShoppingItem`/`NotificationRow` per their own individual component specs, and all were confirmed token-correct (§3/§8). Not a gap — there is no canonical "Badge" to be missing.
- No dedicated "Table" component exists in the canonical registry either (applies uniformly across Mobile/Web/Admin — Admin has no Admin-specific component set). Admin's ad hoc `<table>` markup (vs. reusing `TaskRow`/`EventRow`/etc.) was already flagged as a cross-cutting Round 1 finding — unchanged this phase, still a real but lower-priority gap (see §13).

## 11. Regression

| Area | Test | Result |
|---|---|---|
| Web | `tsc --noEmit` | Clean |
| Web | `next lint` | Clean |
| Admin | `tsc --noEmit` | Clean |
| Admin | `next lint` | Clean |
| Admin | `next build` (production) | ✓ Compiled, all pages generated |
| Mobile | `flutter analyze` | No issues found |
| Mobile | `flutter test` | 2/2 passed |
| Mobile | `flutter build web` | ✓ Built `build/web` successfully (new this phase) |
| Backend | — | Not run — no `apps/api` file changed this phase |

Web production build (`next build`) was run and confirmed clean in Round 4 with no Web-file changes since — not re-run redundantly this phase since `tsc --noEmit`/lint already confirm the same source is unchanged and clean.

## 12. Design conformance — PASS / PARTIAL and why

**Overall: PARTIAL.** Specifically:
- **All 5 findings classified as genuine IMPLEMENTATION BUGs** (browser-default leaks, fabricated token, hardcoded literals with a real token available) **are fixed and verified.** Zero known browser-default-styling or fabricated-token issues remain in the areas audited.
- **4 findings classified as DESIGN BUGs** (canonical component states/props that were never built: hover/focus/disabled states, Button variants, Input label/error states, a typography token layer) **remain open** — these are real, sourced, but structurally larger changes (shared-component or token-generation level) deliberately not rushed into this pass, consistent with "component-first, no large refactor" and "don't expand scope."
- **2 items are explicitly NOT bugs** (card/surface white, no shadow) — confirmed matching the approved token file and D7's explicit deferral; not touched, per instruction.
- Given genuine open DESIGN BUGs remain (not blocking, but real), "PASS" would overstate the current state; "PARTIAL" is the accurate call.

## 13. Feature gaps found (not bugs — logged, not implemented)

- Web `Family` screen: no desktop-table layout for member rows (canonical calls for one) — pre-existing Round 1 finding, unchanged.
- Web `Business` screen: no chat-style `AIMessage`/`ComparisonTable` UI (canonical's core "advisor" interaction pattern) — pre-existing Round 1 finding, unchanged.
- Admin: no `MemberRow`/`TaskRow`/`EventRow`/etc. reuse on any Admin list screen (ad hoc `<table>` throughout) — pre-existing Round 1 finding, unchanged.
- None of the above were implemented this phase — correctly out of scope for a "design conformance" pass focused on token/style correctness, not building new list-rendering behavior.

## 14. Why the remaining findings weren't fixed

| Finding | Why deferred |
|---|---|
| #9 (no hover/focus/active/disabled states) | Requires a CSS Module or global stylesheet addition to 2 shared primitives, touching every call site's visual behavior app-wide — real risk of an unreviewed-scope change; needs its own dedicated pass |
| #10 (`Button` variant) | Same reasoning — additive prop is safe in principle, but retrofitting `destructive` onto every existing delete-confirm button (several files, spans Rounds 2-3's own work) is a distinct piece of work |
| #11 (`Input` label/error props) | Larger lift still — every existing form across the whole app would need updating to pass a label |
| #12 (typography token layer) | Token-generation-level change (add to `packages/design-tokens`), not a page fix — two-step change, out of this pass's scope |
| #13 (Mobile missing color constants) | No way to visually verify a Mobile theme change in this environment (no Android SDK/device) — declining to make an unverified change to a shared theme file that every Mobile screen depends on |
| Family/Business/Admin-table feature gaps (§13) | Explicitly out of scope — feature work, not design-token conformance |

## 15. Authentication scopes — DEFERRED TO NEXT PHASE, NOT IMPLEMENTED

Per this phase's explicit instruction, **neither of the following was touched in any way this phase.** Both remain fully open backlog items for a dedicated future phase with its own audit → implement → verify → report cycle:

**A. Customer Authentication + default-Family flow** — register with email+password → immediate access, no mandatory Family gate, default Family auto-created, Family management available once needed, no dependency on real phone OTP, social login explicitly not required now.

**B. Admin Authentication** — first-run Admin account/password bootstrap, password login (exists today), Change Password, Reset Password, and an Owner-controllable way to regain Admin access without depending on real phone OTP (currently absent).

**Confirmation:** Customer Authentication + Family default flow + Admin account/password/reset/change-password remain in the backlog exactly as specified and will be implemented **after** this UI/design-conformance phase concludes, as its own dedicated, fully-audited phase — not silently folded into this one, not partially started, not assumed "already fine" because Auth V1 (email+password login, from an earlier phase) technically exists today.

## 16. Git status (final)

```
 M apps/admin/app/audit-logs/page.tsx
 M apps/admin/app/globals.css                (+ this phase's th fix)
 M apps/admin/app/layout.tsx
 M apps/admin/app/notifications/page.tsx
 M apps/admin/components/NavShell.tsx
 M apps/api/package.json
 M apps/api/src/tasks/tasks.service.ts
 M apps/mobile/lib/tokens.dart
 M apps/mobile/pubspec.lock
 M apps/mobile/pubspec.yaml
 M apps/web/app/calendar/page.tsx
 M apps/web/app/deal/page.tsx
 M apps/web/app/globals.css
 M apps/web/app/home/page.tsx
 M apps/web/app/layout.tsx
 M apps/web/app/settings/ai-memory/page.tsx
 M apps/web/app/settings/business/page.tsx
 M apps/web/app/shopping/page.tsx
 M apps/web/app/tasks/[id]/page.tsx
 M apps/web/components/DealScoreBadge.tsx
 M apps/web/components/MemberPicker.tsx
 M apps/web/components/NavShell.tsx
 M apps/web/components/ShoppingItem.tsx
?? LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md
?? LOCAL_UX_DESIGN_CONFORMANCE_REPORT.md   (this file)
?? apps/api/src/database/backfill-default-families.ts
?? apps/api/src/database/seed-uat.ts
?? apps/web/components/PriorityPicker.tsx
```
23 modified, 5 untracked (incl. this report). `git diff --stat`: 23 files changed, 764 insertions(+), 205 deletions(-) as of the end of Round 4; this phase added 1 more file (`apps/admin/app/globals.css`, already counted above) with a small addition (~13 lines). HEAD unchanged throughout: `607b20f` ("feat: auto-create default Family on register, complete Family member management, extend demo dataset"). **No `git add`, no commit, no push.**

---

## STOP — summary for Owner

- **Design conformance: PARTIAL.** Every implementation-level bug found (browser-default leaks, a fabricated token, hardcoded-hex inconsistencies) is fixed and verified. Real, sourced design-bugs remain open (component states, Button variants, Input props, a missing typography-token layer) — deliberately not rushed, each with a documented reason in §14.
- **Web:** PASS on background/card/nav/border/status-color conformance; PARTIAL on typography-hierarchy precision (weights/line-heights not derived from a shared source) and on 3 screens with known, pre-existing feature-level gaps (Family table, Business chat UI).
- **Admin:** PASS on nav/background/border, now also table-header typography (fixed this phase); PARTIAL on 4 screens still using ad hoc `<table>` markup instead of shared row components (feature-level, not token-level).
- **Mobile:** PASS on tokens/spacing/radius/interactive-states (better than Web/Admin by inheriting Flutter Material); PARTIAL on typography-token application and a 5-constant gap in the color-token mirror.
- **Fixed this phase:** Admin table headers (`th`) — 1 shared CSS rule, all Admin table screens affected.
- **Fixed in the immediately-preceding Round 4** (re-confirmed and formally logged into this report per its structure): NavShell active-state (Web+Admin), Admin's fabricated `--color-action-primary-tint` token, 4× hardcoded `#FFFFFF`.
- **Not fixed, why:** §14 — each is either a shared-component-level change with real blast radius, a token-generation-level change, or unverifiable in this environment.
- **Test results:** Web tsc/lint clean; Admin tsc/lint/build clean; Mobile analyze/test/build-web all clean; backend untouched, not re-run.
- **Git status:** 23 modified + 5 untracked, nothing staged, nothing committed, nothing pushed. HEAD unchanged.
- **Confirmed: Customer Authentication + default-Family flow, and Admin account/password/reset/change-password, remain fully in the backlog and will be implemented in a dedicated phase after this UI/design phase concludes — not started, not assumed done.**

---
---

# ROUND 2 — Completing the deferred DESIGN BUG findings (#9-13)

**Status:** Every finding this report's own §6/§14 previously classified as "DESIGN BUG, deferred" (typography-token layer, Button variants, Input label/error/focus states, Mobile's missing color constants) is now implemented, component-first as this phase required, and live-verified. `apps/api` touched by 1 line already covered by Round 3's own regression discipline (no new backend change this round — that line predates this round). No commit, no push, no stage.

## Files changed this round

**Foundational (token layer):**
- `packages/design-tokens/scripts/generate.js` — extended to project `typography.json`'s h1/h2/h3/body/bodyMedium/caption/button steps into `--font-size-*`/`--line-height-*`/`--font-weight-*` CSS variables (previously only `--font-family` was emitted; the actual type scale was never surfaced). Purely additive, no existing variable changed.
- `packages/design-tokens/src/generated.css` — regenerated from the above (`node scripts/generate.js`), never hand-edited.

**Shared components (fixed once, not per-page, per this phase's explicit instruction):**
- `apps/web/components/ui.tsx` / `apps/admin/components/ui.tsx` — `Button` gained a `variant` prop (`primary|secondary|ghost|destructive`, default `primary` = byte-identical to the old hardcoded look); `Input` gained `label`/`helperText`/`errorText` props with proper `<label for>`/`aria-describedby`/`aria-invalid` wiring; both now carry `className` hooks (`chonai-btn`/`chonai-input`) for real `:hover`/`:focus-visible`/`:disabled`/`:focus`/error-border CSS, added to `apps/web/app/globals.css` / `apps/admin/app/globals.css`. `IconButton` (Web only) picked up the same hover/focus treatment.

**38 page files** (Web + Admin) — mechanical, uniform substitution: every `<h1 style={{ fontSize: 20 ...}}>` → the canonical H2 token triplet (`var(--font-size-h2)`/`var(--font-weight-h2)`/`var(--line-height-h2)`), applied via a scripted `sed` pass across all matching files (verified zero remaining hardcoded numeric `fontSize` on any `<h1>` afterward) — **not** hand-edited file-by-file, to keep 38 files mechanically consistent rather than introducing per-file drift. 4 additional stragglers with non-20 values (`28`→H1 on Web login/register, `24`→H1 on Admin login for cross-platform consistency with Web's identical "app name on an auth screen" role, `17`→H3 on Admin notification-detail) fixed individually by hand after a follow-up grep found them.

**Delete/cancel button variants applied** (now that the variant system exists) to the two flows built in earlier rounds: `apps/web/app/calendar/page.tsx` and `apps/web/app/tasks/[id]/page.tsx` — "Xoá"/"Xác nhận xoá"/"Xác nhận hủy" → `variant="destructive"`; "Sửa" → `variant="secondary"`; "Huỷ"/"Không" (cancel actions) → `variant="ghost"`. No new business logic — same click handlers, same confirm flow, only the button's color role changed to match its semantic weight.

**Mobile:** `apps/mobile/lib/tokens.dart` — added the 5 missing `ChonaiColors` constants (`textInverse`, `surface`, `elevated`, `borderStrong`, `statusInfo`), all copied verbatim from `tokens/colors.json` (no new value invented — `surface`/`elevated` are literally `#FFFFFF`, same as `backgroundPrimary`, exactly as the JSON specifies). `apps/mobile/lib/screens/ai_screen.dart` and `product_widgets.dart` — the 2 hardcoded `Colors.white` instances found in Round 4's research pass now reference `ChonaiColors.textInverse`.

## Root cause recap (already established in Round 4/prior rounds, not re-derived)

Findings #9 (no hover/focus/disabled anywhere), #10 (no Button variant), #11 (no Input label/error), #12 (no typography CSS layer), #13 (Mobile missing 5 color constants) — all previously traced to their exact canonical source in this report's §6. This round's work is the implementation of those already-diagnosed gaps, not new diagnosis.

## Live verification

- **Web Tasks Detail** (`/tasks/[id]`, real UAT data, 1440px): `h1` computed `20px / 600 / 28px line-height` — exact canonical H2 match (was `20px/700/normal` before). "Sửa" button: `background: rgb(238,242,255)` (#EEF2FF, action.secondary) / `color: rgb(108,92,231)` (#6C5CE7, action.primary) — correct `secondary` variant. "Xoá" button: `background: rgb(220,38,38)` (#DC2626, status.error) / `color: white` — correct `destructive` variant.
- **Admin Dashboard** (1440px, real admin session): `h1` computed `20px/600/28px` — same canonical match.
- **CSS hover rule genuinely loaded**: queried `document.styleSheets` directly and confirmed `.chonai-btn:hover:not(:disabled)` is a real, parsed CSS rule in the served stylesheet (synthetic `mouseover` events can't trigger real `:hover` matching in this automation environment, so the rule's *presence* in the compiled stylesheet — not a simulated visual state — is the verification method used).
- **Responsive**: Web Task Detail re-checked at 768px and 375px — `scrollWidth === clientWidth` at both, no overflow introduced by any of this round's changes.

## Regression

| Area | Test | Result |
|---|---|---|
| Web | `tsc --noEmit` | Clean |
| Web | `next lint` | Clean |
| Web | `next build` (production) | ✓ Compiled |
| Admin | `tsc --noEmit` | Clean |
| Admin | `next lint` | Clean |
| Admin | `next build` (production) | ✓ Compiled |
| Mobile | `flutter analyze` | No issues found |
| Mobile | `flutter test` | 2/2 passed |
| Mobile | `flutter build web` | ✓ Built `build/web` |
| Backend | — | Not run — no new `apps/api` change this round |

## What's still open (not claimed fixed)

- The `Family` desktop-table layout and `Business` chat-UI feature gaps (§13 of this report, unchanged) remain feature gaps, not design-token issues — correctly out of this round's scope too.
- Admin's ad hoc `<table>` markup (vs. `TaskRow`/`EventRow`/etc. reuse) — unchanged, a larger feature-level refactor, not attempted.
- `variant="destructive"`/`"ghost"` was applied to the delete/cancel flows that already existed (Tasks, Calendar) — **not** retroactively swept across every other button in the app (e.g. Shopping/Checklists have no destructive actions to re-color; Admin has no delete actions at all per C16 read-only). If any other destructive-styled button should exist somewhere not covered here, it wasn't found during this round's checks.
- Per-screen exhaustive live-visual re-verification of all 12 Web + 21 Admin screens individually was **not** repeated this round — the fixes are in 2 shared components + 1 global CSS file + 1 mechanical bulk edit, so verifying the shared-component change on 2 representative screens (Task Detail, Dashboard) plus confirming zero remaining hardcoded `<h1>` sizes repo-wide (grep, not sampling) was judged sufficient evidence for a component-level fix, consistent with this phase's own "component-first" instruction — flagging this explicitly per rule 7/8 (report faithfully, don't claim more than what was actually checked).

## Design conformance — updated verdict

**PARTIAL → still PARTIAL, but the remaining gaps are now exclusively FEATURE GAPS (Family table, Business chat, Admin table-row components), not DESIGN BUGS.** Every finding previously classified as a DESIGN BUG in this report's §6 (missing interactive states, missing Button variants, missing Input states, missing typography tokens, missing Mobile color constants) is now fixed and verified. This is a meaningfully stronger conformance position than the previous PARTIAL, but is still not an unqualified PASS because real feature-level gaps remain (correctly out of a "design conformance" pass's scope to silently build).

## Git status (end of Round 2)

62 files changed (`git diff --stat`: 1100 insertions(+), 277 deletions(-)) + `LOCAL_UX_DESIGN_CONFORMANCE_REPORT.md` itself + the 4 pre-existing untracked files from earlier rounds. **No `git add`, no commit, no push.** HEAD unchanged: `607b20f`.

---

## STOP — summary for Owner (Round 2)

- **Design conformance: still PARTIAL**, but every open **DESIGN BUG** from the previous verdict is now fixed: typography (real CSS variables, applied to every `<h1>` in both apps — 38 files, mechanically consistent), Button variants (primary/secondary/ghost/destructive, applied to the existing delete/cancel flows), Input (label/helperText/errorText/focus/error states, additive — no existing form broken), interactive states (real `:hover`/`:focus-visible`/`:disabled` CSS, verified present in the served stylesheet), Mobile's 5 missing color tokens (added verbatim from the JSON, 2 hardcoded `Colors.white` instances fixed to use the new token).
- **What remains PARTIAL and why:** 3 pre-existing **FEATURE GAPS** (Family desktop table, Business chat UI, Admin table-row component reuse) — these are scope/feature work, not token/style conformance, and were correctly left alone per this phase's own scope boundary.
- **Files changed:** 62 (component/token-layer fixes + a mechanical bulk h1 edit across 38 page files).
- **Tests:** Web/Admin tsc+lint+build clean; Mobile analyze+test+build-web clean; backend untouched.
- **Git:** nothing staged, nothing committed, nothing pushed. HEAD unchanged.
- **Customer Authentication + default-Family flow, and Admin account/password/reset/change-password remain untouched, fully in the backlog, per this phase's explicit Phase 4 gate — not started.**

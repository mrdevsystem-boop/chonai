# CHỌNAI — Design System Extension Log (`docs/design.md`)

This file is the **UI/UX step's** running record across features (Step 2 of the pipeline
in `docs/AGENTIC_PROCESS.md`). It does not redefine or duplicate the canonical design
system — `docs/CHONAI_CODING_PACK/01_DESIGN/` (tokens, `Component Library.dc.html`,
`COMPONENT_SPEC.md`, `User Web.dc.html`/`Admin Web.dc.html`/`Mobile.dc.html`) remains the
source of truth for anything already specified there. Each section below is a delta:
what a specific feature needs, which existing components/tokens cover it, and exactly
what (if anything) is genuinely new.

This is the first entry — `docs/features/` had exactly one feature (`accept-invitation`)
at the time this file was created.

---

## Feature: `accept-invitation` (2026-09-12)

**Source:** `docs/features/accept-invitation/USE_CASES.md` (BA doc, all 12 use cases,
Owner decisions locked 2026-09-12). Also read: `apps/web/app/family/page.tsx`,
`apps/web/app/auth/login/page.tsx`, `apps/web/app/auth/register/page.tsx`,
`apps/web/app/notifications/page.tsx`, `apps/web/app/checklists/[id]/page.tsx`,
`apps/web/components/{ui.tsx,MemberRow.tsx,NavShell.tsx}`, `apps/web/app/globals.css`,
`packages/design-tokens/src/generated.css`, all five `01_DESIGN/tokens/*.json`,
`COMPONENT_SPEC.md`, `User Web.dc.html` (`inviteMember` modal entry).

**Ground-truth check before designing:** `Toast`/`Snackbar` are named in
`COMPONENT_SPEC.md`/`Component Library.dc.html` but are **not implemented** in
`apps/web/components/ui.tsx` today — only `Button`, `Input`, `Card`, `EmptyState`,
`ErrorState`, `IconButton`, `Skeleton` are shipped. Per the standing rule ("code is
ground truth for what exists today"), this feature's design does not assume Toast
exists — see the copy-confirmation note under UC-01 below. Also confirmed: the token
system is **light-mode only** today — `packages/design-tokens/src/generated.css` has a
single `:root` block with no `prefers-color-scheme`/`[data-theme]` overrides anywhere in
the app. This is a pre-existing, app-wide gap, not something to fix inside this feature —
see "Light/dark mode" at the end of this section.

### Routing decision

New dynamic route: **`apps/web/app/invite/[token]/page.tsx`**. This matches the existing
`[id]` dynamic-segment convention already used by `apps/web/app/checklists/[id]/page.tsx`
and `apps/web/app/tasks/[id]/page.tsx` — no new routing pattern invented. The page is
wrapped in the existing `<NavShell>` chrome, same as every other authenticated screen
(`family`, `tasks/[id]`, `notifications`), consistent with Owner decision 2 (no
auth-free "peek" — this screen is authenticated like everything else in the app, so it
gets the same chrome as everything else, not a bespoke full-screen takeover).

### 1. UC-ACCEPTINV-01 — Sender's shareable link (extends `/family`)

**Where:** `apps/web/app/family/page.tsx`, inside the existing `canInvite` block, directly
below the current `inviteStatus` line ("Đã gửi lời mời."). Purely additive — the existing
phone-entry form and its success text are unchanged (AC4).

**Reused components:** `Input` (as a read-only field — it already accepts arbitrary
`InputHTMLAttributes`, so `readOnly` works with zero changes to `ui.tsx`), `Button`
variant `secondary`.

**New copy needed (Vietnamese only):**
- Link field value: `https://<web-origin>/invite/<token>` (exact origin resolution is a
  Frontend/SA concern, not a design one).
- Button label: **"Sao chép liên kết"**.
- Expiry caption (font: `--font-size-caption`/`--line-height-caption`, color
  `--color-text-tertiary`, matching `MemberRow`'s phone sub-line treatment): **"Liên kết
  hết hạn sau 7 ngày."** (or, if the exact `expiresAt` is available to the client, a
  concrete date — either is fine; the placeholder relative wording already exists in
  `User Web.dc.html`'s `inviteExpiryNeutral` key, so the relative phrasing is the
  established default, not new copy).

**Copy-confirmation feedback:** since `Toast` isn't shipped in code, do **not** block this
feature on implementing it. Swap the button's own label to **"Đã sao chép!"** for ~2
seconds after a successful `navigator.clipboard.writeText`, then revert — a same-element
state change, no new component, no dependency on an unshipped one.

**Layout:** inline block in the existing single-column flow already used by the invite
form; reflows exactly as that form already does across 1440/768/375 via `NavShell`'s
existing sidebar-collapse — no separate breakpoint logic needed.

**States:** default (link + button), copied (button label swap above), same
disabled/hover/focus states `Button`/`Input` already define in `globals.css`
(`.chonai-btn*`/`.chonai-input*`) — nothing new.

### 2. UC-ACCEPTINV-02 — Auth hand-off preserving the token

No new screen. `login/page.tsx` already supports `?returnTo=`; `register/page.tsx` needs
the same handling added (Frontend/SA scope, not a design change — copy and layout of both
pages stay byte-identical to today). The only design-relevant point: the invite link
itself (`/invite/<token>`) is what gets URL-encoded into `returnTo`, exactly like any
other protected route already does via `NavShell`'s own guest "Đăng nhập" link pattern
(`?returnTo=${encodeURIComponent(pathname)}`) — same mechanism, reused, not reinvented.

### 3. UC-ACCEPTINV-03 — Invitation preview/confirm screen (new)

**Route:** `/invite/[token]`, inside `NavShell`.

**Layout container:** `<div style={{ padding: "var(--spacing-16)", maxWidth: 480, margin: "0 auto" }}>` —
identical container pattern to `checklists/[id]/page.tsx` (`maxWidth: 480`, same padding
token), which also happens to match `COMPONENT_SPEC.md`'s `Modal` "confirmation" max-width
(480px) — a coincidental but reassuring consistency, not a new value invented for this
feature.

**Loading state:** `Skeleton` (matches every other detail screen's `!data && !error`
branch).

**Loaded / pending state — inside a `Card`:**
- Heading (`--font-size-h2`/`--line-height-h2`/`--font-weight-h2`): **"Bạn được mời tham
  gia {family.name}"**.
- Optional body line (`--font-size-body`, `--color-text-secondary`), shown only if the
  API returns an inviter name (UC-03 marks this "nice-to-have, not required" — omit the
  line entirely rather than showing a placeholder like "Không rõ" when absent): **"Người
  mời: {inviterDisplayName}"**.
- Button row, `gap: var(--spacing-12)` (same gap already used in `family/page.tsx`'s
  invite form): `Button` variant `primary` **"Chấp nhận"**, `Button` variant `ghost`
  **"Từ chối"**. At <768px, stack the two buttons vertically (`flexDirection: column`)
  instead of row — a plain reflow, not a new pattern.

**Accessibility:** the Card's heading is a real `<h1>`/`<h2>` (matches every other
screen's single top-level heading level pattern), buttons already meet `--touch-target-min`
via the existing `Button` styles — nothing extra needed.

**Refresh-safety (AC1):** this is a pure `GET` render — no mutation on load, matching
every other detail page's `useEffect(load, [...])` pattern (`checklists/[id]`,
`tasks/[id]`).

### 4. UC-ACCEPTINV-04 / -09 — Accept success states (same route, new render branch)

Same `Card`, same container — the page transitions from "pending" to a **success** render
branch after a successful Accept call. Two distinct copies, same visual shape (per BA's
explicit intent that they read as different outcomes but neither reads as an error):

- First-time join (UC-04): **"Bạn đã tham gia {family.name}"**, body caption "Đang chuyển
  đến Trang chủ..." (`--color-text-tertiary`).
- Already-a-member (UC-09): **"Bạn đã là thành viên của {family.name}."** — same layout,
  distinct string, so the recipient isn't misled into thinking something new happened.

**Important correction against this task's own brief:** my assignment described "4
exception states... expired, already-used, invalid token, already-member" as if all four
needed `ErrorState` copy. The BA doc is explicit and unambiguous that UC-09
(already-a-member) is a **success** state, not an error ("Treated as a success state, not
an error... so the recipient isn't confused about whether something changed" —
UC-ACCEPTINV-09). I followed the BA doc, not the compressed brief, since the locked
use-case doc is the authoritative source and leaves no actual ambiguity here — flagging
this explicitly rather than silently picking one. **This is only 3 true `ErrorState`
exceptions (UC-06/07/08) plus this 4th, success-framed case (UC-09).**

**Redirect UX (technical default, not a product decision):** show the success `Card` with
a primary `Button` **"Tiếp tục ngay"** (→ `router.push("/home")` immediately on click) AND
auto-redirect after ~3 seconds as the passive fallback matching BA's "then redirects to
`/home`" wording. Giving the user an explicit control avoids a WCAG-unfriendly forced-timing
redirect while still satisfying the "then redirect" requirement — same category of
undocumented-but-reasonable numeric default this codebase already accepts elsewhere (e.g.
`NavShell`'s 768/1024 breakpoints, comment: "chosen here as an ordinary, industry-standard
technical default").

### 5. UC-ACCEPTINV-05 — Decline

Tapping "Từ chối" opens the existing native `confirm(...)` pattern already used for
destructive/meaningful actions elsewhere in this exact file's sibling screen
(`family/page.tsx`'s `onRemoveMember`: `confirm(\`Xóa ${...} khỏi gia đình?\`)`) — reused
verbatim as a pattern, new string: **"Từ chối lời mời này?"**. On confirm, same success-
shaped `Card` branch as above, copy: **"Bạn đã từ chối lời mời."**, same "Tiếp tục
ngay"/auto-redirect-to-`/home` treatment as UC-04.

### 6. UC-ACCEPTINV-06/07/08 — Exception states (3 true `ErrorState` variants)

Same route, same container — the page's "loaded" state resolves to one of these instead
of the pending Card. All three reuse the existing `ErrorState` component
(`{ message, onRetry? }`) **without** `onRetry` (per BA: retrying doesn't help a dead
link), composed with a plain `Link` back to `/home` underneath — no change to
`ErrorState`'s contract, just composition:

```
<ErrorState message="<one of the three strings below>" />
<div style={{ textAlign: "center", marginTop: "var(--spacing-16)" }}>
  <Link href="/home">Về trang chủ</Link>
</div>
```

| Case (UC) | Trigger | Vietnamese copy |
|---|---|---|
| Expired (06) | `expiresAt < now` | **"Lời mời đã hết hạn."** |
| Already used / no longer pending (07) | status `ACCEPTED`/`DECLINED`/`REVOKED` | **"Lời mời này đã được sử dụng hoặc không còn hiệu lực."** |
| Invalid / unknown token (08) | token matches no row | **"Không tìm thấy lời mời này."** |

Each string is distinct (BA's AC requirement that Tester can assert on exact copy per
case, not one generic message).

### 7. UC-ACCEPTINV-10 — Pending Invitations list (extends `/family`)

**Where:** new section in `apps/web/app/family/page.tsx`, below the existing member list,
gated by the same `canInvite` (OWNER/ADMIN) check already computed on that page — no new
guard concept.

**Heading:** `<h2>` styled with `--font-size-h3`/`--line-height-h3`/`--font-weight-h3`
(sub-section, one level under the page's own `h1`): **"Lời mời đang chờ"**.

**Row layout — composition, not a new Component Library entry:** `MemberRow`'s props
(`userId`/`displayName`/`role`) don't fit an invitation's shape (phone/expiry/status,
no user yet). Rather than add a new named component, reuse the *exact same row style
values* `MemberRow` already established — `display:flex; justify-content:space-between;
align-items:center; padding: var(--spacing-16); borderBottom: 1px solid
var(--color-border-default); gap: var(--spacing-12)` — as inline page-level JSX. This
keeps every row on the page visually identical (members and pending invitations look like
one family of rows) without registering a second component for what both
`COMPONENT_SPEC.md` and this feature's own scope treat as a one-off page section.

**Row content:**
- Left: masked phone (mirrors the existing `invitedPhoneLastFour` convention already used
  in `invite()`'s audit metadata — e.g. `•••• 1234`; exact masking format is a
  Backend/SA/Frontend call, this doc only fixes the *placement and style*, matching
  `MemberRow`'s own name/phone two-line block: name-weight line + `--color-text-tertiary`
  caption line).
- Right: expiry caption (`--font-size-caption`, `--color-text-tertiary`) plus, if
  UC-11 is included, a "Hủy" button styled identically to `MemberRow`'s existing "Xóa"
  button (`chonai-btn` base class, `border: 1px solid var(--color-status-error)`, `color:
  var(--color-status-error)`, `font-size: 12px`, `padding: 4px 8px`) — same visual
  language for "remove a member" and "cancel an invitation," since both are
  family-management destructive-ish actions.

**States:**
- Loading: `Skeleton` (same as the member list above it).
- Empty: `EmptyState` message **"Không có lời mời nào đang chờ."** (BA's own suggested
  copy, used verbatim).
- Error: `ErrorState` **with** `onRetry` this time — unlike the dead-link screens, a
  failed list fetch is meaningfully retryable.

**Layout:** same single main-content column as the member list above it; no separate
breakpoint logic — it reflows exactly as `MemberRow`'s own rows already do today at
375/768/1440 via `NavShell`.

### 8. UC-ACCEPTINV-11 — Revoke (flagged optional extension, included)

Tapping "Hủy" opens the same native `confirm(...)` pattern again: **"Hủy lời mời này?"**
— identical mechanism to UC-05's decline confirm and to `family/page.tsx`'s existing
`onRemoveMember` confirm. No new UI surface beyond the button described above.

### Component/token summary — what's reused vs. genuinely new

**Reused, unchanged:** `Card`, `Button` (`primary`/`secondary`/`ghost` variants),
`Input` (as a read-only field — no prop changes needed), `EmptyState`, `ErrorState`,
`Skeleton`, `Link` (Next.js), the native `confirm()` pattern, `NavShell`, all typography
tokens (`--font-size-h1/h2/h3/body/caption`, matching weights/line-heights), all spacing
tokens (`--spacing-4` through `--spacing-48`), `--radius-md`/`--radius-lg`,
`--color-text-primary/secondary/tertiary`, `--color-status-error`,
`--color-border-default`, `--color-action-primary/secondary`, `--touch-target-min`.

**Genuinely new:** zero new components. The only new artifact is one new **route**
(`/invite/[token]/page.tsx`), which is a page, not a Component Library entry, and follows
the project's existing dynamic-route convention exactly. No new design tokens were
required anywhere in this feature — every value above already exists in
`packages/design-tokens/src/generated.css`.

**Not flagged as "new pattern"** — this feature introduces no UI pattern that doesn't
already exist somewhere in the shipped app (detail-page-with-Skeleton/ErrorState,
row-list-with-Empty/ErrorState, native-`confirm()` destructive actions, `returnTo`
auth hand-off) — it is pure composition and reuse, matching the standing rule to prefer
composition over new components.

### Light/dark mode

No new tokens were introduced, so there is nothing feature-specific to define for dark
mode. Separately and factually: **the entire app is light-mode-only today** —
`packages/design-tokens/src/generated.css` defines exactly one `:root` block with no
`prefers-color-scheme` or `[data-theme]` overrides anywhere in `apps/web` or `apps/admin`.
This is a pre-existing, app-wide gap that predates this feature and is out of scope to fix
here; every screen/state above references only existing token names, so it will inherit
dark mode automatically and consistently with the rest of the app whenever/if dark mode is
added system-wide.

### Animation

`globals.css` today defines no transition/keyframe/duration tokens at all — only
non-animated `:hover`/`:focus-visible`/`:disabled` state changes via `filter`/`outline`/
`opacity` on `.chonai-btn*`/`.chonai-input*` (confirmed by reading the file in full). This
feature adds nothing beyond that same, already-established, non-animated interaction
vocabulary — no new transition durations/easings are introduced or needed.

### Accessibility

- All buttons meet `--touch-target-min` (44px) via the existing `Button`/`chonai-btn`
  styles — no custom sizing anywhere in this feature.
- The masked-phone/expiry row content in the Pending Invitations list conveys state via
  text, not color alone (same principle `COMPONENT_SPEC.md` already requires for
  `NotificationRow`/`ShoppingItem`).
- The three `ErrorState` messages are each specific and actionable (a "Về trang chủ" link
  is always offered), matching `COMPONENT_SPEC.md`'s own `ErrorState` accessibility note
  ("specific and actionable, not just 'Something went wrong'").
- No icon-only controls are introduced by this feature that lack a text label — "Sao chép
  liên kết," "Chấp nhận," "Từ chối," "Hủy," "Tiếp tục ngay" are all always rendered as
  visible button text, not icons.

---

## Feature: `home-guest-content` (2026-09-13)

**Source:** `docs/features/home-guest-content/USE_CASES.md` (BA doc, draft 2, final —
Owner decisions locked 2026-09-13; Interpretation A only, Interpretation C explicitly
deferred/out-of-scope). Also read in full: `apps/web/app/home/page.tsx` (both the current
guest branch, lines 73–90, and the existing authenticated `family &&` Deal/Doanh nghiệp
teaser-card pattern, lines 135–165), `apps/web/components/ui.tsx` (`Card`/`EmptyState`
exact exports), `docs/CHONAI_CODING_PACK/01_DESIGN/COMPONENT_SPEC.md`'s `Card` entry
(`Rows & Cards` section: props `padding, onPress`; variants `default, interactive`;
radius `lg` (12px), padding 16px), and `01_DESIGN/tokens/*.json`.

**Ground-truth check before designing:** the authenticated-with-family branch of this
same file (lines 135–165) already contains, twice, exactly the pattern this feature
needs: a small uppercase label `<div>` (`fontSize:12, fontWeight:600, color:
"var(--color-text-tertiary)"`) immediately followed by a `<Link href={...}
style={{textDecoration:"none", color:"inherit"}}>` wrapping a `<Card>` whose contents are
a flex row (`justifyContent:"space-between", alignItems:"center"`) — title on the left
(`fontWeight:600`) with a one-line subtitle underneath (`fontSize:13,
color:"var(--color-text-tertiary)"`), and a bare `→` on the right. `Card` is used at its
spec-default variant (no `onPress`/`interactive` prop) exactly as it already is at lines
139 and 154 — the surrounding `<Link>` supplies the click affordance, not the component,
so this stays consistent with the shipped code, not just the spec. This task's entire job
is applying that exact, already-shipped composite to two more pillars (AI, Gia đình) and
placing all four for guests — **zero new visual language**.

### Placement decision

New guest-only section added directly below the existing guest `EmptyState` +
`"Đăng nhập →"` block (`apps/web/app/home/page.tsx` lines 73–90), which stays **byte-for-
byte unchanged** per the Owner's locked "kept exactly as-is" decision (USE_CASES.md,
Owner decisions locked #2). The new section reuses the identical guard condition already
governing that block — `!isAuthenticated && !familyLoading` — rather than inventing a
second guest-detection condition. It renders as a sibling block after it, still before the
`(tasks || family)` grid (which never renders for a guest with no family today and is
untouched by this feature).

### UC-HOMEGUEST-01 — Guest pillar-highlight cards section

**Layout — reuse decision, justified against what's already there:** BA's AC5 requires
reusing "the existing `repeat(auto-fit, minmax(300px,1fr))` responsive grid pattern
already used elsewhere on this same page (lines 101–110)." The authenticated section uses
that grid to split two *different content types* into two columns (left: tasks/events;
right: AI suggestion chips stacked above the Deal/Doanh nghiệp label+Card pairs). A guest
has no tasks/events/AI-suggestion data, so there is nothing for a second column to hold —
recreating that two-column split would mean inventing an empty left column for no reason.
Instead, this feature applies the **same grid declaration directly across the 4
pillar-card stacks themselves** (each "stack" = one uppercase label + one Link-wrapped
Card, i.e. the same unit already used for Deal/Doanh nghiệp): a flat `display:grid;
gridTemplateColumns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--spacing-16)`
container holding all four stacks as grid items. This is the identical CSS rule, reused
verbatim, applied one level flatter than the authenticated case — not a new grid pattern,
just skipping a nesting level that only existed there because of unrelated content-type
separation. Container padding matches the same convention already used for this page's
other content blocks: `padding: "0 var(--spacing-16) var(--spacing-16)"`, with
`marginTop: "var(--spacing-16)"` above it (or an outer wrapper with that top spacing) so
it reads as a clearly separate section below the CTA, not crowding it — a spacing-token
choice, not a new value.

**Responsive behavior at the project's three breakpoints (1440/768/375), same mechanism
as the existing grid, no new breakpoint logic:**
- **1440px:** page content width comfortably fits multiple ≥300px tracks — the four
  stacks lay out across the row (2–4 per row depending on exact content width after
  `NavShell`'s sidebar), matching how the existing grid already behaves for wide viewports
  elsewhere on this page.
- **768px:** typically 2 columns (2×2), matching `NavShell`'s own 768px sidebar-collapse
  threshold already referenced by this page's existing responsive comment (lines 92–100).
- **375px:** collapses to 1 column — a single 300px+ track cannot fit two side by side —
  identical to how the existing grid already degrades on real phone widths per that same
  comment. No horizontal overflow, no hardcoded breakpoint.

**The four cards, in the Owner-locked order (USE_CASES.md UC-HOMEGUEST-01 AC8):**

| # | Uppercase label | Card title | Card subtitle (one line) | Link target | Copy status |
|---|---|---|---|---|---|
| 1 | `KHÁM PHÁ AI` | **Khám phá AI** | *"Trợ lý AI gợi ý và hỗ trợ, giúp việc nhà nhẹ nhàng hơn."* | `/ai` | **New**, this doc |
| 2 | `DEAL DÀNH CHO BẠN` | **Deal Radar** | *"Theo dõi giá, cảnh báo khi có deal tốt"* | `/deal` | **Reused verbatim** from `home/page.tsx:137–146` |
| 3 | `GIA ĐÌNH` | **Gia đình** | *"Quản lý thành viên, việc nhà và lịch chung cho cả gia đình."* | `/family` | **New**, this doc |
| 4 | `DOANH NGHIỆP` | **Doanh nghiệp** | *"Giải pháp phần mềm cho doanh nghiệp của bạn"* | `/settings/business` | **Reused verbatim** from `home/page.tsx:150–158` |

The two new labels (`KHÁM PHÁ AI`, `GIA ĐÌNH`) follow the existing `DOANH NGHIỆP`
precedent — label = the card title in uppercase — rather than the `DEAL DÀNH CHO BẠN`
precedent (a distinct tagline), since that is the lower-risk, more literal reuse of an
already-shipped convention and both precedents already coexist on this same page today.
The two new subtitles are one line each, similar length/tone (action + benefit framing)
to the two existing ones, per BA's AC8 ("copy consistent in tone/length with the existing
authenticated Deal/Doanh nghiệp cards"). All four cards render with identical inline
styles to the existing composite (label `div`, `Link` with
`style={{textDecoration:"none", color:"inherit"}}`, `Card`, inner flex row, plain `→`
span) — no visual variation between the "new" and "reused" cards.

**Link-target behavior (per BA UC-HOMEGUEST-02, restated here only as a design
confirmation, not a new mechanism):** `/deal` and `/settings/business` already render
their own guest-appropriate states or auth flows today (unchanged by this feature).
`/ai` and `/family` both call `useCurrentFamily()` **without** `allowGuest`, so a guest
clicking either card will hit a `401` on that page's own load and be redirected to
`/auth/login?returnTo=...` by the existing `apiFetch` interceptor — this is the same,
already-shipped, already-tested mechanism every other internal link uses for a guest
(identical in kind to `accept-invitation`'s own reliance on this interceptor, see that
feature's section above). This is expected, intended teaser/discovery behavior per the
BA doc, not a bypass of auth and not a new redirect path — no additional design or code
is needed to "handle" it.

**No API call, no loading/error state:** all four cards are static, hand-authored
content (a `const` array or four literal blocks directly in `home/page.tsx`) — per BA's
AC1/AC4, no `Skeleton`/`ErrorState` applies to this section; it renders synchronously
with the rest of the guest branch.

**Visibility (AC6):** this section is gated on `!isAuthenticated`, identical to the
existing guest `EmptyState` condition — it must never render once `isAuthenticated ===
true`, matching the BA's explicit requirement that this stays guest-only content, not a
general marketing section shown to everyone.

### Component/token summary — what's reused vs. genuinely new

**Reused, unchanged:** `Card` (spec-default variant, no prop changes), `Link` (Next.js,
same `textDecoration:"none", color:"inherit"` wrapper style already used twice on this
page), the uppercase-label `<div>` convention, all typography/spacing/color tokens
already referenced by the existing authenticated cards on this same page:
`--color-text-tertiary`, `--spacing-16`, `--spacing-12` (row gap), plus the page's
existing `--font-size-h2`/`--font-weight-h2`/`--line-height-h2` heading tokens (untouched,
already governing the "Trang chủ" `<h1>` above this section). No color/spacing/typography
value is introduced that doesn't already appear verbatim in `home/page.tsx` today.

**Genuinely new: nothing.** Zero new components (no Component Library entry is added or
modified — `Card` is used exactly as `COMPONENT_SPEC.md` and the shipped `ui.tsx` already
define it). Zero new design tokens. Zero new backend calls, zero new route, zero new
client-side data fetching. The only new artifact is inline JSX content (a static array of
4 `{label, title, subtitle, href}` values, or four literal blocks) inside an existing file
— not a new pattern requiring an Owner "new pattern" flag under this agent's standing
rules, since every visual element it composes is already shipped and used twice on this
exact page.

### Light/dark mode

No new tokens were introduced, so there is nothing feature-specific to define. As already
noted in the `accept-invitation` section above, the app is light-mode-only today
app-wide (`packages/design-tokens/src/generated.css`, one `:root` block, no
`prefers-color-scheme`/`[data-theme]` overrides anywhere) — pre-existing, out of this
feature's scope, and every token this feature references will inherit dark mode
automatically if/when the app adds it system-wide.

### Animation

Same as `accept-invitation`'s section above: `globals.css` defines no
transition/keyframe tokens at all, only non-animated `:hover`/`:focus-visible` state
changes on `.chonai-btn*`/`.chonai-input*`. This feature's cards are plain `Link`+`Card`
compositions (not `Button`), so they don't even acquire those hover classes today — same
as the existing Deal/Doanh nghiệp cards, which have no hover treatment either. Nothing
new is introduced or needed.

### Accessibility

- Each card's entire clickable area is the `<Link>` wrapping the `<Card>` — identical to
  the existing Deal/Doanh nghiệp cards — so the accessible name is the link's full text
  content (label context + title + subtitle + arrow glyph), not an icon-only control;
  `IconButton`'s `aria-label` pattern does not apply here since nothing here is icon-only.
- Touch target: the existing Deal/Doanh nghiệp `Card`s do not set an explicit
  `minHeight`, relying on `Card`'s own `padding: var(--spacing-16)` plus two lines of text
  to clear `--touch-target-min` in practice (confirmed by the fact this is pre-existing,
  shipped, unflagged code, unlike the guest `EmptyState` link that the "FINAL OWNER GATE"
  comment at line 79 records as having previously failed this exact check). This feature
  copies that same, already-accepted sizing — no new measurement risk is introduced beyond
  what already exists twice on this page today.
- Vietnamese-only copy throughout (AC3), consistent with the project's closed VI/EN Gate —
  no English string is introduced anywhere in this section.
- Color is never the only signal: each card conveys its destination via visible title +
  subtitle text, not color coding, matching `COMPONENT_SPEC.md`'s general principle
  already applied elsewhere in this document.

### Deviations requiring Owner confirmation

**None.** This feature required no new component, no new design token, and no new UI
pattern — it is a direct, same-shape extension of an already-shipped, already-approved
composite that exists twice on this exact page today. The only judgment call made (the
flat single-level grid instead of recreating the authenticated view's two-column nesting)
is a layout detail within the same reused grid rule, not a deviation from the canonical
system, and is justified above rather than silently assumed.

---

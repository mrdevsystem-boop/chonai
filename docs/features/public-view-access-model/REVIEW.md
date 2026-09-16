# Review: Broadening the Public-View Access Model

**Feature slug:** `public-view-access-model`. **Review/proposal only — no code, no
`docs/design.md`, no canonical-doc edits.** Per pipeline rule, stopping after this
document; not proceeding to UI/UX/SA/Backend/Frontend/Tester.

## 0. The Owner's stated principle

> "I want it to work like a news site: when a customer visits Home or other pages,
> [they should be able to browse]. Only when using a feature that needs management
> should login be required."

Confirmed scope: applies broadly — **viewing/browsing is public everywhere; only
"quản lý" (create/edit/delete of personal/private data) requires login.**

## 1. Current state (re-verified against code, not assumed)

The locked "Public-First" decision (`MASTER_PRODUCT_GAP_AUDIT.md` §3) states `/` and
`/home` are public; every other route was designed as fully gated. Re-confirmed live
in code, independently, this session:

- **`apps/web/lib/useCurrentFamily.ts`**: `allowGuest` defaults to `false`. When
  `false`, the hook unconditionally calls `apiFetch("/families")` regardless of
  whether a token exists. `GET /families` (`families.controller.ts:19`) is
  class-level `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)`, so a guest's
  anonymous request gets a real `401 UNAUTHORIZED`. Only Home passes
  `{ allowGuest: true }` and skips this call entirely for a guest.
- **`apps/web/lib/api.ts`**: `parseApiResponse`'s 401 handler (not scoped to any
  specific endpoint list, except the explicit auth-flow exceptions) clears tokens and
  hard-redirects to `/auth/login?returnTo=<path>` on **any** `401 UNAUTHORIZED` from
  the backend.
- Net effect confirmed for every pillar page read this session
  (`tasks/page.tsx`, `calendar/page.tsx`, `checklists/page.tsx`, `shopping/page.tsx`,
  `ai/page.tsx`, `family/page.tsx`): each calls `useCurrentFamily()` with no
  `allowGuest`, so a guest never even reaches the page's own `Skeleton`/`EmptyState`
  JSX — the redirect fires from the `/families` call before the page can render
  anything of its own.
- `notifications/page.tsx` doesn't use `useCurrentFamily` at all (notifications are
  user-scoped, not family-scoped) but calls `apiFetch("/notifications")` directly on
  mount; `notifications.controller.ts:8` is `@UseGuards(JwtAuthGuard)` — same 401→
  redirect outcome by a different path.
- **Backend guard audit (grepped fresh, not assumed):** `tasks`, `calendar`,
  `checklists`, `shopping`, `ai`, `deal-radar`, `families`, `invitations`, and
  `notifications` controllers are **all** class-level `JwtAuthGuard`-protected. Only
  `business.controller.ts`'s `GET /business/solutions` (and now
  `GET /ai/suggested-prompts`) have ever been carved out as public reads — both from
  prior, already-Owner-approved work this session (`business-solutions-catalog`,
  `admin-ai-prompts`).
- **`NavShell.tsx`** renders the identical full nav (Tasks/Calendar/Checklists/
  Shopping/Family/AI/Deal/Notifications/Settings) for guest and authenticated users
  alike — nothing about the nav itself is hidden pre-login. So today's actual guest
  experience is: see every link on Home → click any of them → get bounced instantly
  to `/auth/login` (chrome disappears, `returnTo` brings them back after signing in).

This confirms the task brief's framing exactly: today it is all-or-nothing, and the
`allowGuest` opt-in pattern already exists and is proven (Home uses it) but is used
nowhere else.

## 2. Per-page/pillar analysis

| Page | Current gating | Has meaningful non-personal content? | Proposed guest behavior | Buildable now / Blocked / Structurally N/A | Security note |
|---|---|---|---|---|---|
| `/tasks` | `useCurrentFamily()` → `GET /families` 401s → redirect | **No.** Tasks belong to one specific family; a guest has no family, so there is no "generic tasks" concept, only empty. | Shell-renders-instead-of-redirect: keep `NavShell`, replace content with an explicit "Đăng nhập để xem nhiệm vụ của gia đình bạn" `EmptyState`. No real content shown. | **Buildable now** (reuse the existing `allowGuest` pattern), but **low value** — see §3. | No change to any data boundary. `GET /tasks` stays `JwtAuthGuard`-protected; the guest branch never calls it. |
| `/calendar` | Same (`useCurrentFamily()`) | **No.** Same reasoning as Tasks — events are family-private. | Same shell-only treatment as Tasks. | Buildable now, low value. | Same — `GET /calendar/events` untouched. |
| `/checklists` | Same | **No.** Same reasoning. | Same shell-only treatment. | Buildable now, low value. | Same — `GET /checklists` untouched. |
| `/shopping` | Same | **No — and note this route is the Family Shopping List, not the "Shopping pillar" product catalog** (confirmed by the page's own code comment). It is 100% family-private; there is no separate catalog/browse screen on Web at all (that's a separately locked "stays deferred" decision, unrelated to this review). | Same shell-only treatment. | Buildable now, low value. Unrelated to G9 — this page was never going to show product data regardless. | Same — `GET /shopping/lists` untouched. |
| `/ai` | Same (`useCurrentFamily()`); conversation history and `/ai/suggestions` are family-scoped | **Yes, partially.** The AI *conversation* itself is personal, but generic "what can CHỌNAI's AI do" content already exists as real, non-personal data: `GET /ai/suggested-prompts` (admin-curated, already public, built for `admin-ai-prompts`) returns example prompts with no auth. | Render the page shell for a guest showing the curated-prompt chips (same component already used on guest Home) as "ví dụ những gì bạn có thể hỏi," the message composer disabled/hidden, and a clear "Đăng nhập để dùng thật" CTA. This is **not** fabricated data — it's the same admin-curated content already shown publicly on Home today. | **Buildable now, genuinely useful.** No new backend endpoint needed; reuses an endpoint that already exists and is already public. | No data-boundary change: `POST /ai/conversations`, `/ai/actions/*`, and the real `/ai/suggestions` stay `JwtAuthGuard`-protected. Guest only ever sees the pre-existing public curated-prompt list. |
| `/deal` | Same (page has no `useCurrentFamily` call today, but calls `GET /deal-radar/watchlist`, `JwtAuthGuard`-protected → 401→redirect) | **No, and blocked on two independent grounds.** (1) This page shows a specific user's own watchlist — inherently personal, no generic "browse deals" mode exists in this screen's design at all. (2) There is no Web product-browse/catalog screen anywhere in the app (Web Shopping browse is a separately locked "deferred" decision), and even if built, the underlying product/price data is seeded/stub-only (`PriceIngestionPort`, G9) — any "hot deals" shown to a guest would have to be fabricated, which the Owner has explicitly ruled out. | None that is honest. A shell-renders-empty treatment is possible but shows literally nothing (not even a generic teaser), since there is no non-personal data source to show. | **Blocked** (G9, external vendor decision) for any real content; the shell-only variant is Structurally-borderline-N/A (see §3). | No change — `GET /deal-radar/watchlist`, `/watch`, `/unwatch` stay protected. |
| `/family` | Same (`useCurrentFamily()`) | **No — structurally, not just as a policy choice.** Family management IS the membership/role list/invite form for one specific family. A guest has no family to show, and there is no coherent generic substitute ("browse a family" is not a concept — unlike "browse example AI capabilities," there is no admin-curatable generic version of a member list). Already explicitly locked as protected: `MASTER_PRODUCT_GAP_AUDIT.md` §3 ("Family remains protected") and reconfirmed in `product-review-guest-hot-content/REVIEW.md` item 5. | No change proposed. | **Structurally N/A.** Not proposed for reopening. | No change — matches the Owner's own already-locked decision. |
| `/notifications` | No `useCurrentFamily`; direct `apiFetch("/notifications")` → 401→redirect | **No.** A notification is by definition a record of something that happened to one specific account (task assigned, invitation received, etc.). There is no aggregate/anonymized/example notification concept that would be honest to show a guest — unlike AI's curated prompts, there is no existing admin-curated "example notifications" content and inventing one would be a new, un-approved content type. | A shell-renders-instead-of-redirect variant is technically possible (`EmptyState`: "Đăng nhập để xem thông báo của bạn") but shows zero content — functionally almost indistinguishable from today's redirect, since the guest ends up needing to log in either way. | **Structurally N/A for real content.** The shell-only variant is buildable but low value — see §3. | No change — `GET /notifications`, `/read-all` stay protected. |
| `/settings` (index) | **Already effectively public today** — the page makes no API call of its own; it only conditionally hides the "Đăng xuất" button via `hasAccessToken()`. | N/A — it's a navigation menu, not data. | No change needed — already correct. | N/A | No change. |
| `/settings/business` | **Already public** (this session's `business-solutions-catalog` work) | **Yes — already shipped.** `GET /business/solutions` is a public read; guest sees the real 7-item curated catalog; "So sánh"/lead-capture stay `JwtAuthGuard`-protected and correctly redirect on attempt. | No change — already the exact pattern this review recommends extending to `/ai`. | **Already done.** Cited here as the working precedent. | Already verified live this session — compare/lead-capture remain gated; catalog read has no user-specific data in it. |
| `/settings/profile`, `/settings/change-password`, `/settings/preferences`, `/settings/ai-memory` | Each calls a protected `apiFetch` (`/auth/me`, `/users/me`, AI-memory endpoints) → 401→redirect | **No.** Every one of these is by definition a specific account's own data (display name, password, preferences, personal AI-memory entries). There is no generic/non-personal version of "my profile" or "my saved preferences." | No change proposed. | **Structurally N/A.** | No change. |

## 3. The "shell renders but says nothing" question, addressed explicitly

The brief asks me to distinguish two very different things that could both be called
"making a page public":

1. **Real generic browsable content** shown to a guest (only genuinely available for
   `/ai`, via the already-public curated-prompts endpoint, and for `/settings/business`,
   already shipped). This is real product value: a guest actually learns something
   about the app before logging in.
2. **The route simply stops hard-redirecting and instead renders the page's own chrome
   plus an inline "bạn cần đăng nhập" message**, with zero actual content behind it
   (Tasks/Calendar/Checklists/Shopping/Notifications). This is a UX-polish change, not
   a content change: instead of the guest's click on a nav link instantly bouncing them
   off to `/auth/login` (page flash, chrome disappears), they'd land on e.g. `/tasks`
   still inside `NavShell`, see the same "Đăng nhập để..." message a moment later, and
   click through from there. The `returnTo` mechanism already gets them back to the
   right page either way — so the **functional** outcome (must log in to proceed) is
   identical under both models.

Honest assessment of (2): it is low engineering cost (the `allowGuest` opt-in pattern
already exists and is already proven on Home — extending it to 4-5 more pages is
mechanical, not architectural), but the value is genuinely marginal. It would make
the app feel slightly less like "every click throws you out" and slightly more like
"you can see the page exists, you just can't use it yet" — closer to the Owner's
"news site" mental model in spirit, even with zero content. Whether that's worth the
(small) engineering time is a judgment call for the Owner, not something I'll inflate
into "high value" to sound more responsive to the brief. I recommend treating this as
optional/low-priority polish, not a priority deliverable, since it changes presentation
only, not capability.

## 4. Hard non-negotiable constraint (stated, not left open)

**"Public browse" never means, and must never come to mean, a guest seeing another
real user's or family's actual private data.** Every proposal above is scoped
strictly to whether a **page shell renders** for a guest and what **already-public,
already-admin-curated, non-personal** content (if any) it shows. No proposal here:

- Relaxes `JwtAuthGuard` on any endpoint that returns family-scoped or user-scoped
  data (Tasks, Calendar, Checklists, Shopping lists, Family members/invitations,
  Notifications, AI conversations/actions/real suggestions, Deal Radar watchlist all
  stay exactly as protected as they are today).
- Proposes fabricating fake product/price/deal data to simulate content that doesn't
  exist (per the Owner's explicit G9 acknowledgment) — Deal Radar and the Shopping
  catalog pillar are classified BLOCKED, not "buildable with placeholder data."
  Consistent with the same "recommended vs. genuine live analytics" honesty line
  drawn by `home-guest-content` and `product-review-guest-hot-content` earlier this
  session.
- Touches `FamilyRoleGuard`, RBAC, or any authorization check anywhere in `apps/api`.

The only two "public content" changes in this whole review are (a) reusing an
endpoint that is **already public today** (`/ai/suggested-prompts`) on one more
screen, and (b) a purely cosmetic shell-render change on a few screens that show zero
data to a guest either way. Nothing here is a new security-surface decision on the
scale of `business-solutions-catalog`'s guard-narrowing (that one required an
explicit Owner go-ahead because it exposed a previously-guarded dataset; this review
proposes no new dataset exposure at all).

## 5. Prioritized recommendation

**Worth building now:**
1. **`/ai` guest capability teaser.** Reuses the already-public, already-admin-curated
   `GET /ai/suggested-prompts` (built for `admin-ai-prompts`) to show a guest real
   example prompts plus an obvious "Đăng nhập để dùng thật" CTA, composer disabled.
   Zero new backend work, zero new data exposure, directly on-message with the
   Owner's original "hot content" request. This is the one page where "public
   browse, protected manage" is both meaningful and buildable immediately.

**Optional, low-priority polish (Owner's call, not urgent):**
2. Shell-renders-instead-of-redirect for `/tasks`, `/calendar`, `/checklists`,
   `/shopping`, `/notifications` — cosmetic only, zero new content, functionally
   equivalent to today's redirect+`returnTo` flow. Recommend deferring unless the
   Owner specifically wants the "less jarring" feel; not worth prioritizing ahead of
   real feature work.

**Blocked on the Owner's own already-acknowledged G9 vendor decision:**
3. `/deal` — no honest non-personal content possible until a real merchant/price data
   source exists; even then, this specific screen (the watchlist) is inherently
   personal and a separate "browse deals" screen doesn't exist yet regardless of auth.

**Structurally not meaningful to change — argued, not asserted:**
4. `/family` — a guest has no family; "browsing family management" isn't a coherent
   concept (unlike AI, there's no admin-curatable generic substitute for a member
   list). Already an explicit, separate Owner-locked decision ("Family remains
   protected").
5. `/notifications` — a notification is definitionally tied to one account's history;
   no generic/example version exists or should be invented.
6. `/settings/profile`, `/settings/change-password`, `/settings/preferences`,
   `/settings/ai-memory` — each is 100% one account's own personal data by
   definition; there is no generic version to show.
7. `/settings/business` — already done (cited as the working precedent this review
   follows, not a new item).

## 6. Open question for the Owner

Is item 2 above (the cosmetic shell-instead-of-redirect change on Tasks/Calendar/
Checklists/Shopping/Notifications) actually wanted this round, given it changes
presentation only and shows no content? I've recommended treating it as optional/
low-priority rather than assuming the Owner wants it just because the "news site"
framing suggests browsing everywhere — happy to scope it as its own small feature
if the Owner confirms it's worth the (small) effort.

---

**Status:** Documentation only, zero code changed. `docs/design.md` and
`docs/CHONAI_CODING_PACK/` not touched. Per this task's explicit instruction, stopping
here — not proceeding to UI/UX/SA/Backend/Frontend/Tester.

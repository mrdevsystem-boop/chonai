# CHỌNAI Design-to-Code Package

**Status: reference manifest only.** No application source code, database migrations, backend/API implementation, or design files were created or modified to produce this document. It is a machine-readable index into artifacts that already exist and are approved/current in this project.

## SECTION 1 — Package Overview
- **Product:** CHỌNAI
- **Design status:** Design phase complete per `CHONAI_FINAL_DESIGN_REVIEW.md` (READY FOR AI CODING), refined by `CHONAI_SOURCE_RECONCILIATION_V4.md` and `CHONAI_SOURCE_CONFLICT_DECISIONS.md` (both resolved).
- **Total screens:** Mobile 31 · User Web 25 · Admin Web 21 · **Total 77**
- **Design system status:** Canonical, applied — primary #6C5CE7, success #26CC71, warning #F1C40F, deal accent #FF6B68 (must never equal error #DC2626), text #171717, 4pt spacing, radius scale + `radius.pill`=9999. Elevation/Motion remain DEFERRED/NON-BLOCKING.
- **Component library status:** 35 components (30 base + 5 CHỌNAI: Chip/Tag, ProductCard, DealScoreBadge, ComparisonTable, LeadForm), each with variants/states/props/a11y documented in `Component Library.dc.html`.
- **Token status:** Canonical files under `tokens/*.json`; typeface decision applied (Be Vietnam Pro).
- **Responsive status:** Mobile 390px baseline; User Web Desktop/Tablet/Mobile-width with structural reflow (not a stretched Mobile layout); Admin Web desktop-first with table→card/scroll degradation.
- **Accessibility status:** 44px touch targets, focus-visible, semantic labeling, status never color-only — documented per-screen and per-component; not independently screen-reader-audited (flagged in `CHONAI_FINAL_DESIGN_REVIEW.md` §12).
- **VI/EN status:** All copy sourced from in-file `t`/translation objects per screen; no inline language ternaries remain (verified in prior reviews).
- **API/DB readiness:** See Section 13/14 — Auth/RBAC/Family/Notifications/Admin/Family-scoped AI are APPROVED; Shopping/Deal Radar/Business/AI Memory are PARTIALLY READY per `CHONAI_API_DB_FINAL_REVIEW.md`.

## SECTION 2 — Design Source Map
| Design Area | Canonical Artifact | Purpose |
|---|---|---|
| Mobile | `Mobile.dc.html` | Mobile visual + interaction reference (31 screens, Android+iOS shared) |
| User Web | `User Web.dc.html` | User Web visual + interaction reference (25 screens) |
| Admin Web | `Admin Web.dc.html` | Admin visual + interaction reference (21 screens) |
| Components | `Component Library.dc.html` | Canonical component registry (35 components) |
| Tokens — colors | `tokens/colors.json` | Color token source |
| Tokens — typography | `tokens/typography.json` | Typeface/type-scale source (Be Vietnam Pro, approved) |
| Tokens — spacing | `tokens/spacing.json` | 4pt spacing scale |
| Tokens — radius | `tokens/radius.json` | Radius scale incl. `pill` |
| Tokens — dimensions | `tokens/dimensions.json` | Sizing/touch-target dimensions |
| Elevation, Motion | *(no dedicated file — values live inline in `.dc.html` styles)* | PROTOTYPE-ONLY REFERENCE — DEFERRED/NON-BLOCKING (D7/D8), not a canonical token file |
| API contract | `CHONAI_API_DB_CONTRACT.md` | Final draft API/DB shapes per domain |
| API/DB readiness | `CHONAI_API_DB_FINAL_REVIEW.md` | Per-domain approval status and blockers |
| Coding contract | `FINAL_AI_CODING_HANDOFF.md` | Full implementation contract, phases, and decision boundaries |
| Design review | `CHONAI_FINAL_DESIGN_REVIEW.md` | Final design-gate verdict and screen counts |
| Open issues | `OPEN_ISSUES.md` | C1–C18 decision log (C12 remains open) |
| Source conflicts | `CHONAI_SOURCE_CONFLICT_DECISIONS.md` | LeadForm (7 fields) and typeface (Be Vietnam Pro) — both RESOLVED |

## SECTION 3 — Token Map
| Family | Source file | Canonical status | Usage | Platform |
|---|---|---|---|---|
| Colors | `tokens/colors.json` | Canonical, approved | primary #6C5CE7, success #26CC71, warning #F1C40F, deal #FF6B68, error #DC2626, text #171717 | Mobile, Web, Admin |
| Typography | `tokens/typography.json` | Canonical, approved (Be Vietnam Pro) | Type scale H1–Caption; SF Pro Display/SF Pro-Inter are historical references only, not canonical | Mobile, Web, Admin |
| Spacing | `tokens/spacing.json` | Canonical, approved | 4pt scale: 4/8/12/16/20/24/32/40/48 | Mobile, Web, Admin |
| Radius | `tokens/radius.json` | Canonical, approved | sm4/md8/lg12/xl16/xxl24 + `pill`=9999 (chips/badges/pill filters only) | Mobile, Web, Admin |
| Dimensions | `tokens/dimensions.json` | Canonical, approved | Touch targets ≥44px, component sizing | Mobile, Web, Admin |
| Elevation | *none — DEFERRED/NON-BLOCKING (D7)* | Not finalized | Existing inline shadow values are a proposal, not canonical | — |
| Motion | *none — DEFERRED/NON-BLOCKING (D8)* | Not finalized | No canonical timing/easing tokens exist | — |

Do not hardcode a value in new code where one of the above token files already defines it.

## SECTION 4 — Component Map
All 35 components are documented with variants/props/states/dimensions/a11y/tokens in `Component Library.dc.html`. Registry (name → Flutter/Web/Admin mapping is 1:1 by name per the handoff's naming rule):

**Base (30):** Button, Input, SearchInput, IconButton, Checkbox, Radio, Switch, Avatar, AvatarGroup, Card, TaskRow, EventRow, ChecklistItem, ShoppingItem, MemberRow, NotificationRow, BottomSheet, Modal, DatePicker, TimePicker, MemberPicker, PriorityPicker, Toast, Snackbar, EmptyState, ErrorState, Skeleton, AIMessage, AISuggestion, AIActionCard.

**CHỌNAI (5):** Chip/Tag, ProductCard (image/price/discount/Deal Score/brand), DealScoreBadge (0–100 AI-scored), ComparisonTable (shared by Shopping product-compare and Business solution-compare), LeadForm (**7 fields, APPROVED DECISION**: Full name, Phone, Email, Company name, Số lượng nhân sự, Ngân sách dự kiến, Needs).

No component beyond these 35 exists or should be invented. Full per-component variant/state/prop/a11y detail: read `Component Library.dc.html` directly — not duplicated here to avoid drift between two copies of the same truth.

## SECTION 5–8 — Screen Registry (authoritative, 77 screens)

Legend for **Chrome**: `auth`=unchromed auth flow, `tab`/`app`=primary app shell, `stack`=pushed screen, `sheet`/`modal`=overlay. **Status** column uses the domain status from Section 13 (READY / PARTIALLY READY).

### SECTION 6 — MOBILE (31 screens) — SHARED MOBILE DESIGN (Android + iOS use the same design; no platform-specific screens exist in the registry — platform differences are interaction-pattern-level only: iOS swipe-back / Android system back, native pickers, per `FINAL_AI_CODING_HANDOFF.md` §9)

| # | Screen ID | Route | Module | Components | Key states | API intent | Authz | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | login | /login | auth | Input, Button | success/loading/error | POST /auth/request-otp | — | READY |
| 2 | otp | /otp | auth | Input, Button | success/loading/error | POST /auth/verify-otp | — | READY |
| 3 | home | /family | giadinh | TaskRow, EventRow, AISuggestion, EmptyState, ErrorState, Skeleton | success/loading/empty/error/offline | GET /tasks?due=today, GET /calendar/events?range=today, GET /notifications?unread=true, GET /ai/suggestions | — | READY |
| 4 | calendar | /calendar | giadinh | EventRow, IconButton, DatePicker | success/loading/empty/error | GET /calendar/events | — | READY |
| 5 | tasks | /tasks | giadinh | TaskRow, IconButton, PriorityPicker | success/loading/empty/error/offline | GET /tasks, POST /tasks/:id/complete | — | READY |
| 6 | ai | /ai | ai | AIMessage, AISuggestion, AIActionCard, Input, IconButton | success(conversation)/proposed(14-folded-in)/loading/error/offline | POST /ai/conversations/:id/messages, POST /ai/actions/:id/confirm\|cancel | Confirmation required before any mutation | READY (Family-scoped) |
| 7 | _retired_more | /more | *(retired)* | — | — | none | — | N/A — excluded from count, dead template branch only |
| 8 | taskDetail | /tasks/:id | giadinh | MemberRow, PriorityPicker, Button, Modal | TODO/IN_PROGRESS/COMPLETED/CANCELLED + loading/error/forbidden | GET /tasks/:id, POST start\|complete\|cancel, PATCH, DELETE | Server re-checks family membership | READY |
| 9 | checklists | /checklists | giadinh | Card, IconButton | success/loading/empty/error | GET /checklists | — | READY |
| 10 | checklistDetail | /checklists/:id | giadinh | ChecklistItem, Input | success/loading/empty/error | GET /checklists/:id, POST items, POST complete | — | READY |
| 11 | shopping | /shopping | giadinh | ShoppingItem, IconButton | success/loading/empty/error/offline | GET /shopping/lists/:id | — | READY |
| 12 | notifications | /notifications | toi | NotificationRow | success/loading/empty/error | GET /notifications, PATCH /notifications/read-all | — | READY |
| 13 | family | /family | giadinh | MemberRow, Button | success/loading/error | GET /families/:familyId/members | Owner/Admin/Member matrix (C7) | READY |
| 14 | familySettings | /family/settings (sheet) | giadinh | BottomSheet, Input, Button | editing/loading/error/confirmDelete | PATCH/DELETE /families/:familyId | Owner-only, server-enforced (C13) | READY |
| 15 | settings | /settings | toi | MemberRow, Switch, Button | success/loading/permissionDenied/error | GET /auth/me | — | READY |
| 16 | profile | /settings/profile | toi | Avatar, Input, Button | success/loading/editing/error | GET /auth/me, PATCH /users/me | — | READY |
| 17 | createTask | /tasks/create (sheet) | giadinh | BottomSheet, Input, MemberPicker, DatePicker, TimePicker, PriorityPicker, Button | editing/loading/error(preserves input) | POST /tasks | — | READY |
| 18 | createEvent | /calendar/create (sheet) | giadinh | BottomSheet, Input, DatePicker, TimePicker, MemberPicker, Button | editing/loading/error | POST/PATCH/DELETE /calendar/events | — | READY |
| 19 | addShoppingItem | /shopping (sheet) | giadinh | BottomSheet, Input, Button | editing/loading/error | POST /shopping/lists/:id/items | — | READY |
| 20 | createChecklist | /checklists (sheet) | giadinh | BottomSheet, Input, Button | editing/loading/error | POST /checklists | — | READY |
| 21 | inviteMember | /family (sheet) | giadinh | BottomSheet, Input, Button | editing/loading/error | POST /families/:familyId/invitations | Owner/Admin only; C12 expiry wording neutral | READY |
| 22 | trangChu | / | trangchu | Card, ProductCard | success/loading/empty/error | GET /ai/suggestions + cross-pillar reads | — | READY (UI); underlying pillars PARTIALLY READY |
| 23 | dealRadar | /deal | deal | ProductCard, DealScoreBadge, Chip | success/loading/empty/error | GET /deal-radar/watchlist | — | PARTIALLY READY (blocker: price-data ingestion source) |
| 24 | toi | /toi | toi | Card | success/loading | GET /auth/me + hub links | — | READY |
| 25 | aiMemory | /toi/ai-memory | toi | Card, Chip, Switch | success/loading | GET /ai-memory | Owner-only (self-data) | PARTIALLY READY (blocker: retention semantics unconfirmed) |
| 26 | preferences | /toi/preferences | toi | Chip, Input | success/loading | PATCH /ai-memory/preferences | — | PARTIALLY READY (same AI Memory blocker) |
| 27 | business | /toi/business | toi | AIMessage, ComparisonTable, Card | success/loading/empty | POST /business/advisor/query | — | PARTIALLY READY (blocker: solutions-catalog maintenance/AI-fit scoring) |
| 28 | businessLead | /toi/business/lead (sheet) | toi | LeadForm, Input, Checkbox, Button | editing/loading | POST /business/leads | — | PARTIALLY READY (field set APPROVED; CRM-routing destination blocked) |
| 29 | productList | /shopping/search | trangchu (module) | ProductCard, Chip | success/loading/empty/noNetwork | GET /shopping/products | — | PARTIALLY READY (blocker: merchant price-data ingestion) |
| 30 | productDetail | /shopping/products/[id] | trangchu (module) | ProductCard, DealScoreBadge, Button | success/loading/error | GET /shopping/products/:id, GET merchant-prices, GET price-history | — | PARTIALLY READY (same ingestion blocker) |
| 31 | priceAlert | /shopping/products/[id]/price-alert | trangchu (module) | Input, Switch, Button | editing/loading | POST /deal-radar/price-alerts | — | PARTIALLY READY (same ingestion blocker) |
| 32 | productCompare | /shopping/compare | trangchu (module) | ComparisonTable | success | POST /shopping/products/compare | — | PARTIALLY READY (same ingestion blocker) |

*(31 counted screens — `_retired_more` explicitly excluded, row 7 shown only for traceability of the dead template branch.)*

### SECTION 7 — USER WEB (25 screens) — Desktop/Tablet/Mobile-Web responsive; sidebar collapses to icon rail on tablet, to a hamburger drawer on mobile-width (structural reflow per screen, not a stretched Mobile layout — see per-screen `responsive` field in `User Web.dc.html`'s `SCREENS` object, quoted where distinctive below)

| # | Screen ID | Route | navSection | Components | Key states | API intent | Responsive note | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | login | /auth/login | — | Input, Button | success/loading/error | POST /auth/request-otp | Centered card, identical at all 3 viewports | READY |
| 2 | otp | /auth/otp | — | Input, Button | success/loading/error | POST /auth/verify-otp | Same | READY |
| 3 | home | /home | home | TaskRow, EventRow, AISuggestion, Card | success/loading/empty/error/offline | GET tasks/today, calendar/today, notifications, ai/suggestions | 2-col desktop → 1-col tablet/mobile (grid auto-fit) | READY (UI); Deal/Business teasers PARTIALLY READY |
| 4 | tasks | /tasks | family | TaskRow, Button, SearchInput, IconButton | success/loading/empty/error/offline | GET /tasks | Grid columns collapse to stacked cards below tablet | READY |
| 5 | createTask | /tasks/new | family | Input, MemberPicker, DatePicker, TimePicker, PriorityPicker, Button | editing/loading/error | POST /tasks | 2-col (form+preview) desktop → 1-col | READY |
| 6 | taskDetail | /tasks/[id] | family | MemberPicker, PriorityPicker, Button, Modal | TODO/IN_PROGRESS/COMPLETED/CANCELLED+loading/error/forbidden | GET/POST start\|complete\|cancel, PATCH, DELETE | 3-col meta → 1-col mobile | READY |
| 7 | calendar | /calendar | family | EventRow, IconButton, DatePicker, Button | success/loading/empty/error | GET /calendar/events | 7-day strip wraps at narrow width | READY |
| 8 | createEvent | /calendar (modal) | family | Modal, Input, DatePicker, TimePicker, MemberPicker, Button | editing/loading/error | POST/PATCH/DELETE /calendar/events | Centered dialog, fixed width all viewports | READY |
| 9 | checklists | /checklists | family | Card, Button, EmptyState | success/loading/empty/error | GET /checklists | Card grid 3-4→2→1 col | READY |
| 10 | createChecklist | /checklists (modal) | family | Modal, Input, Button | editing/loading/error | POST /checklists | Centered dialog | READY |
| 11 | checklistDetail | /checklists/[id] | family | ChecklistItem, Input, Button | success/loading/empty/error | GET/POST items, complete | Single column, wider padding on desktop | READY |
| 12 | shopping | /shopping | family | ShoppingItem, Button, IconButton | success/loading/empty/error/offline | GET /shopping/lists/:id | 2-col (Needed/Purchased) desktop → stacked | READY |
| 13 | addShoppingItem | /shopping (modal) | family | Modal, Input, Button | editing/loading/error | POST /shopping/lists/:id/items | Centered dialog | READY |
| 14 | ai | /ai | ai | AIMessage, AISuggestion, AIActionCard, Input, IconButton | success/proposed/loading/error/offline | POST messages, confirm/cancel, GET suggestions | Centered max-width column desktop → full-width | READY (Family-scoped) |
| 15 | notifications | /notifications | profile | NotificationRow, Button | success/loading/empty/error | GET /notifications, PATCH read-all | Single column, wider margin desktop | READY |
| 16 | family | /family | family | MemberRow, Avatar, Button | success/loading/error | GET /families/:familyId/members | Table desktop → stacked cards | READY |
| 17 | familySettings | /family | family | Input, Button | editing/loading/error/confirmDelete | PATCH/DELETE /families/:familyId | Centered form, Owner-only (C13) | READY |
| 18 | inviteMember | /family (modal) | family | Modal, Input, Button | editing/loading/error | POST /families/:familyId/invitations | Centered dialog; C12 expiry wording neutral | READY |
| 19 | settings | /settings | profile | MemberRow, Switch, Button | success/loading/permissionDenied/error | GET /auth/me | Single-column list | READY |
| 20 | profile | /settings/profile | profile | Avatar, Input, Button | success/loading/editing/error | GET /auth/me, PATCH /users/me | Centered form column | READY |
| 21 | dealRadar | /deal | deal | ProductCard, DealScoreBadge, Chip | success/loading/empty/error | GET /deal-radar/watchlist | Card grid 3-4→2→1 col | PARTIALLY READY (ingestion blocker) |
| 22 | business | /profile/business | profile | AIMessage, ComparisonTable, Card | success/loading/empty | POST /business/advisor/query | Chat column max-width desktop → full-width | PARTIALLY READY (catalog/scoring blocker) |
| 23 | businessLead | /profile/business (modal) | profile | LeadForm, Input, Checkbox, Button | editing/loading | POST /business/leads | Centered dialog | PARTIALLY READY (field set APPROVED; routing blocked) |
| 24 | aiMemory | /profile/ai-memory | profile | Card, Chip, Switch | success/loading | GET /ai-memory | 2-col category grid desktop → 1-col | PARTIALLY READY (retention blocker) |
| 25 | preferences | /profile/preferences | profile | Chip, Input | success/loading | PATCH /ai-memory/preferences | 2-col form desktop → 1-col | PARTIALLY READY (same) |

**User Web Shopping: DEFERRED / NOT MVP** — confirmed no dedicated Product List/Detail screen exists in this 25-screen registry; product discovery on Web goes through `ai` + `dealRadar`'s cards only, per `dealRadar`'s own `nav` field. Do not create one.

### SECTION 8 — ADMIN WEB (21 screens) — desktop-first; tables degrade to horizontal scroll below tablet width (not stacked cards, per each screen's `responsive` field) — all screens READ-ONLY for Users/Families (C16)

| # | Screen ID | Route | navSection | Components | Key states | API intent | Authz | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | login | /auth/login | — | Input, Button | success/loading/error | POST /admin/auth/login | Any of PLATFORM_VIEWER/SUPPORT/ADMIN (C15) | READY |
| 2 | dashboard | /dashboard | dashboard | Card, Skeleton, ErrorState | success/loading/error | GET /admin/dashboard/summary | PLATFORM_VIEWER+ | READY |
| 3 | users | /users | users | SearchInput, IconButton, EmptyState, ErrorState, Skeleton | success/loading/empty/noResults/error | GET /admin/users | PLATFORM_VIEWER+; platform RBAC, not family Owner/Admin/Member | READY (read-only, C16) |
| 4 | userDetail | /users/[id] | users | Avatar, Card | success/loading/error/forbidden | GET /admin/users/:id | PLATFORM_VIEWER+ | READY (read-only, C16) |
| 5 | families | /families | families | SearchInput, EmptyState, ErrorState, Skeleton | success/loading/empty/noResults/error | GET /admin/families | PLATFORM_VIEWER+ | READY (read-only, C16) |
| 6 | familyDetail | /families/[id] | families | MemberRow, Avatar, Card | success/loading/error | GET /admin/families/:id, GET members | PLATFORM_VIEWER+ | READY (read-only, C16) |
| 7 | tasks | /tasks | tasks | TaskRow, SearchInput, IconButton | success/loading/empty/noResults/error | GET /admin/tasks | PLATFORM_VIEWER+ | READY |
| 8 | taskDetail | /tasks/[id] | tasks | MemberPicker, PriorityPicker, Card | success/loading/error | GET /admin/tasks/:id | PLATFORM_VIEWER+ | READY |
| 9 | calendar | /calendar | calendar | EventRow, SearchInput | success/loading/empty/error | GET /admin/calendar/events | PLATFORM_VIEWER+ | READY |
| 10 | eventDetail | /calendar (modal) | calendar | Modal, Card | success/loading/error | GET /admin/calendar/events/:id | PLATFORM_VIEWER+ | READY |
| 11 | checklists | /checklists | checklists | Card, SearchInput | success/loading/empty/error | GET /admin/checklists | PLATFORM_VIEWER+ | READY |
| 12 | checklistDetail | /checklists/[id] | checklists | ChecklistItem, Card | success/loading/error | GET /admin/checklists/:id | PLATFORM_VIEWER+ | READY |
| 13 | shopping | /shopping | shopping | ShoppingItem, SearchInput | success/loading/empty/error | GET /admin/shopping | PLATFORM_VIEWER+ | READY (Family Shopping List, not the CHỌNAI Shopping pillar) |
| 14 | shoppingDetail | /shopping (modal) | shopping | Modal, Card | success/loading/error | GET /admin/shopping/:id | PLATFORM_VIEWER+ | READY |
| 15 | notifications | /notifications | notifications | NotificationRow, Button | success/loading/empty/error | GET /admin/notifications, PATCH read-all | PLATFORM_VIEWER+ | READY |
| 16 | notificationDetail | /notifications/[id] | notifications | Card | success/loading/error | GET /admin/notifications/:id | PLATFORM_VIEWER+ | READY |
| 17 | ai | /ai | ai | AIActionCard, SearchInput | success/loading/empty/error | GET /admin/ai/actions | PLATFORM_VIEWER+; no raw conversation/model-provider exposure | READY (Family-scoped underlying actions) |
| 18 | aiActionDetail | /ai/[id] | ai | AIActionCard, Card | success/loading/error | GET /admin/ai/actions/:id | PLATFORM_VIEWER+ | READY |
| 19 | auditLogs | /audit-logs | auditLogs | SearchInput, IconButton | success/loading/empty/noResults/error | GET /admin/audit-logs | PLATFORM_VIEWER+; append-only | READY (C17) |
| 20 | auditLogDetail | /audit-logs/[id] | auditLogs | Card | success/loading/error | GET /admin/audit-logs/:id | PLATFORM_VIEWER+ | READY (C17) |
| 21 | settings | /settings | settings | Avatar, Button | success/loading/error | GET /auth/me | PLATFORM_VIEWER+ | READY |

## SECTION 9 — State Map
| State | Where used | Visual reference | Behavior |
|---|---|---|---|
| success | all screens | each screen's default rendering in its `.dc.html` | Normal content |
| loading | all screens | Skeleton component or inline spinner per screen | Show skeleton/spinner, disable submit actions |
| empty | list/collection screens | EmptyState component | Show empty illustration + primary CTA where one exists |
| error | all screens | ErrorState component or inline error text | Show retry where the failed action is retryable |
| offline | home, tasks, shopping, ai (Mobile+Web) | inline offline banner pattern | Read from cache where available, block mutations |
| forbidden/permission denied | taskDetail, userDetail (Admin), settings (notif. permission) | inline "Permission denied" state | Hide the disallowed action, show why |
| **Task lifecycle** | taskDetail (Mobile, Web, Admin-readonly) | 4 explicit states | TODO → IN_PROGRESS → COMPLETED; TODO/IN_PROGRESS → CANCELLED (confirm required); no other transition exists |
| **AI action lifecycle** | ai, aiActionDetail (Admin) | PROPOSED/CONFIRMED/EXECUTING/COMPLETED/FAILED/CANCELLED | Mutation occurs only after explicit user Confirm |
| confirmDelete | familySettings (Mobile+Web) | 2-step confirmation UI | Owner-only, server-enforced (C13) |

## SECTION 10 — Navigation Map
**Mobile:** 5-tab bottom nav — Trang chủ(trangChu) · AI(ai) · Deal(dealRadar) · Gia đình(home/calendar/tasks/checklists/shopping/family) · Tôi(toi/settings/profile/aiMemory/preferences/business/businessLead). Nested/sheet screens (taskDetail, checklistDetail, createTask, createEvent, addShoppingItem, createChecklist, inviteMember, familySettings) push/present from their parent per the `nav` field on each screen above.
**User Web:** sidebar groups — Trang chủ(home) · AI(ai) · Deal(dealRadar) · Gia đình(tasks/calendar/checklists/shopping/family, +nested taskDetail/checklistDetail/familySettings) · Hồ sơ(profile/settings/aiMemory/preferences/business, +modals createTask/createEvent/createChecklist/addShoppingItem/inviteMember/businessLead).
**Admin Web:** sidebar — Dashboard/Users/Families/Tasks/Calendar/Checklists/Shopping/Notifications/AI/Audit Logs/Settings, each with a `[id]`/modal detail child per the table in Section 8.
Every route/trigger/authorization pairing above is drawn directly from each file's `nav_vi`/`nav_en`/`authz` fields — none invented for this manifest.

## SECTION 11 — Responsive Map
- **Mobile:** 390px baseline, single design serves Android+iOS (SHARED MOBILE DESIGN).
- **User Web:** Desktop/Tablet/Mobile-Web. Pattern used throughout: CSS grid `auto-fit`/`minmax` for card grids (2-4 cols → 1), `flex-wrap` for row-based layouts (task/event rows collapse to stacked cards), fixed-width centered dialogs for Modal (dialogs do not reflow structurally at any width — explicitly noted per-screen). Sidebar → icon rail → hamburger drawer, per the approved "flex-wrap when horizontal space is insufficient, minimum frame scale 0.6, frame stays full-bleed at 924px" behavior established earlier in this project.
- **Admin Web:** Desktop-first; data tables use horizontal scroll below tablet width rather than forcing full column sets or stacking to cards (explicit design choice, stated per-screen) — the one deliberate divergence from User Web's stacked-card pattern, because Admin favors information density over touch ergonomics.
No breakpoint pixel values beyond the above are specified in source — none are invented here.

## SECTION 12 — Accessibility
- Touch targets ≥44px (tokens/dimensions.json) on Mobile and touch-capable Web/Admin surfaces.
- Focus-visible states expected on all interactive elements (Web/Admin keyboard nav).
- Semantic labeling: form inputs, buttons, and status badges carry accessible text — status is never color-only (e.g. task status shown as text + color, not color alone).
- Screen-reader order follows visual/DOM order in each `.dc.html` template (no separate ARIA-order override exists).
- Contrast: token colors were chosen against the approved palette; not independently contrast-audited per the caveat already on record in `CHONAI_FINAL_DESIGN_REVIEW.md` §12.
- Destructive actions (family delete, task cancel) require explicit 2-step or modal confirmation, never a single accidental tap/click.

## SECTION 13 — API Binding
| Domain | Contract status | Reference |
|---|---|---|
| Auth, Family (Tasks/Calendar/Checklist/Shopping-list/Members/Invitations), Notifications | **APPROVED** | `uploads/family-os-mvp-spec/docs/API.md`, `CHONAI_API_DB_CONTRACT.md` |
| Admin (read-only Users/Families, Audit Logs) | **APPROVED** | `CHONAI_API_DB_CONTRACT.md` §Admin, C15–C17 |
| AI (Family-scoped suggestion/confirm/mutate) | **APPROVED** | Same, Family-scoped only |
| Shopping | **PARTIALLY READY** | `CHONAI_API_DB_CONTRACT.md` §1 — CRUD/read surface drafted; blocked on price-data ingestion source (no `PriceIngestionPort` implementation may be chosen without approval) |
| Deal Radar | **PARTIALLY READY** | §2 — watchlist/alert CRUD drafted; blocked on the same ingestion gap + Pro-subscription billing |
| Business | **PARTIALLY READY** | §3 — lead-capture (7-field APPROVED) + catalog read surface drafted; blocked on `LeadRoutingPort` destination + catalog maintenance |
| AI Memory | **PARTIALLY READY** | §4 — preferences/memory CRUD drafted; blocked on retention semantics + connected-account OAuth |
Every UI action on every screen above maps to the `api` field already listed in Sections 6–8 — none of those were invented for this manifest; they are copied from each `.dc.html`'s `SCREENS` object or `CHONAI_API_DB_CONTRACT.md`.

## SECTION 14 — Database Binding
| Screen(s) | UI data | API | DB entity | Status |
|---|---|---|---|---|
| tasks, taskDetail, createTask | Task fields | Family API | `tasks` (approved schema, `family-os-mvp-spec/docs/DATABASE.md`) | READY |
| calendar, createEvent | Event fields | Family API | `calendar_events` | READY |
| checklists, checklistDetail, createChecklist | Checklist/item fields | Family API | `checklists`, `checklist_items` | READY |
| shopping (Family), addShoppingItem | Shopping-list item fields | Family API | `shopping_items` | READY |
| family, inviteMember, familySettings | Member/invitation fields | Family API | `family_members`, `invitations` | READY (C12 expiry duration remains config-only, not a fixed DB value) |
| notifications | Notification fields | Family API | `notifications` | READY |
| auditLogs, auditLogDetail | Audit fields | Admin API | `audit_logs` (C17 schema) | READY |
| dealRadar, priceAlert, productDetail (price history) | Watchlist/alert/price fields | Deal Radar API | `deal_watchlist_items`, `price_alerts`, `price_history_points` | **PARTIALLY READY** |
| productList, productDetail, productCompare | Product/merchant fields | Shopping API | `products`, `merchants`, `product_merchant_prices` | **PARTIALLY READY** |
| business, businessLead | Lead/solution fields | Business API | `business_leads` (7-field set APPROVED), `business_solutions` | **PARTIALLY READY** |
| aiMemory, preferences | Memory/preference fields | AI Memory API | `ai_memory_entries`, `user_preferences`, `connected_retailer_accounts` | **PARTIALLY READY** |
No table or field beyond what's listed in `CHONAI_API_DB_CONTRACT.md` is referenced here — none invented.

## SECTION 15 — Authorization
| Restricted action | Role required | Screens |
|---|---|---|
| Edit family, delete family | **OWNER only** | familySettings (Mobile+Web) |
| Invite member, remove member, change MEMBER role | **OWNER or ADMIN** | family, inviteMember (Mobile+Web) |
| Change ADMIN role, remove ADMIN | **OWNER only** | family (Mobile+Web) |
| View family only, no mutation actions visible | **MEMBER** | family (Mobile+Web) — UI hides Invite/Remove/Change-role/Settings/Delete for MEMBER (C14); backend independently re-checks every mutating call regardless of what the UI shows |
| Any Admin Web screen | **PLATFORM_VIEWER minimum**; support/operational mutations require PLATFORM_SUPPORT; system administration requires PLATFORM_ADMIN (C15) | all 21 Admin screens |
| User/Family mutation from Admin | **None — read-only for MVP, no role unlocks this (C16)** | users, userDetail, families, familyDetail |
| AI Memory view/edit/delete | **Data owner only** | aiMemory, preferences |
| Business lead submission | Any authenticated user | businessLead |
Backend authorization is authoritative in every case; UI visibility is documentation of intent, never the enforcement mechanism.

## SECTION 16 — Design → Production Rules
The `.dc.html` prototype/design artifacts are **visual and interaction references**, not production application code. The AI Coding Agent must:
- Reproduce the approved visual design (tokens, layout, component usage) faithfully.
- Reproduce approved interactions and state transitions exactly as documented (Sections 6–9).
- Use the canonical token files (Section 3) — never invent a new color/spacing/radius value.
- Use the approved 35-component architecture (Section 4) with stable names.
- Preserve every route listed in Sections 6–8.
- Preserve every state listed in Section 9.
- Preserve the accessibility behavior in Section 12.
The AI Coding Agent must **not**: redesign any screen; change colors or typography; invent new components; invent new routes; invent API behavior beyond Section 13's contract status; invent DB fields beyond Section 14's entities; change navigation structure; or silently alter responsive behavior from Section 11.

## SECTION 17 — Design Implementation Traceability
For every screen in Sections 6–8, the chain is: **Screen → Design Artifact (`Mobile.dc.html`/`User Web.dc.html`/`Admin Web.dc.html`, screen ID) → Components (named, cross-referenced to `Component Library.dc.html`) → Tokens (`tokens/*.json`, Section 3) → Route (Sections 6–8) → State (Section 9) → API Intent (Section 13) → Authorization (Section 15) → Database Entity (Section 14).** This chain is traceable for all 77 screens using only the tables above — no step requires external inference.

## SECTION 18 — Implementation Readiness
| Platform | Screens | Design | Components | Tokens | API | DB | Status |
|---|---|---|---|---|---|---|---|
| Mobile | 31 | READY | READY | READY | 24 READY / 8 PARTIALLY READY (Section 6) | Same split | Mixed — see per-screen table |
| User Web | 25 | READY | READY | READY | 20 READY / 5 PARTIALLY READY (Section 7) | Same split | Mixed — see per-screen table |
| Admin Web | 21 | READY | READY | READY | READY (all 21, read-only where C16 applies) | READY | READY |
No platform is forced to a flat READY — Mobile and User Web each carry their PARTIALLY READY domains explicitly, per Section 13.

## SECTION 19 — AI Coding Agent Instructions
Before implementing any screen:
1. Read this manifest's entry for that screen (Sections 6–8).
2. Open the referenced design artifact (`Mobile.dc.html` / `User Web.dc.html` / `Admin Web.dc.html`) at that screen's ID.
3. Read the referenced component definitions in `Component Library.dc.html`.
4. Read the referenced tokens in `tokens/*.json`.
5. Read the route (Sections 6–8).
6. Read the state definitions (Section 9).
7. Read the API contract status (Section 13, `CHONAI_API_DB_CONTRACT.md`).
8. Read the authorization rules (Section 15).
9. Implement without redesigning, per Section 16.
**If any information conflicts between this manifest and the underlying artifacts: STOP and report the conflict. Do not silently choose one source over another.**

## SECTION 20 — Artifact Inventory
| Filename | Path | Type | Platform | Purpose | Canonical? |
|---|---|---|---|---|---|
| Mobile.dc.html | project root | Design Component | Mobile | Screen/interaction reference | Canonical |
| User Web.dc.html | project root | Design Component | User Web | Screen/interaction reference | Canonical |
| Admin Web.dc.html | project root | Design Component | Admin Web | Screen/interaction reference | Canonical |
| Component Library.dc.html | project root | Design Component | All | Component registry | Canonical |
| tokens/colors.json | tokens/ | JSON token file | All | Color tokens | Canonical |
| tokens/typography.json | tokens/ | JSON token file | All | Typography tokens | Canonical |
| tokens/spacing.json | tokens/ | JSON token file | All | Spacing tokens | Canonical |
| tokens/radius.json | tokens/ | JSON token file | All | Radius tokens | Canonical |
| tokens/dimensions.json | tokens/ | JSON token file | All | Dimension tokens | Canonical |
| CHONAI_API_DB_CONTRACT.md | project root | Markdown spec | All | API/DB draft contract | Canonical (draft, PARTIALLY READY status per domain) |
| CHONAI_API_DB_FINAL_REVIEW.md | project root | Markdown spec | All | API/DB readiness review | Canonical |
| FINAL_AI_CODING_HANDOFF.md | project root | Markdown spec | All | Implementation contract | Canonical |
| CHONAI_FINAL_DESIGN_REVIEW.md | project root | Markdown spec | All | Design-gate verdict | Canonical |
| OPEN_ISSUES.md | project root | Markdown spec | All | C1–C18 decision log | Canonical |
| CHONAI_SOURCE_CONFLICT_DECISIONS.md | project root | Markdown spec | All | LeadForm/typeface decisions | Canonical |
| uploads/family-os-mvp-spec/docs/API.md | uploads/ | Markdown spec | Family module | Approved Family API | Canonical (Family module only) |
| uploads/family-os-mvp-spec/docs/DATABASE.md | uploads/ | Markdown spec | Family module | Approved Family DB | Canonical (Family module only) |

## Final Validation
- Mobile = exactly 31 screens (32 rows shown in Section 6 including the excluded `_retired_more` traceability row) ✓
- User Web = exactly 25 screens ✓
- Admin Web = exactly 21 screens ✓
- Total = exactly 77 ✓
- All screens have a design reference (their `.dc.html` + screen ID) ✓
- All screens have component mapping (Sections 6–8) ✓
- All screens have route mapping ✓
- All screens have state mapping (Sections 6–9) ✓
- All screens have API intent (Sections 6–8, 13) ✓
- All restricted screens have authorization (Section 15) ✓
- VI/EN sourced from each screen's translation object, not invented here ✓
- No new screens, routes, APIs, DB entities, tokens, or components were created in this document ✓

---

**Stopping here. No application source code, database migrations, backend/API implementation, or design files were created or modified.**

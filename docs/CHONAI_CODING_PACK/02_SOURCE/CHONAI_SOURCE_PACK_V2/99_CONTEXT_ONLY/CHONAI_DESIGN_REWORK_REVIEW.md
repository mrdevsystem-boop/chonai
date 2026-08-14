# CHỌNAI Design Rework Review

**Status: rework applied to Mobile (full), User Web/Admin Web (tokens + branding only, bounded), Component Library (documented, not visually demoed). No backend/API/database/infrastructure touched. No `FINAL_AI_CODING_HANDOFF.md` created.**

## Scope honesty note (read first)
Given the size of this rework relative to a single pass, **Mobile received the full rework** (new IA, new screens, retheme) since Mobile is the project's stated priority #1. **User Web and Admin Web received the token/branding retheme only** in this pass — their navigation/screen-level IA rework (Deal/Business/Shopping surfaces, Tôi hub) is not yet built and is called out explicitly below as remaining work, not silently claimed as done. This is a deliberate scope decision under this task's size, not an oversight — flagged rather than glossed over, consistent with the standing "report, don't overclaim" rule that has governed this whole engagement.

## 1. Mobile screen count
**28 screens** (was 22): 19 original Family-module screens (unchanged content, re-homed under Gia đình) + `familySettings`/`createChecklist` (from earlier C13/C5 passes) + **9 new CHỌNAI screens**: `trangChu` (cross-pillar Home), `dealRadar`, `toi` (hub), `aiMemory`, `preferences`, `business`, `businessLead`, `productList`, `productDetail`.

## 2. User Web screen count
**19 screens**, unchanged from the pre-rework count. Retheme + header branding only this pass — no new CHỌNAI-pillar screens added yet (see Remaining Work).

## 3. Admin Web screen count
**21 screens**, unchanged. Retheme only this pass — RBAC/read-only/audit decisions (C15–C17) fully preserved and unmodified.

## 4. Screens KEEP
All 19 original Family screens on Mobile (Login, OTP, Tasks, Create Task, Task Detail, Calendar, Create Event, Checklists, Create Checklist, Checklist Detail, Shopping List, Add Shopping Item, Notifications, Family, Invite Member, Family Settings, Settings, Profile) — content and logic unchanged, only re-homed under the Gia đình/Tôi nav sections. All 19 User Web screens, all 21 Admin Web screens — unchanged content, retheme only.

## 5. Screens ADAPT
- `home` (Mobile) — content unchanged, role changed: no longer the app's own Home; now the Gia đình tab's landing screen. Purpose text updated accordingly.
- `ai` (Mobile) — copy reworked to describe a cross-domain assistant (Shopping/Deal/Family/Business) while preserving the exact Suggestion→Review→Confirm→Execute mechanism unchanged.

## 6. Screens REWORK
- Mobile's bottom navigation shell — rebuilt from 5 Family-tabs (Home/Calendar/Tasks/AI/More) to the approved 5 tabs (Trang chủ/AI/Deal/Gia đình/Tôi), including new icon set and a `SECTION_MAP` driving active-tab highlighting across all 28 screens.
- Mobile's builder-sidebar `NAV_STRUCTURE` — regrouped to reflect the CHỌNAI IA (Trang chủ / AI / Deal / Gia đình / Tôi / Shopping-module / nested / sheets) instead of the old Family-flat grouping.

## 7. Screens NEW
`trangChu`, `dealRadar`, `toi`, `aiMemory`, `preferences`, `business`, `businessLead`, `productList`, `productDetail` — all on Mobile, all with real content grounded in the CHỌNAI source pack boards (Deal Score badges, target-price progress bars, AI Memory category counts, data-rights toggles, the exact Business lead-form fields, product cards with Deal Score). **Bounded, not exhaustive** — e.g. no separate price-history-chart screen or product-comparison-table screen was built (the boards show these); this pass built one representative screen per new pillar area rather than full 1:1 parity with every board panel.

## 8. Components reused
All 30 existing Component Library entries — TaskRow, EventRow, ChecklistItem, ShoppingItem, MemberRow, NotificationRow, Button, Input, Avatar, Switch, Card, EmptyState, ErrorState, Skeleton, AIMessage, AISuggestion, AIActionCard, Modal, BottomSheet, etc. — used unchanged in the re-homed Family screens.

## 9. New components implemented
The 5 previously-approved-as-metadata components (Chip, ProductCard, DealScoreBadge, ComparisonTable, LeadForm) now have **real visual usage inside the new Mobile screens**: Chip (interest tags in Preferences, needs-checkboxes in the Lead form), ProductCard (Deal Radar watchlist, Product List), DealScoreBadge (Product List, Product Detail, Deal Radar), ComparisonTable-pattern (Business screen's solution-score bar — a simplified inline version, not the full multi-vendor table from the board), LeadForm (Business Lead sheet, exact fields: full name, phone, company name, needs checkboxes). **Standalone demo cards for these 5 in `Component Library.dc.html` itself were not built this pass** — they remain documented-only there (props/states/token requirements), per the prior approval; their first real visual implementation is in the Mobile screens themselves, which is arguably the more useful proof of the pattern.

## 10. Navigation changes
Mobile: 5-tab bottom nav rebuilt (Trang chủ/AI/Deal/Gia đình/Tôi) with `SECTION_MAP` covering all 28 screens' active-tab logic; builder sidebar regrouped into 7 groups. User Web/Admin Web: sidebar navigation unchanged this pass (flagged as remaining work).

## 11. Route changes
No production route contract was invented (per instruction: don't invent API/DB, and route strings here are documentation, not backend contracts). New Mobile screens use illustrative routes (`/`, `/deal`, `/toi`, `/toi/ai-memory`, `/toi/preferences`, `/toi/business`, `/toi/business/lead`, `/shopping/search`, `/shopping/products/[id]`) consistent with the approved CHỌNAI IA tree — these are proposed, not confirmed against a real backend route table (none exists yet, same gap noted in V3/design-token reviews).

## 12. Design-token validation
✅ All Mobile/User Web/Admin Web hex literals bulk-retheme: `#2563EB→#6C5CE7` (primary), `#16A34A→#26CC71` (success), `#D97706→#F1C40F` (warning), plus dependent tint/shade literals (`#EEF2FF→#EFEBFC`, `#DCFCE7→#E3FBEE`, `#FEF3C7→#FEF9E3`, hover/dark variants). `#DC2626` (error) and `#FF6B68` (new deal accent, used in the new Deal/Shopping screens) both confirmed **not** conflated — verified via the same grep-based check used in the token reconciliation. `radius.pill` (9999) used for all new chip/badge shapes in the new screens.

## 13. VI/EN validation
All new Mobile screens' strings use named translation keys (`t.cn*`, `t.cnaut*`) — verified via the same automated ternary-detection pass used throughout this project; one batch of 30 inline-ternary bugs was introduced while authoring the new screens and caught/fixed before delivery (confirmed zero `{{ isVi ? }}` template-hole occurrences remain).

## 14. Accessibility validation
New screens follow the same conventions as the rest of the file: `tabindex` on interactive placeholder fields, `aria-label` on icon-only buttons, status conveyed in text (e.g. "Deal Score 94", not color alone), 44px-minimum tap targets on all new buttons/rows. No new accessibility regression introduced; not independently re-audited beyond pattern-consistency with already-approved screens.

## 15. Responsive validation
Mobile: unaffected structurally (single 390px frame, unchanged mechanism). User Web/Admin Web: the previously-fixed frame-scaling/doc-panel-wrap behavior (validated earlier in this project) is untouched by the color-only retheme — re-verified via a clean render with zero console errors on both files.

## 16. API intent changes
New Mobile screens' API intents are explicitly marked "(nguồn: CHONAI_SOURCE_PACK)" rather than presented as confirmed contracts — e.g. `GET /home/summary`, `GET /deal-radar/watchlist`, `GET /ai-memory`, `POST /business/leads`, `GET /shopping/products`. **None of these are invented as if real** — they're documentation placeholders grounded in the source boards' screen content, consistent with how every other unconfirmed endpoint in this project has been handled (flagged, not asserted).

## 17. Authorization changes
None. Family role matrix (C7/C13/C14) and Admin RBAC (C15) are completely unchanged. New screens (AI Memory, Business, Deal Radar) carry no new authorization claim — `aiMemory`'s doc panel notes "only the data owner may view/edit/delete their own AI Memory," a restatement of ordinary self-data-ownership, not a new role system.

## 18. C12 status
**Unchanged, still open.** No new screen in this pass touches invitation/expiry content at all — C12 was not revisited.

## 19. C1–C18 status
C1–C17: unchanged, not reopened. C18 (Family is optional): unchanged, still resolved-by-source — note that this rework pass did **not** yet implement a family-less personal mode in the auth/data model (that's a backend/data concern flagged in `PRODUCT_ARCHITECTURE_RECONCILIATION_V3.md`/`V2.md`, out of scope for a frontend design rework).

## 20. New unresolved issues
No new C19+ issue is created. One implementation-scope gap is flagged for the record, not converted into a product decision (per this task's own instruction not to invent decisions for missing depth):
- **STATUS = SOURCE MISSING, scope note (not a new issue number):** User Web and Admin Web have not yet received the CHỌNAI navigation/IA rework that Mobile received in this pass. When that work is scheduled, it should follow the same pattern established here (SECTION_MAP-driven nav, new pillar screens grounded in the same source boards).

---

**Waiting for review and approval. Not proceeding to AI coding. Mobile fully reworked; User Web/Admin Web retheme-only; Component Library documented-only for the 5 new components (real visual usage exists in the new Mobile screens instead).**

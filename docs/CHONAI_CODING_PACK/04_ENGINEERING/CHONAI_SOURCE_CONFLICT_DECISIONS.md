# CHỌNAI Source Conflict Decisions

**Status: analysis only. No API endpoints, DB tables, migrations, or code created. No other file modified.**

## Conflict 1 — Business LeadForm field count

### 1. Conflict summary
The approved Component Library defines `LeadForm` with exactly 4 fields. A recovered source board ("BƯỚC 35.7" / the mobile UI/UX composite's lead-form panel) shows a form with 7 data fields plus a consent checkbox.

### 2. Evidence
| Field | Existing Approved | New Source | Source Evidence | Recommendation |
|---|---|---|---|---|
| Full name (Họ và tên) | ✓ | ✓ | Present in both | Keep |
| Phone (Số điện thoại/SĐT) | ✓ | ✓ | Present in both | Keep |
| Company name (Tên doanh nghiệp) | ✓ | ✓ | Present in both | Keep |
| Needs (Nhu cầu / Nhu cầu chính) | ✓ | ✓ | Present in both — source shows it as a multi-select chip field rather than free text | Keep field, flag input-type difference (see §5) |
| **Email** | ✗ | ✓ | Shown as a labeled input in the source form | Additional field — see §6 |
| **Số lượng nhân sự** (company size) | ✗ | ✓ | Shown as a range dropdown ("20–50 nhân sự" etc.) | Additional field — see §6 |
| **Ngân sách dự kiến** (expected budget) | ✗ | ✓ | Shown as a dropdown ("Dưới 2 triệu/tháng" etc.) | Additional field — see §6 |
| Consent checkbox | ✗ | ✓ | "Tôi đồng ý cho CHỌNAI liên hệ tư vấn" | Not a data field — a legal/consent gate, see §6 |

The 3 additional data fields, exactly as shown in source, are: **Email, Số lượng nhân sự (company-size range), Ngân sách dự kiến (budget range)**.

### 3. Existing approved decision
Component Library's `LeadForm` metadata states its fields are the exact approved set: full name, phone, company name, needs — explicitly called out as "đúng các trường đã duyệt" (the exact approved fields), implying that set was a deliberate, bounded decision at the time, not an incomplete draft.

### 4. New source evidence
The recovered board is a fuller, more production-looking mockup than anything previously available for Business — screen-labeled, includes a success-state confirmation code, and sits in a dedicated Business flow context ("BƯỚC 35.7") rather than a generic component-kit panel. It reads as a genuine screen design, not a placeholder.

### 5. Conflict analysis
Three readings are possible:
- **(A) Supersede:** the 7-field form is a later, more complete version and should replace the 4-field approved spec.
- **(B) UI/example variant:** the 7-field form is a specific mockup instance (e.g., for a particular vertical/flow) and the approved 4-field `LeadForm` remains the general-purpose component.
- **(C) Ambiguous:** nothing in either source states which is authoritative over the other — the 4-field version was an explicit product decision; the 7-field version is a UI mockup with no accompanying rationale for why it has more fields, and no board explicitly deprecates the 4-field version.
**This is genuinely (C).** There is no dated/versioned evidence establishing precedence either way, and the two sources disagree on a concrete, product-meaningful question (what data Business leads capture). Choosing (A) or (B) here would be inventing precedence that doesn't exist in either source.

### 6. Recommended resolution
**NEEDS PRODUCT DECISION.** Recommend the product owner choose one of:
- Expand the approved `LeadForm` to 7 fields (adopt Email + company-size + budget-range as mandatory/optional fields, per source), and update Component Library + all Business screens/API-proposal consistently; or
- Keep the approved 4-field `LeadForm` and treat the 7-field board as a richer *reference/aspirational* mockup not yet promoted to the component spec.
Also flag as a secondary, smaller decision: whether "Needs" should be free-text (as currently approved) or multi-select chips (as shown in the new board) — a UI/input-type question, not a field-count question, but it affects validation either way.

### 7. Decision required from Product/Design
**Product decision** on field set (adopt 7 vs. keep 4) — this changes what data is collected and stored about a prospective B2B customer, which is a business/legal question (data collection scope), not a design-only one.

### 8. Impact
- **Component Library:** `LeadForm`'s documented "approved exact fields" note must be updated to whichever set is chosen — currently it flatly asserts the 4-field set is final, which would need correction either way (either to add 3 fields, or to explicitly note the 7-field mockup is non-authoritative).
- **Mobile / User Web:** `businessLead` screens currently render the 4-field version (per the built `.dc.html` files) — would need a rebuild only if the 7-field version is adopted.
- **API:** `CHONAI_API_DB_CONTRACT.md`'s proposed `POST /business/leads` request shape (`fullName, phone, companyName?, needs`) would need 3 more optional/required fields added if 7 is adopted.
- **Database:** `business_leads` table would need 3 more columns (`email`, `company_size_range`, `budget_range`) if adopted — none currently exist even as PROPOSED.
- **Validation:** Email needs format validation; company-size/budget as dropdowns need an approved enum of ranges (not yet specified in either source — the exact range boundaries shown, e.g. "20–50 nhân sự," would need to be confirmed as the approved enum, not just an illustrative example).
- **Analytics:** company-size and budget-range are exactly the kind of fields a sales/lead-scoring process would want — if adopted, they're plausibly intended for lead qualification/routing, which is a downstream business-process decision this document does not make.

---

## Conflict 2 — Primary typeface

### 1. Conflict summary
Three source boards state three different primary typefaces for CHỌNAI.

### 2. Evidence
| Source Board | Typeface | Evidence | Scope |
|---|---|---|---|
| Summary/overview poster ("TỔNG QUAN SẢN PHẨM," appears 2×) | SF Pro Display | Stated in a compact "DESIGN SYSTEM" reference panel alongside color dots | Whole-product overview panel — high-level reference, low detail |
| Architecture composite ("1. KIẾN TRÚC SẢN PHẨM," appears 3×) | SF Pro / Inter | Stated in its "DESIGN SYSTEM" panel, listed as two names together | Whole-product overview panel — same tier of detail as above, but names two fonts jointly rather than one |
| Dedicated design-system board ("BƯỚC 11 – DESIGN SYSTEM CHỌNAI") | **Be Vietnam Pro** | Stated explicitly as "Font chính" (main/primary font) with a full type-scale specimen (H1–Caption, exact px/line-height per level) | A dedicated, single-purpose typography board — the most detailed and specific source on this exact question |

### 3. Existing approved decision
No prior CHONAI_DESIGN_TOKEN_DECISIONS.md/FINAL_REVIEW decision addressed typeface at all — all prior token decisions (D1–D8) covered color/spacing/radius/elevation/motion, not type. This is a genuinely new question, not a reopening of an existing approved decision.

### 4. New source evidence
See table above — all three data points come from the same newly recovered pack; none is older/newer than another in a way either board discloses.

### 5. Conflict analysis
Possible readings:
- **Alternatives:** the boards simply disagree, produced at different times or by different people without reconciliation.
- **Platform-specific:** "SF Pro Display" could plausibly mean "the iOS-native system font," while "Be Vietnam Pro" is a deliberate cross-platform web font choice — a real, common pattern (use SF Pro only where the OS provides it natively, ship Be Vietnam Pro everywhere else). But no board states this split explicitly.
- **Typography hierarchy:** could mean "SF Pro Display for headings, Be Vietnam Pro for body," but no board shows a mixed-family type scale — the "BƯỚC 11" board's specimen uses one family across all levels (H1 through Caption), which argues against a hierarchy reading.
- **Inconsistent historical boards:** the most likely reading given the "1. KIẾN TRÚC SẢN PHẨM" board names *two* fonts jointly ("SF Pro / Inter") in a way that itself looks like an unresolved placeholder rather than a deliberate two-font system.
**No board explicitly states any of these interpretations — all are speculation.** The one fact that can be stated confidently is that "BƯỚC 11" is the more specific, dedicated, single-purpose source (a real type-scale specimen vs. a compact reference chip in a bigger poster) — but "more detailed" is not the same evidence as "more authoritative," and nothing establishes that.

### 6. Recommended resolution
**NEEDS DESIGN DECISION.** The source does not provide enough evidence to determine a canonical typeface. Recommend the product/design owner either (a) confirm Be Vietnam Pro as canonical (on the reasonable-but-not-source-proven basis that it's the only board with a real type-scale specimen), or (b) confirm a deliberate SF-Pro-native / Be-Vietnam-Pro-web split if that was in fact the intent, or (c) supply a newer/dated board that supersedes the other two.

### 7. Decision required from Product/Design
**Design decision** — does not change product behavior, but does change every screen's visual output across Mobile/Web/Admin, so it should not be picked implicitly by whoever implements it first.

### 8. Impact
- **Design tokens:** no `typography.json` value currently encodes a font-family choice pinned to this decision — whichever font is chosen becomes the first canonical `font-family` token value.
- **Mobile:** Flutter would need the chosen font bundled (Be Vietnam Pro is not a system font on either iOS or Android and would need shipping as an asset; SF Pro Display is iOS-native only, requiring a fallback substitution on Android either way).
- **User Web / Admin Web:** whichever is chosen needs a `@font-face`/Google-Fonts inclusion — Be Vietnam Pro is freely available via Google Fonts; SF Pro Display is Apple-licensed and not legally embeddable on non-Apple platforms via a web `@font-face` — **this is itself a relevant fact for the decision**, since "SF Pro Display" cannot be legitimately used as a general cross-platform web font without violating Apple's font license, while "Be Vietnam Pro" can.
- **Component Library:** the documented font stack in every component's styling would need to be updated consistently once decided — currently the built `.dc.html` files use a generic `Inter,sans-serif` stack inherited from the base Family OS design system, which itself is not any of the three candidates above and would need to change regardless of which one is chosen.

---

## DECISION STATUS

LeadForm:
RESOLVED — APPROVED PRODUCT DECISION

**Approved 2026-08-13.** The canonical CHỌNAI Business LeadForm is now 7 fields: Full name, Phone, Email, Company name, Số lượng nhân sự, Ngân sách dự kiến, Needs. The prior 4-field version is retained as historical source/spec context only, not as evidence the source itself declared 7 fields canonical — this is a product decision made on top of an acknowledged ambiguity (§5 above), not a re-reading of the source. Applied to: Component Library `LeadForm` metadata, Mobile `businessLead` sheet, User Web `businessLead` modal, and `CHONAI_API_DB_CONTRACT.md`'s Business lead-request shape.

Typeface:
RESOLVED — APPROVED DESIGN DECISION

**Approved 2026-08-13.** Be Vietnam Pro is the canonical CHỌNAI typeface across Mobile, User Web, Admin Web, Component Library, and design tokens. SF Pro Display and SF Pro/Inter remain historical source references, not the chosen direction — this is a decision made to give CHỌNAI a consistent, freely-embeddable, VI/EN-capable cross-platform type system, not a claim that the source unambiguously selected it (the licensing point in §8 above was one supporting factor among several, not the sole reason). Applied to: `tokens/typography.json`, and the Google Fonts import + every inline `font:` declaration across Mobile.dc.html, User Web.dc.html, Admin Web.dc.html, and Component Library.dc.html.

---

**Stopping here. No API endpoints, database tables, migrations, or code were created. No other file was modified.**

# CHỌNAI API/DB Final Review (Phase 0D)

**Status: review of the finalized draft contract. No source code, migrations, database changes, or infrastructure created. No new C-issues.**

## What is approved
- **LeadForm field set (7 fields)** — Full name, Phone, Email, Company name, Số lượng nhân sự, Ngân sách dự kiến, Needs. `APPROVED DECISION`, per `CHONAI_SOURCE_CONFLICT_DECISIONS.md`.
- **Be Vietnam Pro typeface** — unrelated to this contract's data model, but confirmed applied across all four `.dc.html` files and `tokens/typography.json` in the prior phase.
- **The Family module's API/DB** — unchanged, `APPROVED EXISTING SPEC`, untouched by this phase.
- **Admin RBAC (C15), read-only User/Family (C16), audit_logs schema (C17)** — unchanged, untouched by this phase.

Nothing else in `CHONAI_API_DB_CONTRACT.md` carries a plain "APPROVED" status for its overall domain — see below for why.

## What remains proposed
Every table and endpoint drafted this phase for Shopping, Deal Radar, Business, and AI Memory is `PROPOSED — NOT APPROVED` as a whole, even where individual fields are `SOURCE-DERIVED` or (for Business leads) `APPROVED DECISION`. A field being well-evidenced is not the same as a domain contract being signed off by whoever owns that authority — this review does not conflate the two. Specifically now buildable-as-drafted (pending an actual sign-off step outside this document's power to grant):
- Shopping's product browse/detail/compare/merchant-price-list surface.
- Deal Radar's watchlist/price-alert CRUD surface (statuses, target price, tolerance, channels, frequency, quiet hours — all SOURCE-DERIVED).
- Business's lead-capture endpoint (field set APPROVED DECISION) and the solutions catalog's read surface.
- AI Memory's preferences CRUD and memory list/delete/export surface.

## What remains source not provided
- Deal Score / AI Score computation method (Shopping, Deal Radar).
- Merchant/price-data ingestion source — which feed, scraper, or provider populates `product_merchant_prices` / `price_history_points`.
- CHỌNAI Pro subscription price, billing cycle, and payment processor.
- Business solutions-catalog maintenance process (who curates/updates vendor data) and `ai_fit_score` computation.
- Exact enum values for LeadForm's company-size and budget-range dropdowns (the source board's ranges are illustrative, not confirmed as the approved enum).
- AI Memory retention/deletion semantics (hard delete vs. soft delete/tombstone) and whether raw conversation transcripts are persisted at all.
- Connected-retailer-account (Shopee/Lazada/Tiki/TikTok Shop) OAuth/integration mechanics.
- Cloud provider / infrastructure vendor (unchanged from all prior reviews).

## What remains blocked, and exactly why
| Blocked item | Domain | Exact reason |
|---|---|---|
| `price-ingest` job / merchant price data | Shopping, Deal Radar | No data source named in any recovered board — building this would require inventing a scraper or a paid data provider, which is out of scope for design/documentation work |
| `POST /deal-radar/subscription/upgrade` | Deal Radar | No payment processor, price, or billing cycle specified anywhere |
| `business/leads` sales-routing (where does a new lead go operationally) | Business | No CRM/inbox destination named |
| Business solutions-catalog data entry | Business | No board shows how MISA/FastWork/Bravo-style entries get into the catalog or stay current |
| AI Memory connected-retailer accounts | AI Memory | No OAuth scope, provider API, or consent flow specified for any of the four named retailers |
| AI Memory retention semantics | AI Memory | UI shows the delete-all/export actions exist; no board shows what the backend does when they're invoked |

None of these are treated as product decisions to be silently made — they are engineering/data/legal dependencies genuinely external to what any design board could specify, and are named here so they can be assigned to whoever owns sourcing that information (a data-provider contract, a payment integration, a CRM choice, an OAuth registration with each retailer).

## Final domain status
| Domain | UI | API | DB | Redis/Queue | Status |
|---|---|---|---|---|---|
| Shopping | READY | PROPOSED | PROPOSED | PROPOSED | **PARTIALLY READY** |
| Deal Radar | READY | PROPOSED | PROPOSED | PROPOSED | **PARTIALLY READY** |
| Business | READY | PROPOSED | PROPOSED | PROPOSED | **PARTIALLY READY** |
| AI Memory | READY | PROPOSED | PROPOSED | PROPOSED | **PARTIALLY READY** |

Consistent with `CHONAI_API_DB_CONTRACT.md`'s Final Status Matrix. No domain was forced to READY — each still has at least one hard, named external dependency. No domain remains at the prior phase's flat BLOCKED either — the CRUD/read surface within each domain is now concrete and specific enough to hand to implementation, with the blocked sub-features clearly fenced off from the rest.

---

**Stopping here. No source code, migrations, database changes, or infrastructure were created or modified. No new C-issues created.**

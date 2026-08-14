# CHỌNAI API/DB Contract — Final Draft (Phase 0D)

**Status: this is a finalized DRAFT contract ready for engineering sign-off — not itself a sign-off event.** Per this phase's instruction, domains move from BLOCKED toward READY only where source + approved decisions genuinely support it; none is forced to READY where real information is missing. No source code, migrations, or infrastructure created.

## Classification legend
- **SOURCE-DERIVED** — grounded in a specific recovered board (cited).
- **APPROVED DECISION** — an explicit product/design decision made in this project (LeadForm 7-fields, Be Vietnam Pro typeface; C1–C18).
- **APPROVED EXISTING SPEC** — the Family module's real, approved API/DB (`uploads/family-os-mvp-spec/docs/`).
- **PROPOSED — NOT APPROVED** — a reasonable draft with no source/decision grounding; needs sign-off.
- **SOURCE NOT PROVIDED** — genuinely unknown; not invented.

---

## 1. SHOPPING

### Scope (SOURCE-DERIVED)
Product search/browse, product detail with AI verdict, multi-product comparison, multi-merchant price listing. **No checkout/cart/payment/order/fulfillment** — confirmed absent; "Mua ngay" always redirects to an external merchant (SOURCE-DERIVED: "Mua ngay → Shopee Mall").

### Entities
```
products                                              PROPOSED — NOT APPROVED (shape); fields individually classified
  id              uuid PK
  name            text NOT NULL                        SOURCE-DERIVED (ProductCard)
  brand           text                                  SOURCE-DERIVED (ProductCard)
  category        text                                  SOURCE-DERIVED (filter panels show category)
  image_url       text                                  SOURCE-DERIVED (ProductCard)
  ai_score        smallint CHECK 0-100                  SOURCE-DERIVED ("AI Score X/100" shown distinct from Deal Score in comparison tables)
  deal_score      smallint CHECK 0-100                  SOURCE-DERIVED (DealScoreBadge)
  created_at      timestamptz NOT NULL
  updated_at      timestamptz NOT NULL
  INDEX (category), INDEX (deal_score), INDEX (ai_score)

merchants                                             SOURCE-DERIVED (existence); shape PROPOSED
  id              uuid PK
  name            text NOT NULL                        SOURCE-DERIVED (named retailers: Điện Máy Xanh, FPT Shop, MediaMart, Nguyễn Kim, CellphoneS, Tiki Trading, Shopee Mall, Lazada)
  logo_url        text
  affiliate_ref   text                                  PROPOSED (affiliate-network tracking reference — mechanism SOURCE NOT PROVIDED)
  created_at      timestamptz NOT NULL

product_merchant_prices                               SOURCE-DERIVED (existence — multi-merchant price panel); shape PROPOSED
  id              uuid PK
  product_id      uuid FK → products.id NOT NULL
  merchant_id     uuid FK → merchants.id NOT NULL
  price           numeric(14,2) NOT NULL
  product_url     text                                  SOURCE-DERIVED (each merchant row links out — "Xem")
  observed_at     timestamptz NOT NULL
  UNIQUE (product_id, merchant_id, observed_at) — or keep only latest row per pair; retention model PROPOSED
  INDEX (product_id)
```
Price history is modeled once, shared with Deal Radar (§2) — not duplicated here.

### API
| Method | Path | Purpose | Auth | Request | Response | Errors | Status |
|---|---|---|---|---|---|---|---|
| GET | /shopping/products | Search/list | required | `q,category,minPrice,maxPrice,brand,sort,page,pageSize` | `{items,total,page}` | 400 | PROPOSED |
| GET | /shopping/products/:id | Detail | required | — | `Product` | 404 | PROPOSED |
| GET | /shopping/products/:id/merchant-prices | Multi-merchant price list | required | — | `{items:[{merchant,price,url,observedAt}]}` | 404 | PROPOSED |
| POST | /shopping/products/compare | Compare 2–4 | required | `{productIds}` | `{items:[Product]}` | 400,404 | PROPOSED |
| POST | /ai/shopping/assess | AI verdict text | required | `{productId}` | `{verdict}` | 404,502 | PROPOSED |

### Redis / Queue
Search-result cache (short TTL) and merchant-price cache (short TTL, prices change often) — PROPOSED. No Shopping-specific queue; price refresh is owned by Deal Radar's `price-check`/ingestion jobs (§2) and shared.

### Blockers (SOURCE NOT PROVIDED — not invented)
Merchant price-data ingestion source (which feed/scraper/API populates `product_merchant_prices`); `ai_score`/`deal_score` computation method.

---

## 2. DEAL RADAR

### Scope (SOURCE-DERIVED, most detailed domain)
Watchlist with target price + tolerance band, 3-status lifecycle (đang theo dõi / đạt mục tiêu / hết theo dõi — SOURCE-DERIVED, exact tab labels), price alerts (3 types: đạt mục tiêu / giảm thêm X / giá tăng trở lại), multi-channel delivery (App/Email/SMS, independently toggleable), 3 frequency modes (ngay lập tức / tóm tắt hàng ngày / tóm tắt hàng tuần), quiet hours, price history at 4 ranges (30d/90d/6m/1y) with statistics. A free-tier watchlist cap of 50 items + a "CHỌNAI Pro" unlimited tier — SOURCE-DERIVED existence, billing details SOURCE NOT PROVIDED.

### Entities
```
price_history_points                                  SOURCE-DERIVED (existence, ranges); shape PROPOSED
  id              uuid PK
  product_id      uuid FK → products.id NOT NULL
  merchant_id     uuid FK → merchants.id NULLABLE (null = aggregate/best-price point)
  price           numeric(14,2) NOT NULL
  observed_at     timestamptz NOT NULL
  INDEX (product_id, observed_at)

deal_watchlist_items                                  SOURCE-DERIVED (3-tab model)
  id              uuid PK
  user_id         uuid FK → users.id NOT NULL
  product_id      uuid FK → products.id NOT NULL
  target_price    numeric(14,2)                         SOURCE-DERIVED
  target_tolerance numeric(14,2)                        SOURCE-DERIVED ("Khoảng cho phép ± 200.000đ")
  status          text CHECK IN ('watching','target_reached','stopped') default 'watching'   SOURCE-DERIVED (3 tabs)
  created_at      timestamptz NOT NULL
  UNIQUE (user_id, product_id), INDEX (user_id, status)

price_alerts                                          SOURCE-DERIVED
  id              uuid PK
  user_id         uuid FK → users.id NOT NULL
  product_id      uuid FK → products.id NOT NULL
  alert_type      text CHECK IN ('target_reached','price_drop_amount','price_increase') SOURCE-DERIVED (3 alert kinds shown)
  target_price    numeric(14,2)
  channels        text[] CHECK subset of ('app','email','sms')                          SOURCE-DERIVED (3 channels)
  frequency       text CHECK IN ('immediate','daily_digest','weekly_digest') default 'immediate'  SOURCE-DERIVED
  quiet_hours_start time, quiet_hours_end time            SOURCE-DERIVED ("22:00–07:00")
  status          text CHECK IN ('active','triggered','cancelled') default 'active'
  created_at      timestamptz NOT NULL
  INDEX (product_id), INDEX (user_id)

user_subscriptions                                    SOURCE-DERIVED (existence only); shape PROPOSED
  user_id         uuid PK/FK → users.id
  plan            text CHECK IN ('free','pro') default 'free'   SOURCE-DERIVED ("CHỌNAI Pro" badge)
  watchlist_limit int NULLABLE (50 for free, null = unlimited for pro)  SOURCE-DERIVED ("tối đa 50 sản phẩm")
  started_at      timestamptz
  -- billing amount, cycle, payment method: SOURCE NOT PROVIDED, not modeled
```

### API
| Method | Path | Purpose | Auth | Request | Response | Errors | Status |
|---|---|---|---|---|---|---|---|
| GET | /deal-radar/watchlist | List (by status) | required, owner-only | `status?` | `{items}` | — | PROPOSED |
| POST | /deal-radar/watchlist | Follow product | required, owner-only | `{productId,targetPrice?,tolerance?}` | `WatchlistItem` | 404,409 | PROPOSED |
| PATCH | /deal-radar/watchlist/:id | Update target/status | required, owner-only | `{targetPrice?,tolerance?,status?}` | `WatchlistItem` | 404 | PROPOSED |
| GET | /deal-radar/products/:id/price-history | History series | required | `range=30d\|90d\|6m\|1y` | `{points,stats}` | 404 | PROPOSED |
| POST | /deal-radar/price-alerts | Create alert | required, owner-only | `{productId,alertType,targetPrice?,channels,frequency,quietHours?}` | `PriceAlert` | 400,404 | PROPOSED |
| PATCH/DELETE | /deal-radar/price-alerts/:id | Update/cancel | required, owner-only | — | — | 404 | PROPOSED |
| GET | /deal-radar/subscription | My plan + usage | required, owner-only | — | `{plan,watchlistLimit,used}` | — | PROPOSED |
| POST | /deal-radar/subscription/upgrade | Upgrade to Pro | required, owner-only | — | — | — | **BLOCKED — no payment processor/billing spec exists** |

### Redis / Queue
`price-check` job (BullMQ, per approved queue tech): evaluates active watchlist/alerts against latest `price_history_points`, enqueues a `notifications` job on trigger — SOURCE-DERIVED concept ("AI theo dõi 24/7"), mechanics PROPOSED. **A `price-ingest` job (populating `price_history_points`/`product_merchant_prices` from the outside world) is BLOCKED — the data source is SOURCE NOT PROVIDED; do not invent a scraper or provider.** Redis: price-history read cache (short TTL).

### Blockers
Deal Score computation; price-data ingestion source; Pro subscription billing (amount/cycle/processor).

---

## 3. BUSINESS

### Scope
Business Advisor (AI recommendation chat), solution catalog/comparison (named real vendors), lead capture. LeadForm fields **APPROVED DECISION** (7 fields, `CHONAI_SOURCE_CONFLICT_DECISIONS.md`).

### Entities
```
business_leads                                        Fields individually classified
  id                  uuid PK
  user_id             uuid FK → users.id NOT NULL       PROPOSED (assumes authenticated submission — no anonymous-lead board found)
  full_name           text NOT NULL                     APPROVED DECISION (LeadForm)
  phone               text NOT NULL                     APPROVED DECISION (LeadForm)
  email               text NOT NULL                     APPROVED DECISION (LeadForm)
  company_name        text                              APPROVED DECISION (LeadForm)
  company_size_range  text                              APPROVED DECISION (LeadForm); enum values SOURCE NOT PROVIDED — the source board's ranges are illustrative only
  budget_range        text                              APPROVED DECISION (LeadForm); enum values SOURCE NOT PROVIDED, same caveat
  needs               text NOT NULL                     APPROVED DECISION (LeadForm)
  consent_at          timestamptz NOT NULL               SOURCE-DERIVED (explicit consent checkbox shown)
  request_code        text UNIQUE                        SOURCE-DERIVED (e.g. "TUVN-250813-00123" shown on success screen); generation algorithm SOURCE NOT PROVIDED
  status              text CHECK IN ('new','contacted','closed') default 'new'   PROPOSED
  created_at          timestamptz NOT NULL
  INDEX (user_id), INDEX (status)

business_solutions                                    SOURCE-DERIVED (existence, fields); maintenance process SOURCE NOT PROVIDED
  id              uuid PK
  name            text NOT NULL                          SOURCE-DERIVED (named vendors: MISA AMIS, MISA SME.NET, Meinvoice.vn, MISA eSign, MISA Salary, FastWork, Bravo)
  vendor          text
  category        text CHECK IN ('accounting','einvoice','digital_signature','hr','other')  SOURCE-DERIVED (Kế toán/Hóa đơn/Chữ ký số/Nhân sự/Khác)
  price_from      numeric(14,2)                          SOURCE-DERIVED ("Từ 1.680.000đ/tháng")
  price_unit      text                                    SOURCE-DERIVED ("/tháng")
  ai_fit_score    smallint CHECK 0-100                    SOURCE-DERIVED ("AI phù hợp 94%")
  trusted_by_count int                                    SOURCE-DERIVED ("Được 236 doanh nghiệp tin dùng")
  rating          numeric(2,1)                            SOURCE-DERIVED
  created_at, updated_at timestamptz NOT NULL
  INDEX (category)
```

### API
| Method | Path | Purpose | Auth | Request | Response | Errors | Status |
|---|---|---|---|---|---|---|---|
| POST | /business/leads | Submit lead | required | 7-field LeadForm body + consent | `BusinessLead` | 400 (fullName/phone/email/needs required) | PROPOSED, field set APPROVED DECISION |
| GET | /business/leads/me | My leads | required, owner-only | — | `{items}` | — | PROPOSED |
| GET | /business/solutions | List/filter | required | `category?,sort?` | `{items}` | — | PROPOSED |
| GET | /business/solutions/:id | Detail | required | — | `Solution` | 404 | PROPOSED |
| POST | /business/solutions/compare | Compare 2–3 | required | `{solutionIds}` | `{items}` | 400,404 | PROPOSED |
| POST | /ai/business/advisor | AI recommendation | required | `{needs}` | `{recommendations,bundlePrice?}` | 502 | PROPOSED |

### Redis / Queue
Solutions-list cache (longer TTL, catalog changes rarely) — PROPOSED. On lead creation: enqueue a notification job to an internal sales channel — **destination (CRM/inbox) SOURCE NOT PROVIDED, BLOCKED.**

### Audit
Lead creation should write an `audit_logs` row (`BUSINESS_LEAD_CREATE`) — extension of the approved C17 pattern, itself PROPOSED not re-approved here.

### Blockers
Solutions-catalog data source/maintenance process; `ai_fit_score` computation; bundle-pricing logic; sales-routing destination for new leads; exact enum values for company-size/budget ranges.

---

## 4. AI MEMORY

### Scope
Explicit separation maintained: **User Profile** (already approved, out of scope here) / **Preferences** / **AI Memory**. Categorized memory entries with item counts (SOURCE-DERIVED). Explicit data rights: view all, edit/delete individual, delete-all, export ("Tải dữ liệu của tôi về máy") — all SOURCE-DERIVED as UI actions. Explicit privacy principle, SOURCE-DERIVED: **CHỌNAI does not sell personal data to third parties.**

### Entities
```
user_preferences                                      SOURCE-DERIVED
  user_id                       uuid PK/FK
  interests                     text[]
  budget_range                  text
  preferred_channels             text[]
  purchase_time_of_day           text                   SOURCE-DERIVED ("Thường mua online vào... Tối")
  product_priority                text                  SOURCE-DERIVED ("Ưu tiên sản phẩm: chất lượng tốt, bền")
  compares_price_before_buying    boolean
  tracks_price_before_buying      boolean
  updated_at                     timestamptz NOT NULL

ai_memory_entries                                     SOURCE-DERIVED (categories+counts)
  id              uuid PK
  user_id         uuid FK NOT NULL
  category        text CHECK IN ('shopping','family','business','preferences')   SOURCE-DERIVED
  summary         text NOT NULL
  item_ref        jsonb                                  PROPOSED (link back to the concrete remembered thing, e.g. a product id)
  created_at      timestamptz NOT NULL

connected_retailer_accounts                           SOURCE-DERIVED (existence — icons shown); shape/integration PROPOSED, largely BLOCKED
  id              uuid PK
  user_id         uuid FK NOT NULL
  retailer        text CHECK IN ('shopee','lazada','tiki','tiktok_shop')  SOURCE-DERIVED
  connected_at    timestamptz
  external_ref    text                                    PROPOSED — OAuth/integration mechanism SOURCE NOT PROVIDED
```

### API
| Method | Path | Purpose | Auth | Request | Response | Status |
|---|---|---|---|---|---|---|
| GET | /ai-memory | List (by category) | required, owner-only | `category?` | `{items}` | PROPOSED |
| DELETE | /ai-memory/:id | Delete one entry | required, owner-only | — | 204 | PROPOSED |
| DELETE | /ai-memory | Delete-all | required, owner-only | — | 204 | PROPOSED — action SOURCE-DERIVED, backend semantics (hard vs soft delete) SOURCE NOT PROVIDED |
| GET | /ai-memory/export | Data export/portability | required, owner-only | — | file/JSON | PROPOSED — action SOURCE-DERIVED, format SOURCE NOT PROVIDED |
| GET/PATCH | /ai-memory/preferences | Preferences CRUD | required, owner-only | — | `UserPreferences` | PROPOSED |
| GET/POST/DELETE | /ai-memory/connected-accounts | Retailer-account linking | required, owner-only | — | — | **BLOCKED — no OAuth/integration spec exists for any named retailer** |

### Redis / Queue
Preferences read-cache (short TTL). No memory-creation queue — memory entries are presumed written synchronously by the AI Gateway after a conversation turn; this is a PROPOSED mechanism, not confirmed by any board.

### Blockers
Whether raw conversation transcripts are persisted at all (still unconfirmed either way); hard-delete vs. soft-delete/tombstone semantics; connected-retailer-account OAuth integration (entire sub-feature).

---

## Final Status Matrix

| Domain | UI | API | DB | Redis/Queue | Status |
|---|---|---|---|---|---|
| Shopping | READY | PROPOSED (browse/compare surface fully specified; ingestion/scoring unknown) | PROPOSED (same split) | PROPOSED (cache only; ingestion queue BLOCKED) | **PARTIALLY READY** |
| Deal Radar | READY | PROPOSED (watchlist/alert CRUD fully specified; upgrade-to-Pro BLOCKED) | PROPOSED (same split) | PROPOSED (`price-check` PROPOSED; `price-ingest` BLOCKED) | **PARTIALLY READY** |
| Business | READY | PROPOSED (lead-capture fully specified incl. APPROVED field set; solutions-catalog/advisor less certain) | PROPOSED (same split) | PROPOSED (cache PROPOSED; lead-routing destination BLOCKED) | **PARTIALLY READY** |
| AI Memory | READY | PROPOSED (preferences/memory-list/delete/export fully specified; connected-accounts BLOCKED) | PROPOSED (same split) | PROPOSED (cache only) | **PARTIALLY READY** |

No domain reaches READY: each has at least one hard external-dependency gap (a data-ingestion source, a payment processor, an OAuth integration, or an unconfirmed retention model) that cannot be resolved by design/documentation work alone. No domain remains fully BLOCKED either — LeadForm's approval and the V2 source pack's depth genuinely moved every domain's *specifiable* surface (schemas, CRUD endpoints, validation) to a concrete, buildable draft. **"PARTIALLY READY" here means: the CRUD/read surface can be built against this contract; any sub-feature explicitly marked BLOCKED above should not be built until its specific gap closes.**

---

**Stopping here. No source code, migrations, database changes, or infrastructure were created or modified. No new C-issues created.**

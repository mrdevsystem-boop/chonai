# trending-keywords — Architecture (SA decision, 2026-09-18)

## Origin

Owner feedback: "Sản phẩm Hot" is currently 100% Admin-typed keywords. Owner
wants the system to eventually surface products based on what **real users
actually search for** (via the AI chat's `search_products` tool, shipped in
`ai-product-search`), not just Admin's manual picks — "để hiển thị sản phẩm
hot cho cả những người khác" (so other people see it too — i.e. one user's
real search benefits everyone, the way an actual "trending" feature works).

**Real technical constraint, confirmed with the Owner before designing
this:** Accesstrade has no free-text search across its whole catalog —
every `ai_search_keywords` row MUST carry a specific `campaign` (merchant)
to be resolvable at all (`ARCHITECTURE.md` for `ai-product-keywords`,
confirmed live repeatedly this project). A raw string a user typed into AI
chat ("tìm áo khoác đẹp") has no campaign attached — the system cannot
guess one reliably. Owner's explicit decision (asked directly): **fully
automate the tracking/ranking, but require a one-time Admin approval step
(pick a campaign) before a trending term goes live** — not fully automatic
campaign guessing (rejected as too risky/silent-failure-prone), not a
manual-only process (rejected as not really "automatic").

## Decision 1 — Track every real search query

Every real product query already flows through one function:
`ProductDiscoveryService.searchCachedProducts(query, limit)` (built for
`ai-product-search`, called by `AiService`'s `search_products` tool branch
and by `getProductsForYou`). Log the query there — one new method
`ProductDiscoveryService.recordSearchQuery(query: string, userId: string |
null)`, called by `AiService`'s `search_products` branch specifically
(NOT by `getProductsForYou`'s internal calls — those aren't a user typing a
search, they're the system re-querying the user's own past memory entries;
logging those would double-count and pollute the trending signal with
non-search-originated text).

**New table** `product_search_queries` (new migration):
```
id                uuid primary key
query_text        varchar(200)   -- raw text, as the user typed it
query_normalized  varchar(200)   -- normalize() (existing NFD-strip helper from accesstrade.provider.ts), indexed — grouping key
user_id           uuid nullable  -- who searched (nullable: a future guest-search entry point might have no user)
created_at        timestamptz default now()
```
Index on `(query_normalized, created_at)` — the aggregation query (Decision
2) filters by a recent time window and groups by `query_normalized`.

No FK to `users` with `ON DELETE CASCADE` needed for MVP — this is
aggregate analytics data, not user-owned content; losing the `user_id`
association on account deletion is acceptable (same treatment
`audit_logs.actor_user_id` already gets elsewhere in this schema — nullable,
no cascade).

## Decision 2 — Aggregation + candidate table

**New table** `trending_keyword_candidates`:
```
id                  uuid primary key
text                varchar(100)   -- canonical display text: the most-frequent raw query_text for this normalized group
normalized_text     varchar(100)  unique  -- prevents re-inserting a candidate already pending/decided for the same term
search_count        int            -- count in the aggregation window at last computation
status              enum('PENDING','APPROVED','REJECTED')  default 'PENDING'
first_seen_at       timestamptz
last_computed_at    timestamptz
decided_by_admin_id uuid nullable
decided_at          timestamptz nullable
created_ai_search_keyword_id uuid nullable  -- set on APPROVED, FK to the real ai_search_keywords row this candidate became
```

**New scheduler** `TrendingKeywordAggregationScheduler` (mirrors the
existing `ProductKeywordRefreshScheduler`/`PriceCheckScheduler` pattern —
`onModuleInit` + `setInterval`, config-driven interval, e.g.
`TRENDING_AGGREGATION_INTERVAL_SECONDS`, default a sensible value like
21600 = 6h, NOT hardcoded without a config key per this project's existing
convention):
1. Query `product_search_queries` grouped by `normalized_text`, filtered to
   a rolling window (config: `TRENDING_WINDOW_DAYS`, default 7), counting
   occurrences, ordered by count descending, capped at a config limit
   (`TRENDING_TOP_N`, default e.g. 20).
2. For each group whose normalized text does NOT already exist in
   `ai_search_keywords` (any campaign, active or not — don't re-suggest a
   term Admin already has covered) AND does NOT already exist in
   `trending_keyword_candidates` with status PENDING or APPROVED for that
   normalized text (unique constraint enforces this at the DB level too —
   catch the constraint violation and skip, don't crash the job over one
   duplicate), insert a new PENDING candidate row.
3. **Minimum-count floor** (config: `TRENDING_MIN_SEARCH_COUNT`, default
   e.g. 3) — a term searched once by one person is noise, not a trend;
   don't create a candidate below this floor. This is the concrete anti-abuse
   guard against "one search accidentally becomes Hot for everyone."
4. Never touches `ai_search_keywords` directly — only ever writes to
   `trending_keyword_candidates`. The real keyword only comes into
   existence on Admin approval (Decision 3).

## Decision 3 — Admin review UI

**New Admin screen/tab**: `apps/admin/app/product-keywords/page.tsx`
already exists (`ai-product-keywords` feature) — add a second tab/section
on that same page: "Từ khóa hot chờ duyệt" (Trending keywords pending
review), listing `trending_keyword_candidates` where `status = 'PENDING'`,
each row showing `text` + `search_count` + `first_seen_at`, with:
- A campaign `<select>` (or text input, matching the existing manual-add
  form's campaign field exactly — same "Accesstrade owns the campaign
  catalog, not validated against a local enum" rule as
  `create-product-keyword.dto.ts` already documents) + an "Duyệt" (Approve)
  button — on click, calls a new endpoint that creates a real
  `ai_search_keywords` row (via the SAME service method the manual "add
  keyword" form already calls — no duplicate creation logic) with that
  campaign, marks the candidate `APPROVED` + `created_ai_search_keyword_id`
  set.
- A "Từ chối" (Reject) button — marks `REJECTED`, no keyword created. A
  rejected term is not reconsidered even if it keeps trending (the unique
  `normalized_text` constraint already prevents re-insertion) — if the
  Owner wants "reconsider after N days" later, that's a new open item, not
  built now.

**New endpoints** (`admin/product-keywords` controller, PLATFORM_ADMIN only
— same role gate the existing create/toggle/delete routes already use):
- `GET /admin/product-keywords/trending-candidates?status=PENDING`
- `POST /admin/product-keywords/trending-candidates/:id/approve` — body `{ campaign: string }`
- `POST /admin/product-keywords/trending-candidates/:id/reject`

## What this explicitly does NOT do

- Does not change how `search_products`/`getProductsForYou` resolve
  results today — those keep reading `discovered_product_cache`
  unconditionally; a trending candidate contributes nothing to a real
  product result until an Admin approves it and its own background refresh
  cycle populates its cache, exactly like a manually-typed keyword does
  today.
- Does not auto-guess a campaign under any circumstance — the Owner
  explicitly rejected that option as too risky.
- Does not track queries typed anywhere other than the AI chat's
  `search_products` tool for this pass — a future direct "search bar" entry
  point (if one is built later) would need to call the same
  `recordSearchQuery` method to participate in trending; not building that
  entry point now, Home/AI chat are the only real query sources today.

## Files expected to change

- New migration: `product_search_queries`, `trending_keyword_candidates` tables.
- `apps/api/src/database/entities/product-search-query.entity.ts` (new)
- `apps/api/src/database/entities/trending-keyword-candidate.entity.ts` (new)
- `apps/api/src/product-discovery/product-discovery.service.ts` — `recordSearchQuery(query, userId)`.
- `apps/api/src/ai/ai.service.ts` — call `recordSearchQuery` in the `search_products` tool branch (not in `getProductsForYou`).
- `apps/api/src/product-discovery/queue/trending-keyword-aggregation.scheduler.ts` (new)
- `apps/api/src/product-discovery/admin-product-keywords.controller.ts` — 3 new routes.
- `apps/api/src/config/configuration.ts` — the 3 new config keys (interval, window, min-count, top-N — group under the existing `productDiscovery` config block, don't invent a new top-level section for 4 related keys).
- `apps/admin/app/product-keywords/page.tsx` — new "pending review" section/tab.
- Tests: scheduler spec (aggregation logic, min-count floor, dedup against existing keywords/candidates), service spec (`recordSearchQuery`), controller/e2e coverage for approve/reject.

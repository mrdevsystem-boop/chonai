# SLICE 06 — IMPLEMENTATION REPORT

**Scope:** Shopping + Deal Radar, behind `PriceIngestionPort` (IMPLEMENTATION_PLAN.md Slice 06 / `CHONAI_API_DB_CONTRACT.md` §1-2), per the Owner's three explicit Slice 06 decisions.
**Status:** Implemented and verified against the required standard — real Postgres, real Redis, real API, real E2E (including a real BullMQ job execution), real browser sessions for Web. Mobile screens are verified by `flutter analyze`/`test`/`build` plus one successful live screenshot; full interactive Mobile browser verification remains environment-limited (§8).
**Date:** 2026-08-21
**Baseline:** `30d335f feat: complete slice 05`

---

## 1. Owner decisions this slice implements

- **Decision 1:** PARTIALLY READY domains may implement their approved CRUD/read surface now; only the specifically blocked external/integration behavior remains prohibited (`FINAL_AI_CODING_HANDOFF.md` §43a, `IMPLEMENTATION_PLAN.md` Slice 06).
- **Decision 2:** Use the Slice 06-specific schema (`products, merchants, product_merchant_prices, price_history_points, deal_watchlist_items, price_alerts, user_subscriptions`). The legacy `product_offers` name from the original `DATABASE.md` summary is **not** used.
- **Decision 3:** `POST /ai/shopping/assess` is in scope, built on the existing Slice 04 AI Gateway architecture — reuses the same `LLMProvider` interface and cost controls (rate limit, timeout, output cap) as `sendMessage`, reuses `ShoppingCatalogService` for product context, never queries `products` directly from the AI layer, and never writes to the DB from inside the LLM call.

## 2. Backend

### Schema (migration `1755300000000-Slice06Schema.ts`, additive-only)
`products, merchants, product_merchant_prices, price_history_points, deal_watchlist_items, price_alerts, user_subscriptions` — shapes matched field-for-field against `CHONAI_API_DB_CONTRACT.md` §1-2. One `ALTER TYPE` (`notification_type_enum` + `PRICE_ALERT_TRIGGERED`), same pattern as Slice 02's `CALENDAR_REMINDER` addition. `product_merchant_prices`' retention model is left open in the contract ("keep only latest row per pair; retention model PROPOSED") — resolved as a documented technical default: no `UNIQUE` constraint, rows accumulate, "current price" is read as the latest `observed_at` per `(product, merchant)` pair via `DISTINCT ON`.

### `PriceIngestionPort` (`apps/api/src/shopping-catalog/`)
Interface + `SeededPriceIngestionPort` stub — the stub reads only already-seeded `product_merchant_prices` rows (latest per merchant via `DISTINCT ON`), never makes a network call. It is the live source for `GET /shopping/products/:id/merchant-prices`, not a decorative unused interface — swapping in a real provider later requires touching only this one class.

### Shopping catalog module (`apps/api/src/shopping-catalog/`)
`ShoppingCatalogModule`/`ShoppingCatalogController`/`ShoppingCatalogService` — **distinct from the existing Family Shopping module** (`apps/api/src/shopping/`, Slice 02's `shopping_lists`/`shopping_items`), which already had its own `@Controller("shopping")`. Both controllers share the `/shopping` prefix with non-overlapping sub-routes (`products/*` vs `lists/*`/`items/*`), per the approved API contract's own route shapes — no collision.
- `GET /shopping/products` (search: `q,category,minPrice,maxPrice,brand,sort,page,pageSize` — `sort` supports only `newest`/`deal_score`, fields that exist directly on `Product`; no price-based sort, since that would require inventing a price-aggregation strategy the contract doesn't specify)
- `GET /shopping/products/:id`
- `GET /shopping/products/:id/merchant-prices` (via `PriceIngestionPort`)
- `POST /shopping/products/compare` (2-4 products, `class-validator`-enforced + service-level defense-in-depth)

### Deal Radar module (`apps/api/src/deal-radar/`)
`DealRadarModule`/`DealRadarController`/`DealRadarService` — all watchlist/alert/subscription routes are **owner-only, structurally**: the target is always the JWT's own `sub`, same pattern as `PATCH /users/me` (Slice 05).
- `GET/POST /deal-radar/watchlist`, `PATCH /deal-radar/watchlist/:id` — `UNIQUE(user_id,product_id)` violations translate to a real `409 CONFLICT`.
- `GET /deal-radar/products/:id/price-history?range=30d|90d|6m|1y` — computes `{min,max,avg,current}` from in-range points.
- `POST/PATCH/DELETE /deal-radar/price-alerts` — `DELETE` is a real hard delete (same convention as the existing `ShoppingItem` `DELETE` endpoint).
- `GET /deal-radar/subscription` — lazily creates a `free`/50-item-limit row on first read; `used` is a live count of the caller's watchlist rows.
- `POST /deal-radar/subscription/upgrade` — **explicit stub**, throws `NotImplementedException` → `501 NOT_IMPLEMENTED` (new status-code mapping added to `HttpExceptionFilter`, alongside `502 LLM_PROVIDER_ERROR` for the AI assess endpoint's documented error case). No payment processor, price, or billing cycle is implemented or invented.

### `price-check` queue (`apps/api/src/deal-radar/queue/`)
New `price-check` BullMQ queue + `PriceCheckProcessor`, explicitly authorized by name in the Owner's Slice 06 scope. Evaluates active watchlist items and price alerts for one product against whatever is already in `price_history_points` (including seed data) — never calls `PriceIngestionPort`, never fetches a real external price. On trigger, hands delivery off to the existing `notifications` queue (`NotificationsService.enqueue`), same idiom as `RemindersProcessor` — no duplicated delivery/idempotency logic. `price-ingest` (real ingestion) is **not implemented**, per the explicit prohibition.

**Documented simplification** (no canonical doc specifies exact trigger math beyond the alert *types'* existence): `target_reached` triggers at `price <= target`; `price_drop_amount` triggers when the drop from the product's historical high is `>= target`; `price_increase` triggers on any rise versus the immediately-preceding observation. `frequency` (daily/weekly digest) and `quiet_hours` are stored on `price_alerts` but not enforced — every trigger delivers immediately. Digest batching/quiet-hours scheduling would require inventing a mechanism no source document describes.

**Not enforced:** the free-tier 50-item watchlist cap (`user_subscriptions.watchlist_limit` is modeled and returned by `GET /deal-radar/subscription`, but `POST /deal-radar/watchlist` does not reject once the limit is reached) — the approved API contract documents only `404`/`409` for that endpoint, no "limit reached" error code, and inventing one was judged out of scope rather than assumed.

### `POST /ai/shopping/assess` (extends the existing `AiController`/`AiService`, `apps/api/src/ai/`)
Read-only: `{productId} → {verdict}`, no `ai_conversations`/`ai_actions` row (the contract itself has no mutation semantics for this endpoint — no payload/action fields). Fetches product context via the injected `ShoppingCatalogService` (never queries `products` directly), rate-limited via the same `ai-rate:<userId>` bucket `sendMessage` already uses, calls the real `LLMProvider.complete()` (a genuine LLM call — unlike `getSuggestions`, which is deliberately rule-based for cost control, this is a single user-initiated request, and the contract explicitly calls for "AI verdict text"). LLM failure surfaces as a real `502`, not a swallowed fallback (a deliberate difference from `sendMessage`'s graceful-fallback behavior, matching this endpoint's own documented error set).

### Redis
Two new short-TTL read caches (`shopping:search:*`, `shopping:product:*`, `shopping:merchant-prices:*`, `deal-radar:watchlist:*`, `deal-radar:price-history:*`) — reuse the existing shared `CacheService`/`cacheTtlSeconds` convention, no new TTL tier introduced (no canonical doc specifies a different value for these caches).

## 3. Real bug found and fixed during live E2E verification

`PriceCheckProcessor.checkWatchlist` updates a `deal_watchlist_items` row directly via `Repository.save()` — a code path entirely separate from `DealRadarService`. It never invalidated `DealRadarService`'s own read-cache key (`deal-radar:watchlist:<userId>`). Live E2E testing (manually enqueuing a real job against seeded data and polling `GET /deal-radar/watchlist`) surfaced this directly: the watchlist item's status flipped to `target_reached` in Postgres, but the API kept serving the stale cached `watching` array for the rest of the cache TTL. Fixed by injecting `CacheService` into `PriceCheckProcessor` and invalidating the same key `DealRadarService.watchlistKey()` uses, immediately after the direct DB write. Locked in with both a new processor unit test and the E2E flow that found it — not asserted from a passing compile alone. Same category as the real bugs Slice 04 and Slice 05 found this same way.

## 4. Mobile

Canonical 5-tab nav order unchanged (Trang chủ → AI → **Deal** → Gia đình → Tôi) — Deal remains the 3rd tab.

- **`dealRadar` (replaces the Slice 05 coming-soon placeholder):** real `GET /deal-radar/watchlist?status=`, status filter chips mapped 1:1 onto the two real non-terminal statuses (`target_reached`="Đang có deal", `watching`="Đang theo dõi" — no invented grouping). A "+" action opens `productList` to browse/add. **Omitted from the mockup:** the per-item live progress bar (target vs. current price — would need an extra price fetch per row) and the "AI chọn giúp tôi" CTA (no approved endpoint for an "AI picks for me" action).
- **`productList`:** `GET /shopping/products?q=`, debounced search, `ProductCard` grid.
- **`productDetail`:** product + merchant-prices + price-history stats, a real `POST /ai/shopping/assess` verdict box (not fabricated text), links to `priceAlert`/`productCompare`. **Omitted:** the "Mua ngay" (buy-now) external-merchant redirect button — no `url_launcher`-equivalent package exists in this project, and adding one is outside Slice 06's approved scope.
- **`priceAlert`:** target-price slider + channel chips → `POST /deal-radar/price-alerts` (`target_reached` only — the only alert type with a UI entry point anywhere in the canonical registry).
- **`productCompare`:** a lightweight product picker (since a compare-partner picker has no dedicated screen in the registry) then `POST /shopping/products/compare`, rendered as a table. **Omitted:** the "Rating" row from the mockup's table — no rating field exists anywhere in the Slice 06 backend; fabricating one was rejected as out of scope.

New shared widgets: `product_widgets.dart` (`ProductCard`, `DealScoreBadge`, `formatVndPrice` — matches `Component Library.dc.html`'s `meta.productCard`/`meta.dealScoreBadge` specs exactly, corrected pointer from a Slice 05 mistake, see §7).

## 5. User Web

`/deal` only — `GET /deal-radar/watchlist?status=`, responsive card grid (`ProductCard`/`DealScoreBadge`, new components matching the Mobile ones by name per the design system's cross-platform naming rule). **Read-only, deliberately:** no add-to-watchlist flow exists on Web, because building a product picker would itself be Web Shopping product discovery — explicitly deferred/NOT MVP (`IMPLEMENTATION_PLAN.md` §19: "User Web Shopping... DEFERRED / NOT MVP... do not create one"). `NavShell.tsx` gained a top-level "Deal" link, per the canonical Web IA (`IMPLEMENTATION_PLAN.md` §19: "Home · AI · Deal · Family · Profile").

## 6. Admin

No changes. No Shopping/Deal-specific Admin surfaces were added, per the explicit prohibition and the consistent, unanimous statement across all three canonical sources that no such surfaces should ever be invented.

## 7. Corrected pointer from Slice 05 (not a new gap)

The Slice 05 readiness review and Slice 06 readiness review both stated that `ProductCard`/`DealScoreBadge`/`ComparisonTable`/`Chip` had "no dedicated spec entries," based on checking only `COMPONENT_SPEC.md` (which only ever covered the 30 base components, predating the CHỌNAI-specific additions). Re-checked more thoroughly this slice: all four **are** fully specified — props, variants, states, a11y, dims, token requirements — in `Component Library.dc.html`'s inline `meta` object (lines 952-955). Not a gap; a corrected source pointer, applied when building the Mobile/Web components above.

## 8. Known issues

- **Free-tier watchlist cap not enforced** (§2) — the API contract documents no error code for it; enforcing one would mean inventing behavior beyond what's specified.
- **`price-check` has no scheduler/producer.** Nothing in this slice periodically enqueues a `price-check` job — the processor is a real, live, tested consumer, but nothing triggers it automatically (no cron/repeatable-job infrastructure exists anywhere in this codebase, and adding one wasn't named in the Owner's approved scope). E2E verification enqueues a job manually via the BullMQ `Queue` instance, exactly proving the processor's logic against real seeded data — but in the running app today, `price-check` only fires if/when something else enqueues it. Flagging this rather than silently leaving Deal Radar's "24/7 monitoring" language unfulfilled without comment.
- **Mobile live/browser verification is partial, same underlying limitation as Slice 05, with one change:** this session, `computer{action:"screenshot"}` succeeded once (confirming the Flutter Web login screen renders correctly), but failed again moments later with the same `"the Browser pane is not displayed"` error — confirming the limitation is intermittent and outside this session's control, not resolved. Full interactive navigation through to the Deal tab could not be completed. Verification for the 5 new/changed Mobile screens rests on `flutter analyze` (0 issues), `flutter test` (2/2, including the nav smoke test updated for the real Deal Radar content), `flutter build web` (clean), and one successful login-screen screenshot — not full live-UI parity with Web/Admin.
- **Two dev-server processes remain orphaned from a prior session** (unchanged since the Slice 05 report — still awaiting Owner confirmation, unrelated to this slice).

## 9. Test results

**Backend unit (Jest):**
```
Test Suites: 25 passed, 25 total
Tests:       204 passed, 204 total
```
169 baseline + 35 new: `shopping-catalog.service.spec.ts` (8), `seeded-price-ingestion.provider.spec.ts` (1), `deal-radar.service.spec.ts` (15), `price-check.processor.spec.ts` (7 — including the cache-invalidation regression test for §3's bug), `ai.service.spec.ts` assess-product cases (4).

**Backend E2E (Jest + Supertest, live Postgres+Redis+BullMQ):**
```
Test Suites: 1 passed, 1 total
Tests:       37 passed, 37 total
```
29 baseline + 8 new: product browse→detail→compare; watchlist add→update→list (+ a real 409 on duplicate); price alert create→update→delete; **a manually-enqueued `price-check` job that genuinely flips a watchlist item to `target_reached` against seeded data** (this is what caught §3's bug); subscription read (free/50) + `subscription/upgrade` returns a real `501 NOT_IMPLEMENTED`; cross-user authorization (a second user's PATCH/DELETE against the first user's rows 404s); `POST /ai/shopping/assess` returns a real verdict via the mocked `LLMProvider` and confirms it was actually called (not bypassed), plus a 404-without-calling-the-LLM negative test.

**Backend lint/typecheck:** clean throughout (`eslint --max-warnings=0`, `tsc --noEmit`).

**Mobile (`flutter analyze`/`test`/`build`):**
```
flutter analyze:  No issues found!
flutter test:     2 passed (login-screen test + nav smoke test, updated for real Deal Radar content)
flutter build web: √ Built build\web
```

**Web (`tsc --noEmit`/`next build`):** clean; build output includes the new `/deal` route.

**Admin (`tsc --noEmit`/`next build`):** clean, unchanged route set (confirms no Admin Shopping/Deal surface was introduced).

## 10. Live verification

- **Backend:** every E2E flow above ran against real Postgres/Redis/BullMQ — no mocked persistence anywhere except the `LLMProvider` (per the same Slice 04 rule #10 already in force: never make the always-on regression suite depend on a live OpenAI/DeepSeek key).
- **Web `/deal`:** real OTP login (OTP read directly from Redis), a real watchlist item added via a live `POST /deal-radar/watchlist` call, then confirmed rendering on `/deal` after switching to the "Đang theo dõi" filter — real product name ("Tivi Samsung 55 inch 4K"), real formatted target price ("Mục tiêu: 12.000.000đ"), real Deal Score badge ("Deal Score 92") — not mocked, not a screenshot of static markup.
- **Mobile:** see §8 — partial (one successful screenshot of the real login screen; further navigation blocked by the same intermittent environment constraint documented in the Slice 05 report).

## 11. Files changed

```
Modified:
  apps/api/src/ai/ai.controller.ts                (POST /ai/shopping/assess route)
  apps/api/src/ai/ai.module.ts                     (imports ShoppingCatalogModule)
  apps/api/src/ai/ai.service.spec.ts               (assessProduct test wiring)
  apps/api/src/ai/ai.service.ts                    (assessProduct method)
  apps/api/src/app.module.ts                       (registers new entities/modules)
  apps/api/src/common/filters/http-exception.filter.ts  (501/502 status-code mapping)
  apps/api/src/database/data-source.ts             (registers new entities — CLI/seed DataSource)
  apps/api/src/database/entities/notification.entity.ts (PRICE_ALERT_TRIGGERED)
  apps/api/src/database/seed.ts                    (Slice 06 seed data)
  apps/api/test/app.e2e-spec.ts                    (Slice 06 E2E block)
  apps/mobile/lib/models.dart                      (Product/MerchantPriceRow/WatchlistItem/PriceHistoryStats)
  apps/mobile/lib/screens/deal_radar_screen.dart    (placeholder replaced with real screen)
  apps/mobile/test/nav_shell_test.dart              (assertions updated for real Deal content)
  apps/web/components/NavShell.tsx                 (Deal link)

Added:
  apps/api/src/ai/dto/assess-product.dto.ts
  apps/api/src/database/entities/{product,merchant,product-merchant-price,price-history-point,deal-watchlist-item,price-alert,user-subscription}.entity.ts
  apps/api/src/database/migrations/1755300000000-Slice06Schema.ts
  apps/api/src/deal-radar/                         (controller, service, module, dto/, queue/)
  apps/api/src/shopping-catalog/                   (controller, service, module, price-ingestion.port.ts, seeded-price-ingestion.provider.ts + specs)
  apps/mobile/lib/screens/{product_list,product_detail,price_alert,product_compare,product_widgets}.dart
  apps/web/app/deal/page.tsx
  apps/web/components/{ProductCard,DealScoreBadge}.tsx
```
No changes to Admin. Working tree confirmed free of build artifacts before this report was written.

## 12. Constraints honored

Worked only within Slice 06 scope; Slice 07 not started. Not committed — **awaiting Product/Architecture Owner review and explicit approval of this report before any commit.**

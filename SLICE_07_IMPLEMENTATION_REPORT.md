# SLICE 07 — IMPLEMENTATION REPORT

**Scope:** Business, behind `LeadRoutingPort` (IMPLEMENTATION_PLAN.md Slice 07 / `CHONAI_API_DB_CONTRACT.md` §3), per the Owner's eight explicit Slice 07 decisions.
**Status:** Implemented and verified against the required standard — real Postgres, real Redis, real API, real E2E, real browser sessions for Web (OTP login, live catalog render, live AI advisor call, live lead submission with a real persisted row). Mobile screens verified by `flutter analyze`/`test`/`build`; live interactive Mobile browser verification was not attempted this slice (Web already meets the evidence bar; Mobile's environment-limitation is documented and unchanged from Slices 05-06).
**Date:** 2026-08-21
**Baseline:** `af8a1b2 feat: complete slice 06`

---

## 1. Owner decisions this slice implements

1. Implement `POST /ai/business/advisor` (not the raw mockup's `/business/advisor/query`).
2. Use the approved 7 fields + consent: `fullName, phone, email, companyName, companySizeRange, budgetRange, needs (chip selection), consent`.
3. `companySizeRange`/`budgetRange` exact enum values are not yet authoritative — stored as free `text`, never promoted to an invented enum; frontend dropdown options are documented as an explicitly-illustrative working set.
4. `LeadRoutingPort` — stub-only, logs/no-ops internally, no external routing.
5. Solutions catalog — seeded/demo only, exactly the 7 named vendors; `rating`/`aiFitScore`/`trustedByCount` static/demo, never computed.
6. `bundlePrice` remains stubbed/uncomputed (`null`) — no real pricing logic.
7. `POST /ai/business/advisor` via the existing AI Gateway; `BusinessService` supplies context; the LLM never accesses/mutates the DB directly; read/recommendation only, no confirmation/action flow.
8. Reuse the existing shared `CacheService`/TTL — no second TTL tier introduced.

## 2. Backend

### Schema (migration `1755400000000-Slice07Schema.ts`, additive-only)
`business_leads`, `business_solutions` — shapes matched against `CHONAI_API_DB_CONTRACT.md` §3. `company_size_range`/`budget_range` are plain `text` columns, deliberately not `CHECK`-constrained (Owner Decision 3). New enums: `business_lead_status_enum` (`new/contacted/closed`), `business_solution_category_enum` (`accounting/einvoice/digital_signature/hr/other`).

### `LeadRoutingPort` (`apps/api/src/business/`)
Interface + `StubLeadRoutingProvider` — logs the new lead's id/name/needs and returns; never calls `fetch`/any network API. Same DI-token pattern as `PriceIngestionPort` (Slice 06) and `LLM_PROVIDER` (Slice 04): a string token constant + interface + `{ provide: TOKEN, useClass: Stub }`, so swapping in a real CRM/routing integration later touches only this one class. Proven never-external by both a dedicated unit test (asserts `global.fetch` is never called) and a live E2E assertion (a `fetchSpy` that throws if invoked, wrapped around a real lead-creation call).

### Business module (`apps/api/src/business/`)
`BusinessModule`/`BusinessController`/`BusinessService`, `@UseGuards(JwtAuthGuard, MutationRateLimitGuard)`:
- `GET /business/solutions` — cached, filterable by `category`, sortable `newest`/`ai_fit_score`.
- `GET /business/solutions/:id` — cached, `404` if missing.
- `POST /business/solutions/compare` — 2-3 solutions, `class-validator`-enforced (`@ArrayMinSize(2) @ArrayMaxSize(3)`) + service-level `404`/`400` defense-in-depth.
- `POST /business/leads` — persists the lead, writes a `BUSINESS_LEAD_CREATE` audit row, generates a `requestCode` (`CHN-YYMMDD-XXXXXX`, documented technical default — no canonical doc specifies the algorithm), joins the chip-selected `needs` array into the single `needs` text column (`", "`-joined), then calls `LeadRoutingPort.route(...)` — **persisted before routed**, verified by a dedicated ordering test so a routing failure can never lose a lead.
- `GET /business/leads/me` — owner-only, structurally scoped to the JWT's own `sub` (same pattern as `PATCH /users/me` and all of Slice 06's Deal Radar routes).

### `POST /ai/business/advisor` (extends the existing `AiController`/`AiService`, `apps/api/src/ai/`)
Read-only: `{needs: string} → {recommendations: string, bundlePrice: null}`. Fetches catalog context via the injected `BusinessService.listSolutions()` (never queries `business_solutions` directly from AI code), rate-limited via the same `ai-rate:<userId>` bucket `sendMessage`/`assessProduct` already use, calls the real `LLMProvider.complete()` with a system prompt that explicitly forbids inventing a vendor or a numeric score outside the supplied catalog text. No `ai_conversations`/`ai_actions` row — the endpoint's own contract has no mutation/action fields (same rule Slice 06's `assessProduct` established). LLM failure surfaces as a real `502`, never a swallowed fallback. `bundlePrice` is hardcoded `null` in the return shape — never computed, per Owner Decision 6.

### Redis
No new cache-key namespace — `business:solutions:*`/`business:solution:*` reuse the existing shared `CacheService`/`cacheTtlSeconds` convention (Owner Decision 8). No second TTL tier introduced.

### Seed data
`apps/api/src/database/seed.ts` extended with exactly the 7 approved vendors (MISA AMIS, MISA SME.NET, Meinvoice.vn, MISA eSign, MISA Salary, FastWork, Bravo), idempotent find-or-create, static `rating`/`aiFitScore`/`trustedByCount` per vendor.

## 3. Mobile

`apps/mobile/lib/screens/toi_screen.dart`'s "Doanh nghiệp" `ComingSoonScreen` stub replaced with real navigation to `BusinessScreen`.

- **`business_screen.dart` (`is.business`):** intro chat bubble (static text, matches `t.cnBizIntro`), `GET /business/solutions?sort=ai_fit_score` rendered as ranked cards with a fit-score progress bar, a chat input that calls `POST /ai/business/advisor` and appends the real LLM response as a new chat bubble. **Omitted:** the mockup's secondary "So sánh" button — it has no bound handler in the mockup itself (only the primary button's `goToBusinessLead` is wired), and Slice 07's approved Mobile scope covers only `/toi/business` + `/toi/business/lead`, so it is rendered present-but-disabled rather than wired to an unspecified compare flow.
- **`business_lead_screen.dart` (`is.businessLead`):** the approved 7 fields + consent — `fullName`/`phone`/`email`/`companyName` text fields, `companySizeRange`/`budgetRange` dropdowns (illustrative option sets, Owner Decision 3), `needs` as multi-select chips across all 5 seeded categories (the mockup itself only shows 3 of the 5 — accounting/einvoice/digital_signature — omitting the HR/other categories that the seeded catalog also contains; all 5 are offered here since the backend's `needs` column is free-joined text, not enum-validated, so no chip is invented beyond what the catalog already covers), and a consent checkbox. **The raw mockup shows no consent checkbox at all** — added because `CreateLeadDto` requires `consent: true`; documented as a technical necessity, not a design fabrication.

`apps/mobile/lib/screens/trang_chu_screen.dart`'s "DOANH NGHIỆP" dashboard card is **left unchanged as a `ComingSoonCard`** — same precedent Slice 06 set for the "DEAL DÀNH CHO BẠN" card, which stayed coming-soon on the home dashboard even after Deal Radar itself was fully built; wiring the dashboard card was not named in Slice 07's approved Mobile scope (`/toi/business`, `/toi/business/lead` only).

## 4. User Web

**Route deviation, documented:** the Owner's approved-scope shorthand named the route `/profile/business`, but this codebase's actual Profile page has lived at `/settings/profile` since Slice 05 — there is no standalone `/profile` route anywhere in the app. Business is placed at `/settings/business` (+ `/settings/business/lead`), alongside the existing Profile entry, under the same real `/settings/*` structure, with a new "Doanh nghiệp" card added to `apps/web/app/settings/page.tsx`. Treated as a routing-convention resolution consistent with the existing codebase, not a product-scope change — flagged here rather than silently assumed.

- **`/settings/business`:** `GET /business/solutions?sort=ai_fit_score` rendered as cards with a fit-score bar, a chat form posting to `POST /ai/business/advisor` with the real recommendation text rendered below, and a "Nhận tư vấn miễn phí" button linking to the lead page.
- **`/settings/business/lead`:** the same approved 7-fields-+-consent form as Mobile, `POST /business/leads`, a real success state on completion.

`NavShell.tsx` unchanged — no new top-level nav entry, per Business living under Settings/Profile rather than as its own top-level pillar (matching the Mobile IA, where Doanh nghiệp is a link inside "Tôi", not a bottom-nav tab).

## 5. Admin

No changes — no Business-specific Admin surfaces added, per the explicit prohibition. Build/typecheck re-verified clean with an unchanged route set, confirming nothing was introduced.

## 6. Known issues / deviations

- **Route naming deviation** (§4): `/settings/business` instead of the Owner-shorthand `/profile/business` — reconciled against the actual existing `/settings/profile` convention, not a scope change.
- **`companySizeRange`/`budgetRange` values are illustrative, not canonical** (§2, §3), per Owner Decision 3 — stored as free text; if a canonical enum is ever specified, only the frontend option lists need to change.
- **Mobile "So sánh" button rendered disabled** (§3) — no bound behavior exists anywhere in the canonical mockup or Slice 07's approved scope.
- **`aiFitScore`/`rating`/`trustedByCount` are static seed values** (§2), per Owner Decision 5 — never computed from real signals.
- **No Mobile live/interactive browser verification was attempted this slice** — Web already meets the full live-evidence bar (real login, real catalog render, real LLM call, real persisted lead row via genuine UI interaction), and Mobile's browser-preview limitation is the same documented, intermittent, environment-level constraint noted in the Slice 05 and Slice 06 reports (unchanged, not newly discovered).

## 7. Test results

**Backend unit (Jest):**
```
Test Suites: 27 passed, 27 total
Tests:       220 passed, 220 total
```
204 baseline + 16 new: `business.service.spec.ts` (12 — solutions browse/detail/compare, lead creation incl. the persisted-before-routed ordering test and `requestCode` format, owner-scoped `listMyLeads`), `stub-lead-routing.provider.spec.ts` (1 — proves `global.fetch` is never called), `ai.service.spec.ts` `assessBusinessNeeds` cases (4 — reuses `BusinessService` context with `bundlePrice` always `null`; never mutates the DB / no `ai_action` row; `502` on LLM failure; rate-limited via the `ai-rate:<userId>` bucket).

**Backend E2E (Jest + Supertest, live Postgres+Redis):**
```
Test Suites: 1 passed, 1 total
Tests:       41 passed, 41 total
```
37 baseline + 4 new: solutions browse→detail→compare; lead creation requiring consent (`400` without it, `201` with it) with a `fetchSpy` proving `LeadRoutingPort`'s stub never reaches an external destination; owner-only `GET /business/leads/me` (each of two users sees only their own lead); AI business advisor calling the real (mocked-provider) LLM Gateway and returning `bundlePrice: null`.

**Backend lint/typecheck:** clean (`eslint src --ext .ts`, `tsc --noEmit`).

**Mobile (`flutter analyze`/`test`/`build`):**
```
flutter analyze:   No issues found!
flutter test:      2 passed (nav smoke test, unchanged from Slice 06 — 5-tab order verified)
flutter build web: √ Built build\web
```

**Web (`tsc --noEmit`/`next build`):** clean; build output includes the two new routes:
```
├ ○ /settings/business        2.94 kB  99.8 kB
├ ○ /settings/business/lead   3.39 kB   100 kB
```

**Admin (`tsc --noEmit`/`next build`):** clean, unchanged route set (14 routes) — confirms no Admin Business surface was introduced.

## 8. Live verification

- **Backend:** every E2E flow above ran against real Postgres/Redis — no mocked persistence anywhere except `LLMProvider` (same standing Slice 04 rule: never make the always-on regression suite depend on a live OpenAI/DeepSeek key).
- **Web, full real user session:**
  1. Real OTP login (`+84955500030`) — OTP code read directly from Redis (`auth:otp:<phone>`), not hardcoded/bypassed.
  2. `/settings/business` rendered all 7 real seeded solutions, correctly ranked by `aiFitScore` descending (MISA AMIS 95 → FastWork 76).
  3. Typed a real business-needs message and submitted it — a genuine `POST /ai/business/advisor` round-trip (`201`, confirmed via network inspection) returned real LLM-generated text recommending MISA AMIS + Meinvoice.vn + Bravo by name from the actual seeded catalog, with `bundlePrice: null`, rendered live on the page.
  4. Filled and submitted the real lead form (`/settings/business/lead`) — a genuine `POST /business/leads` call (`201`) created an actual `business_leads` row: `requestCode: "CHN-260821-7976CB"`, `needs: "accounting, einvoice"` (correctly joined from the two selected chips), `status: "new"` — followed by the real success screen ("Đã gửi yêu cầu tư vấn...").
  - Not mocked, not a screenshot of static markup — every step above is a real network call against the live dev stack, confirmed via `read_network_requests` request/response inspection.

## 9. Files changed

```
Modified:
  apps/api/src/ai/ai.controller.ts            (POST /ai/business/advisor route)
  apps/api/src/ai/ai.module.ts                 (imports BusinessModule)
  apps/api/src/ai/ai.service.spec.ts           (assessBusinessNeeds test wiring)
  apps/api/src/ai/ai.service.ts                (assessBusinessNeeds method)
  apps/api/src/app.module.ts                   (registers new entities/module)
  apps/api/src/database/data-source.ts         (registers new entities — CLI/seed DataSource)
  apps/api/src/database/seed.ts                (Slice 07 seed data)
  apps/api/test/app.e2e-spec.ts                (Slice 07 E2E block)
  apps/mobile/lib/screens/toi_screen.dart       (Doanh nghiệp -> BusinessScreen)
  apps/web/app/settings/page.tsx                (Doanh nghiệp entry card)

Added:
  apps/api/src/ai/dto/assess-business.dto.ts
  apps/api/src/business/                        (controller, service, module, dto/, lead-routing.port.ts,
                                                   stub-lead-routing.provider.ts + specs)
  apps/api/src/database/entities/{business-lead,business-solution}.entity.ts
  apps/api/src/database/migrations/1755400000000-Slice07Schema.ts
  apps/mobile/lib/screens/{business_screen,business_lead_screen}.dart
  apps/web/app/settings/business/page.tsx
  apps/web/app/settings/business/lead/page.tsx
```
No changes to Admin. Working tree confirmed free of build artifacts before this report was written.

## 10. Constraints honored

Worked only within Slice 07 scope; Slice 08 not started. Not committed — **awaiting Product/Architecture Owner review and explicit approval of this report before any commit.**

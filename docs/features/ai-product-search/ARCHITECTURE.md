# ai-product-search — Architecture (SA decision, 2026-09-17)

## Origin

Owner feedback after `ai-product-keywords` shipped and the Home page started
showing real Accesstrade products: (1) the display doesn't feel like it came
from "asking AI about a product," (2) the keyword-driven section should be
visually/semantically labeled **"Sản phẩm Hot"**, (3) a **"Sản phẩm dành cho
bạn"** section should exist, visible only to authenticated users.

Investigation found two real, pre-existing gaps against canonical:
- `FINAL_AI_CODING_HANDOFF.md` §10: "**User Web Shopping (dedicated product
  browse/detail) is DEFERRED / NOT MVP** — Web product discovery currently
  goes through AI + Deal Radar's cards only." The `ai-product-keywords`
  feature put a flat catalog grid directly on Home — that's not wrong to keep
  (Owner still wants it, relabeled "Sản phẩm Hot"), but it never gave the AI
  chat itself any product-search capability, which canonical clearly expects.
- The AI Gateway's tool set (`tool-registry.ts`) has zero product-related
  tools. A user typing "tìm iPhone giá tốt" into `/ai` today gets an LLM
  chat reply with no real product data — this is the literal gap Owner
  flagged as "not matching the design."

Owner's explicit scope decision (asked via AskUserQuestion): **do both** —
upgrade Home's product display to the canonical `ProductCard` component, AND
give the AI chat a real product-search capability.

## Decision 1 — `search_products`: a new, immediately-executed AI tool

Every existing tool (`create_task`, `add_shopping_item`, etc.) goes through
`ToolRegistry` → PROPOSED → user clicks Confirm → `AiActionsProcessor`
executes. That flow exists because those tools **mutate** family data and a
human must approve the mutation before it happens. A product search mutates
nothing — forcing a "Confirm this search?" step would be nonsensical UX, so
`search_products` is **not** registered in `ToolRegistry` at all. It gets its
own `LlmToolDefinition` (same pattern as `REMEMBER_FACT_TOOL` in
`ai.service.ts` — a tool the main `tools: this.toolRegistry.list()` array
already doesn't fully enumerate) and its own branch in `handleToolCall()`
that executes **inline, synchronously, in the same turn** — no `AiAction`
row, no `AiToolCall` row, no queue.

**Why not call Accesstrade live per user query:** already proven this
session (`ai-product-keywords` verification) that Accesstrade's
`/v1/datafeeds` has no free-text search — a live query means scanning up to
3000 items per campaign, multiple seconds per campaign, per keyword. That's
fine for a background admin-triggered refresh, not for a chat turn a user is
waiting on synchronously.

**What it actually does:** searches the ALREADY-CACHED
`discovered_product_cache` table (populated by the existing
`ProductKeywordRefreshProcessor` background job) — the same
Vietnamese-diacritic-insensitive substring match `AccesstradeProvider`
already uses, applied to `discovered_product_cache.name` across every
active `ai_search_keywords` row. This is a plain, fast Postgres query
(`ILIKE`-equivalent after normalizing), no external HTTP call, sub-second.

```
POST /ai/conversations/:id/messages  (existing endpoint, unchanged route)
```
`AiService.handleToolCall` new branch:
```ts
if (toolCall.name === "search_products") {
  const query = (toolCall.arguments as { query: string }).query;
  const products = await this.productDiscovery.searchCachedProducts(query, 8); // cap: 8
  const assistantContent = products.length > 0
    ? `Mình tìm thấy ${products.length} sản phẩm phù hợp với "${query}":`
    : `Mình chưa tìm thấy sản phẩm nào khớp với "${query}" trong danh sách hiện có.`;
  const assistantMessage = await this.messages.save(this.messages.create({ conversationId, role: "assistant", content: assistantContent }));
  return { messages: [userMessage, assistantMessage], action: null, products }; // `products` additive, API-response-only — see Decision 3
}
```

New tool definition (co-located with `REMEMBER_FACT_TOOL` in `ai.service.ts`):
```ts
const SEARCH_PRODUCTS_TOOL: LlmToolDefinition = {
  name: "search_products",
  description: "Call this when the user asks to find, search for, compare, or get information about a specific product or product category (e.g. 'tìm iPhone giá tốt', 'có laptop gaming nào không'). Never call this for task/calendar/checklist/shopping-list requests — those have their own tools.",
  parameters: { type: "object", properties: { query: { type: "string", description: "The product or product category the user is looking for, in their own words." } }, required: ["query"] },
};
```
Passed to the LLM alongside `this.toolRegistry.list()` in the main
`sendMessage` completion call (`tools: [...this.toolRegistry.list(),
SEARCH_PRODUCTS_TOOL]`) — the LLM decides whether the user's message is a
product query or a task/calendar/etc. request, same as it already
disambiguates among the 7 existing tools today.

**New service method** — `ProductDiscoveryService.searchCachedProducts(query: string, limit: number): Promise<DiscoveredProduct[]>`:
- `SELECT ... FROM discovered_product_cache dpc JOIN ai_search_keywords k ON k.id = dpc.keyword_id WHERE k.is_active = true AND <normalized name/keyword-text matches normalized query>` — reuse the exact same `normalize()` (NFD strip) helper already in `accesstrade.provider.ts` (export it, don't duplicate), applied in JS after a broad `ILIKE` prefilter (Postgres can't NFD-normalize Vietnamese diacritics natively) OR simplest correct approach: load all active cached rows (bounded — this table is capped by `productsPerKeyword` × active keyword count, a few hundred rows at most) and do the substring match in JS, same cost class as `AccesstradeProvider` already accepts.
- Match against **both** `dpc.name` (product title) and `k.text` (keyword) — a query of "điện thoại" should find products under the "iPhone"/"Samsung Galaxy" keywords even if the word "điện thoại" never appears in product titles.
- Cap result count at the `limit` param (8 for chat — enough to feel useful, not a wall of cards in a chat bubble).

## Decision 2 — Home page: "Sản phẩm Hot" using the canonical `ProductCard`

- Rename the section label from the per-keyword uppercase text (`IPHONE`,
  `SAMSUNG GALAXY`, ...) to a single umbrella header **"Sản phẩm Hot"**
  above the whole block (keyword-level sub-groupings can stay as smaller
  sub-labels underneath, or be flattened into one grid — Frontend's call,
  canonical doesn't mandate sub-grouping either way).
- Replace the current ad-hoc `<Card><img>...<div>` markup
  (`apps/web/app/home/page.tsx` lines ~381-413) with a real `ProductCard`
  component. Canonical spec (`Component Library.dc.html`, verbatim, do not
  invent beyond this): `props:["image","name","price","discountPercent",
  "dealScore","brand","rating","onPress"]`, `variants:["default","compact"]`,
  `states:["default","pressed","loading","error"]`, radius lg (12px), price/
  discount/Deal Score conveyed as visible text (never color-only). Our data
  source (`discovered_product_cache`, Accesstrade-backed) only ever has
  `image`/`name`/`price` — no `discountPercent`/`dealScore`/`brand`/`rating`.
  Treat those four as optional props the component simply omits rendering
  when absent (never fabricate a fake discount/score/brand/rating — that
  would violate the exact "never a literal string an Admin typed" /
  "byte-traceable to a real API response" rule `discovered-product-
  cache.entity.ts` already documents for this data). `onPress` here means
  "open `affiliateUrl` in a new tab" (same `isSafeHttpUrl` guard the current
  code already has — carry it over, don't drop it).
- `apps/web/components/ProductCard.tsx` is a genuinely new file (doesn't
  exist yet) — this is the same "35 named components, stable names, map 1:1"
  rule `FINAL_AI_CODING_HANDOFF.md` §8 states for the other 34; keep the name
  exact, don't invent a differently-named substitute.
- No backend change needed for this part — `GET /home/featured-products`
  already returns the right data; this is a pure Frontend/UI-Ux pass.

## Decision 3 — "Sản phẩm dành cho bạn" (authenticated-only)

No real per-user purchase/browse history exists (Slice 08 explicitly
excluded connected-retailer accounts). Rather than inventing a fake
personalization signal, this reuses **already-built, already-approved**
infrastructure: `MemoryService`/`ai_memory_entries` (Slice 08) already
records a `category: "shopping"` entry whenever the LLM's own
`remember_fact` tool detects the user revealed a shopping interest in
conversation (`ai.service.ts` `tryExtractMemory`, unchanged, already fires
today).

**New endpoint**: `GET /ai/products/for-you` (JwtAuthGuard, self-only, no
familyId param — memory entries are per-user per `MemoryService`'s existing
shape):
1. Load the calling user's `ai_memory_entries` where `category = 'shopping'`.
2. For each entry's `summary` text, run it through the same
   `searchCachedProducts` matcher (Decision 1) against active keywords/
   cached product names.
3. Union + de-duplicate by `externalId`, cap at a reasonable count (e.g. 12).
4. **Empty is a valid, expected result** (never fabricate/pad) — a user who
   has never revealed a shopping interest in AI chat gets `[]`, and the
   Frontend renders nothing for this section (same "no placeholder" rule
   `ai-product-keywords` §I3 already established for the Hot section).

**Frontend**: `apps/web/app/home/page.tsx` — new section, same `ProductCard`
grid as "Sản phẩm Hot," positioned above or below it (Frontend's call),
gated on `isAuthenticated` (the page already has this flag from
`useCurrentFamily`) AND `products.length > 0`. Label: **"Sản phẩm dành cho
bạn."**

## What this explicitly does NOT do (documented limitation, not an oversight)

- `search_products` results are **not persisted** anywhere beyond the
  assistant's plain-text message — reloading `/ai/conversations/:id`
  (`GET`, `AiService.getConversation`) will show the text ("Mình tìm thấy N
  sản phẩm...") but not re-render the product cards from a past turn. Fixing
  this would mean either widening the approved `ai_messages` schema or a new
  table — out of scope for this pass; flag as a new open item if the Owner
  wants it later.
- No new AI tool triggers a mutation of any kind — `search_products` cannot
  create/modify/delete anything, so it needs no RBAC beyond the existing
  family-membership check `sendMessage` already does.
- Mobile is not touched by this pass (Owner's request and this doc are
  scoped to Web, matching where the complaint originated) — `ai_screen.dart`
  can get the same treatment later as a follow-up if wanted.

## Files expected to change

- `apps/api/src/ai/ai.service.ts` — `SEARCH_PRODUCTS_TOOL` constant, tool
  passed into `sendMessage`'s completion call, new branch in
  `handleToolCall`, inject `ProductDiscoveryService`.
- `apps/api/src/product-discovery/product-discovery.service.ts` — new
  `searchCachedProducts(query, limit)` method.
- `apps/api/src/product-discovery/providers/accesstrade.provider.ts` —
  export `normalize()`/`matchesKeyword()` (or move to a small shared util)
  so `ProductDiscoveryService` reuses the exact same matching logic instead
  of a second implementation.
- `apps/api/src/ai/ai.controller.ts` (or a new small controller) — `GET
  /ai/products/for-you`.
- `apps/api/src/ai/ai.module.ts` — wire the new dependency/route.
- `apps/web/components/ProductCard.tsx` — new, per `Component Library.dc.html`'s spec.
- `apps/web/app/home/page.tsx` — "Sản phẩm Hot" relabel + `ProductCard` swap
  + new "Sản phẩm dành cho bạn" section + fetch `/ai/products/for-you` when
  authenticated.
- `apps/web/app/ai/page.tsx` (and wherever `sendMessage`'s response is
  consumed) — render `products` (when present on the API response) as a
  `ProductCard` row beneath the assistant's message bubble.
- Tests: `ai.service.spec.ts` (new tool branch), `product-discovery.service.spec.ts`
  (new search method), an e2e case for `POST /ai/conversations/:id/messages`
  actually returning real cached products for a matching query.

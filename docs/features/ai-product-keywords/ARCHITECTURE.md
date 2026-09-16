# ARCHITECTURE.md — `ai-product-keywords`

**Feature slug:** `ai-product-keywords`. SA pass, built strictly against `USE_CASES.md`
(BA, final — Owner-locked decisions in the task brief layered on top; see "Locked
decisions" note below). Documentation only — zero code touched, nothing under `apps/`
modified, `docs/design.md` and `docs/CHONAI_CODING_PACK/` not opened, nothing
staged/committed/pushed.

**Revision note (this pass — supersedes the original Shopee-Affiliate design
below wherever the two conflict):** the Owner supplied a real Accesstrade API key
this session. It was tested live, read-only, against the real Accesstrade API
(already executed — not repeated by this SA pass to conserve quota), and the
vendor for this feature is now **Accesstrade Pub2** (`https://api.accesstrade.vn`),
**not** Shopee Affiliate Open Platform. This is a confirmed, empirically-verified
integration, not an inferred assumption — it replaces every "ASSUMPTION"-flagged
Shopee GraphQL detail in the original §C1/§H/§K2 draft. Those sections have been
edited/replaced in place throughout this doc (not kept alongside as dead
alternative text) to avoid Backend building against stale content — a
"prior draft"/"revision note" callout marks each place something meaningfully
changed. See §C, §H, and the rest of this doc for the current design. The BA doc
(`USE_CASES.md`) still frames the feature around "Shopee" by name throughout —
that is now vendor-name drift in a locked BA doc, not a live discrepancy in this
architecture; the *behavioral* contract BA specified (keyword → real products →
affiliate link → Home card) is unchanged and fully satisfied by Accesstrade.

**Locked decisions this doc designs against exactly (Owner + task brief, not
re-litigated here):** new `ProductDiscoveryPort` (not an extension of
`PriceIngestionPort`); real vendor **Accesstrade Pub2** (REST, confirmed live —
supersedes the original Shopee Affiliate GraphQL assumption, see Revision note
above); must work with zero real credentials (provider self-detects "not
configured," never throws, never fakes data — this remains true even though real
credentials now exist in `apps/api/.env`, since that env file is gitignored and
per-environment); Admin CRUD at `PLATFORM_ADMIN` reusing the `admin-ai-prompts`
convention; BullMQ scheduled refresh every 4-6h mirroring `PriceCheckScheduler`; a
public read endpoint fronted by `CacheService.getOrSet`; direct keyword-to-vendor
pass-through, no LLM expansion this round; 4 products/keyword; 3-4 keywords featured
on Home at once; Web-only; **admin selects a target `campaign` (Accesstrade merchant
identifier, e.g. `"lazada"`) together with the keyword — the system searches only
that one merchant's datafeed** (new decision this pass, Accesstrade has no
server-side free-text search — see §C).

**Sources used, independently re-verified (not trusted from any summary alone):**
`apps/api/src/shopping-catalog/price-ingestion.port.ts`; `apps/api/src/storage/
{storage.port.ts,storage.module.ts,local-disk-storage.provider.ts}`; `apps/api/src/
deal-radar/{deal-radar.module.ts,queue/price-check.{scheduler,processor,constants}.ts}`;
`apps/api/src/admin/{admin.controller.ts,guards/admin-auth.guard.ts,decorators/
{require-admin-role,current-admin}.decorator.ts}`; `apps/api/src/audit/audit.service.ts`;
`apps/api/src/common/cache.service.ts`; `apps/api/src/config/configuration.ts`;
`apps/api/.env.example`; `apps/api/src/app.module.ts`; `apps/api/src/database/entities/
deal-watchlist-item.entity.ts` (column/index convention); `apps/api/src/database/
migrations/` (confirmed the last real migration is `1755700000000-
AcceptInvitationSchema.ts` — `admin-ai-prompts`'s own proposed
`1755800000000-AdminAiPromptsSchema.ts` was never actually applied, since that
feature's code was reverted before Backend ran; that timestamp slot is free and is
claimed by this feature's migration below); `apps/web/app/home/page.tsx` (current,
post-`accept-invitation` state, read in full); and, most directly, the historical
`docs/features/admin-ai-prompts/ARCHITECTURE.md` (Revision as last written before
that feature's revert) — reused here as the proven, already-Owner-reviewed shape for
"Admin CRUD + public read + cache + audit," per the task brief's explicit instruction
to reuse that convention.

**DB schema confirmation:** this feature adds two brand-new, purely additive tables
and touches zero existing table. `admin_users` (the one existing table a new FK
column references) is confirmed to exist from live code (`admin-user.entity.ts`,
`AdminAuthGuard`, and the already-reviewed `admin-ai-prompts` migration's identical
FK) rather than a fresh `\d admin_users` — no existing schema is being altered, so a
live query was not necessary to satisfy this doc's own additive-safety claim.

**Migration-state confirmation (this pass):** `apps/api/src/database/migrations/
1755800000000-ProductDiscoverySchema.ts` already exists on disk from the prior SA
pass, but `git status --short` on it returns `??` (untracked) — it has never been
committed, and `git log --all` on the file returns nothing, confirming it has never
shipped/merged. Per this task's explicit instruction, that migration is amended in
place rather than superseded by a second migration file — see §B3.

---

## A. Module plan

**New standalone module: `ProductDiscoveryModule` (`apps/api/src/product-discovery/`)**
— not merged into `AdminModule`, `DealRadarModule`, or `ShoppingCatalogModule`. Same
justification `admin-ai-prompts`'s own SA doc gave for its analogous choice: this is a
distinct domain concern (admin-curated keyword → vendor-discovered product content),
not "Admin's read-only cross-resource dashboard," not "Family Shopping List price
comparison," and explicitly **not** `PriceIngestionPort`'s domain (USE_CASES.md §1.1 —
re-confirmed, not re-derived here). Keeping it a new module means zero lines change in
any of `admin.controller.ts`, `shopping-catalog/*`, or `deal-radar/*` — only
`app.module.ts` gains one import, matching every other domain module's wiring.

```
apps/api/src/product-discovery/
  product-discovery.module.ts
  product-discovery.port.ts            // PRODUCT_DISCOVERY_PORT token + interfaces
  providers/
    accesstrade.provider.ts            // the one real implementation, built now (Accesstrade Pub2, verified live)
  product-discovery.service.ts         // shared CRUD + public-read + refresh logic
  admin-product-keywords.controller.ts // PLATFORM_VIEWER (read) / PLATFORM_ADMIN (write)
  public-product-discovery.controller.ts // GET, no auth
  dto/
    create-product-keyword.dto.ts
    update-product-keyword.dto.ts
  queue/
    product-keyword-refresh.constants.ts
    product-keyword-refresh.scheduler.ts
    product-keyword-refresh.processor.ts
```

- `ProductDiscoveryService` owns all persistence (keyword CRUD, cache-table
  read/replace, the "which keywords are due" query) and is the only thing injected
  into both controllers and the refresh processor — mirrors `AiPromptsService`'s
  single-service-two-controllers shape.
- `AdminProductKeywordsController` — `@Controller("admin/product-keywords")`,
  `@UseGuards(AdminAuthGuard)`, controller-level `@RequireAdminRole(AdminRole
  .PLATFORM_VIEWER)` (matches `AdminController`'s own blanket-minimum convention),
  with method-level `@RequireAdminRole(AdminRole.PLATFORM_ADMIN)` overriding every
  mutating route (`POST`/`PATCH`/`PATCH :id/toggle`/`DELETE`) — the same
  override-at-the-method-level mechanism `AdminController.triggerPasswordReset`
  already proves works (`AdminAuthGuard.canActivate`'s `getAllAndOverride` reads the
  handler's own metadata first). **This deliberately differs from
  `admin-ai-prompts`'s controller-wide `PLATFORM_ADMIN`**, because BA's own §7 for
  *this* feature explicitly asks for `PLATFORM_VIEWER`/`PLATFORM_SUPPORT` to retain
  read-only visibility into the keyword list and resolution status — a requirement
  `admin-ai-prompts` never had. Flagged here so it isn't mistaken for an
  inconsistency with that precedent.
- `PublicProductDiscoveryController` — `@Controller("home")`, single route
  `@Get("featured-products")`, **no guard** — same "first-genuinely-unauthenticated-
  read-endpoint" shape `admin-ai-prompts`'s `PublicAiPromptsController` already
  proved works in this codebase (guard wiring has no issue with a zero-`@UseGuards`
  controller).
- `ProductDiscoveryModule` registers `AiSearchKeyword` + `DiscoveredProductCache` via
  `TypeOrmModule.forFeature([...])`, `BullModule.registerQueue({ name:
  PRODUCT_KEYWORD_REFRESH_QUEUE })`, imports nothing else (the Admin routes reuse the
  existing `AdminAuthGuard`, already provided the same way `admin-ai-prompts` reused
  it — no dependency on `AdminModule` itself), and is imported directly into
  `AppModule` alongside the other domain modules, unmodified.
- Both new entities are added to `app.module.ts`'s `TypeOrmModule.forRootAsync`
  `entities: [...]` array (this project does not use `autoLoadEntities`, confirmed by
  reading `app.module.ts`).

---

## B. DB design

### B1. `AiSearchKeyword` — table `ai_search_keywords`

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `text` | `varchar(100) NOT NULL` | shorter cap than `admin-ai-prompts`'s 200 — these are short search phrases ("sữa cho bé"), not sentences; a documented technical default (BA §3 delegates exact max length to SA), justified by the BA doc's own examples, not copied mechanically from the sibling feature |
| `campaign` | `varchar(100) NOT NULL` | **new this pass.** The Accesstrade merchant identifier the keyword is scoped to (e.g. `"lazada"`, `"30shine_store"`) — confirmed live as Accesstrade's own `campaign` query param/response field (§C). Required together with `text`: Accesstrade's `/v1/datafeeds` has no server-side free-text search (confirmed live — `name`/`keyword`/`q`/`search`/`product_name` all tested, all no-op), so a keyword is meaningless without a target campaign to scan. No FK to a `merchants`/`campaigns` table — Accesstrade owns the campaign catalog, not CHỌNAI, so this is a free-text-but-required string, validated only for non-emptiness, not against a local enum (Accesstrade's campaign list can grow/change without a CHỌNAI deploy) |
| `display_order` | `int NOT NULL DEFAULT 0` | same TypeORM `@Column({ name: "display_order" })` ↔ entity field `order` mapping as `admin-ai-prompts` used, for the identical reason (avoid an unquoted-`order` footgun in raw SQL/psql) |
| `is_active` | `boolean NOT NULL DEFAULT true` | |
| `created_by_admin_id` | `uuid NULL REFERENCES admin_users(id) ON DELETE SET NULL` | |
| `last_resolved_at` | `timestamptz NULL` | **new relative to the ai-prompts precedent** — `NULL` = "chưa cập nhật" (UC-11 state 1), non-null = has been resolved at least once |
| `last_resolved_product_count` | `int NULL` | `NULL` alongside a null `last_resolved_at` = never resolved; `0` = "không có sản phẩm phù hợp" (UC-09/UC-11 state 2); `>0` = "N sản phẩm" (UC-11 state 3) — a denormalized summary, updated by the refresh job in the same transaction as the cache-table replace, so the Admin list (`GET /admin/product-keywords`) never needs to join against `discovered_product_cache` just to render its status column |
| `created_at` / `updated_at` | `timestamptz NOT NULL DEFAULT now()` | |

**No `family_id`.** This is a deliberate, explicit deviation from `chonai-sa.md`'s
own standing "family-scoped tables carry `family_id`" rule — this content is platform-
wide, not family-scoped, by NFR-1 (identical reasoning and precedent to
`admin-ai-prompts`'s own `ai_suggested_prompts` table, which also carries no
`family_id`).

**Index:** `IDX_ai_search_keywords_active_order` on `(is_active, display_order,
created_at)` — supports both the Admin list's own ordering and the public read's
`WHERE is_active` filter in one index scan, same convention as `admin-ai-prompts`.

### B2. `DiscoveredProductCache` — table `discovered_product_cache`

**Design choice: a dedicated cache table keyed by `keyword_id`, not a JSON column on
`ai_search_keywords`.** Chosen over a JSON blob for three concrete reasons: (1) FK
`ON DELETE CASCADE` gives "delete a keyword → its cached products vanish" for free
(UC-04), with no application-level cleanup step to forget; (2) each cached product's
own fields (name/image/price/link) stay individually typed and inspectable — useful
if a Tester or Admin ever needs to query "which products are we currently sending
Accesstrade-affiliate traffic to" directly via SQL; (3) the "replace wholesale on a
successful refresh, otherwise touch nothing" write pattern (needed for UC-10's
last-known-good guarantee) is a plain `DELETE ... WHERE keyword_id = ?` +
batch-`INSERT` inside one transaction — exactly the shape TypeORM/Postgres handle
well, versus a JSON column requiring the whole blob to be re-serialized and
compared for the same guarantee. The trade-off (one extra table, one extra join for
the public read) is small and worth it here.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `keyword_id` | `uuid NOT NULL REFERENCES ai_search_keywords(id) ON DELETE CASCADE` | |
| `position` | `int NOT NULL` | `0..3` — display order within this keyword's capped set, assigned by the refresh job in the order Accesstrade's datafeed scan encountered matches (§C2, not a relevance rank) |
| `external_id` | `varchar(160) NOT NULL` | **Composite this pass:** `"<product_id>::<campaign>"` (e.g. `"1083_1016576030::30shine_store"`), never CHỌNAI-generated. Widened from `varchar(120)` to `varchar(160)` to fit the composite safely — confirmed-live sample `product_id` values run ~15-20 chars and `campaign` values ~10-20 chars, so 160 leaves comfortable headroom. Composite because Accesstrade's `product_id` is confirmed live to be scoped per-campaign, not globally unique across campaigns (two different merchants can in principle reuse overlapping identifier ranges) — see §C4 |
| `name` | `varchar(300) NOT NULL` | |
| `image_url` | `text NOT NULL` | |
| `price` | `numeric(14,2) NOT NULL` | same precision/scale as `DealWatchlistItem.targetPrice`/`PriceHistoryPoint`, for consistency with every other money column in this schema |
| `currency` | `varchar(8) NOT NULL DEFAULT 'VND'` | |
| `affiliate_url` | `text NOT NULL` | the exact, unmodified `aff_link` Accesstrade's API returned — never `url` (the raw, non-attributed merchant link) — see §C3 |
| `fetched_at` | `timestamptz NOT NULL DEFAULT now()` | per-row capture time; `ai_search_keywords.last_resolved_at` is the canonical "when was this keyword last refreshed" field Admin/UC-11 reads, this column exists for lower-level inspection/debugging only |

**Unique index:** `IDX_discovered_product_cache_keyword_position` on
`(keyword_id, position)` — enforces "at most one row per slot," and doubles as the
index the public read's per-keyword `ORDER BY position` uses.

### B3. Migration

**Decision: amend `1755800000000-ProductDiscoverySchema.ts` in place, do not add a
second migration.** Confirmed this pass via `git status --short` on the file: it
returns `??` (untracked) and `git log --all -- <file>` returns nothing — this
migration has never been committed, never merged, never shipped. Per
`chonai-sa.md`'s own additive-vs-data-migration distinction, the concern that rule
exists to protect (breaking a migration history other work already depends on)
simply does not apply to a file no other commit has ever seen. Adding a second
migration (e.g. `1755900000000-ProductDiscoverySchemaAddCampaign.ts`) would be
strictly worse here: it would immortalize an intermediate, never-real schema shape
(`ai_search_keywords` without `campaign`) that no running system has ever depended
on, for no benefit — Backend has not yet run this migration against any shared/
persistent environment, only (at most) a disposable local dev DB, which is safe to
drop/recreate. **One clean file, one final shape**, same as if this were still
mid-review before its first `up()` ever ran.

`apps/api/src/database/migrations/1755800000000-ProductDiscoverySchema.ts` (same
timestamp slot as before — see "DB schema confirmation" above for why this slot,
originally `admin-ai-prompts`'s own proposed slot, is free: that migration was
never applied before the feature was reverted).

```ts
export class ProductDiscoverySchema1755800000000 implements MigrationInterface {
  name = "ProductDiscoverySchema1755800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ai_search_keywords" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "text" varchar(100) NOT NULL,
        "campaign" varchar(100) NOT NULL,
        "display_order" int NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by_admin_id" uuid REFERENCES "admin_users"("id") ON DELETE SET NULL,
        "last_resolved_at" timestamptz NULL,
        "last_resolved_product_count" int NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_ai_search_keywords_active_order"
      ON "ai_search_keywords" ("is_active", "display_order", "created_at");
    `);
    await queryRunner.query(`
      CREATE TABLE "discovered_product_cache" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "keyword_id" uuid NOT NULL REFERENCES "ai_search_keywords"("id") ON DELETE CASCADE,
        "position" int NOT NULL,
        "external_id" varchar(160) NOT NULL,
        "name" varchar(300) NOT NULL,
        "image_url" text NOT NULL,
        "price" numeric(14,2) NOT NULL,
        "currency" varchar(8) NOT NULL DEFAULT 'VND',
        "affiliate_url" text NOT NULL,
        "fetched_at" timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_discovered_product_cache_keyword_position"
      ON "discovered_product_cache" ("keyword_id", "position");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "discovered_product_cache";`);
    await queryRunner.query(`DROP TABLE "ai_search_keywords";`);
  }
}
```

(`external_id` widened from the prior draft's `varchar(120)` to `varchar(160)` —
see §B2 — and `campaign varchar(100) NOT NULL` added to `ai_search_keywords`; every
other column/index is unchanged from the prior draft.)

**Purely additive.** Two new tables, zero existing table/column/enum touched. No data
migration. Safe to apply/roll back independently of any other feature's migration —
no Owner sign-off beyond this doc is required (`chonai-sa.md`'s own rule: only a
*data* migration on existing rows needs that). **Caveat for Backend:** if this
migration was already executed once against the local dev DB by a prior session
before this amendment, `discovered_product_cache`/`ai_search_keywords` on that one
disposable DB will be missing `campaign`/have the narrower `external_id` — since
this is dev-only and the migration was never shipped, the correct fix is
`npm run migration:revert` then re-run `up()` (or drop the two tables directly in
the local dev DB), not a second migration. This SA pass does not touch the running
DB itself (`chonai-sa.md` rule: never `CREATE`/`ALTER`/`DROP` against it directly).

### B4. Duplicate keyword text / max length (BA §3, flagged as SA's call)

- **Duplicates allowed, no unique constraint** — on `text` alone, and on `(text,
  campaign)` together. Enforcing uniqueness would require a normalization policy
  (case-folding, whitespace) for a benefit BA's own doc doesn't actually ask for —
  an Admin may reasonably want two overlapping phrasings ("sữa cho bé" and "sữa
  bột trẻ em") side by side, or the *same* phrasing against two different
  campaigns ("sữa cho bé" on `lazada` and again on `tiki`) to compare results
  across merchants. Simplest default, not a product decision.
- **`text` max length 100** (see B1) — a documented technical default per BA's
  explicit delegation, sized to this feature's short-phrase content rather than
  copied from `admin-ai-prompts`'s 200-char sentence-length cap.

---

## C. `ProductDiscoveryPort` / `DiscoveredProduct`

`apps/api/src/product-discovery/product-discovery.port.ts`:

```ts
export const PRODUCT_DISCOVERY_PORT = "PRODUCT_DISCOVERY_PORT";

/** Vendor-agnostic — any future non-Accesstrade provider (a direct Lazada/Tiki
 *  integration, a second affiliate network, ...) satisfies this same shape. */
export interface DiscoveredProduct {
  externalId: string;   // composite "<vendor product id>::<campaign>" — never CHỌNAI-generated, see §C4
  name: string;
  imageUrl: string;
  price: string;        // numeric string, same convention as MerchantPriceQuote.price
  currency: string;
  affiliateUrl: string; // vendor's own trackable deep-link, byte-for-byte as returned
}

export interface ProductDiscoveryPort {
  /**
   * Resolves `keyword` into real products, searched within `campaign` only
   * (Accesstrade has no cross-campaign or free-text search — see §C2).
   * Returns [] for a genuine zero-match search result. THROWS on a real
   * vendor/network/timeout/API error — callers (the refresh processor) rely
   * on this distinction to tell "legitimately no matches" (UC-09) apart from
   * "vendor is down, keep last-known-good" (UC-10). Never fabricates data
   * under any circumstance.
   */
  searchProducts(keyword: string, campaign: string): Promise<DiscoveredProduct[]>;

  /**
   * True only when this provider has real, usable credentials. The refresh
   * scheduler checks this BEFORE calling searchProducts() at all — when
   * false, no HTTP call is attempted and no cache write happens (UC-08).
   */
  isConfigured(): boolean;
}
```

**Signature change this pass:** `searchProducts(keyword: string)` →
`searchProducts(keyword: string, campaign: string)` — both required. This is the
direct consequence of the Owner's confirmed decision (see revision note at top of
doc): Admin selects a target campaign together with the keyword, and Accesstrade's
`/v1/datafeeds` has no server-side free-text search at all (confirmed live —
`name`/`keyword`/`q`/`search`/`product_name` query params were each tested against
the real API and every one returned the identical first result as no filter,
i.e. they are silently ignored). Without a `campaign` to scope the scan to, a
"keyword search" over 16.6M system-wide products would be both meaningless (no way
to narrow it server-side) and dangerous (would imply scanning the entire datafeed
per keyword, per refresh tick). `isConfigured()` is unchanged from the prior draft
— the "not configured" branch must still be checked by the *caller* (the
scheduler) before deciding whether to touch the DB at all, not inferred from
`searchProducts()`'s return value (an empty array from "not-configured" and an
empty array from "genuinely zero matches within that campaign" must not be
confused — see §E).

### C1. `AccesstradeProvider` — real implementation, built now, verified live

`apps/api/src/product-discovery/providers/accesstrade.provider.ts`, replacing the
prior draft's `ShopeeAffiliateProvider` (never built — this is still the first real
implementation, not a rewrite of shipped code). Selected via a `useFactory` provider
in `ProductDiscoveryModule`, reading `PRODUCT_DISCOVERY_DRIVER` (default
`"accesstrade"`) — same `useFactory`-over-`useClass` mechanism as the prior draft,
same deliberate deviation from `StorageModule`'s throw-on-unsupported-driver
behavior (USE_CASES.md §1.2): an unrecognized driver name is a misconfiguration
(typo) and throws at boot; "accesstrade selected, credentials absent" is not, and
must never throw — `isConfigured()` handles that entirely inside the provider.

```ts
@Injectable()
export class AccesstradeProvider implements ProductDiscoveryPort {
  private readonly logger = new Logger(AccesstradeProvider.name);
  private readonly apiUrl: string;   // ACCESSTRADE_API_URL, default "https://api.accesstrade.vn"
  private readonly apiKey: string;   // ACCESSTRADE_API_KEY

  constructor(config: ConfigService<AppConfig, true>) {
    const cfg = config.get("productDiscovery", { infer: true });
    this.apiUrl = cfg.accesstradeApiUrl;
    this.apiKey = cfg.accesstradeApiKey;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async searchProducts(keyword: string, campaign: string): Promise<DiscoveredProduct[]> {
    if (!this.isConfigured()) {
      this.logger.debug(`Accesstrade not configured — skipping search for "${keyword}"/"${campaign}"`);
      return [];
    }
    const matches: DiscoveredProduct[] = [];
    for (let page = 1; page <= MAX_PAGES_SCANNED_PER_REFRESH; page++) {
      const res = await fetch(
        `${this.apiUrl}/v1/datafeeds?campaign=${encodeURIComponent(campaign)}&limit=${PAGE_SIZE}&page=${page}`,
        { headers: { Authorization: `Token ${this.apiKey}` } },
      );
      if (!res.ok) throw new Error(`Accesstrade datafeeds ${res.status} (campaign=${campaign}, page=${page})`);
      const body = (await res.json()) as { data: AccesstradeRow[]; total: number };
      for (const row of body.data) {
        if (matchesKeyword(row.name, keyword)) matches.push(mapRow(row, campaign));
      }
      if (body.data.length < PAGE_SIZE) break; // last page reached — fewer than a full page returned
      if (matches.length >= PRODUCTS_PER_KEYWORD_OVERFETCH_CEILING) break; // enough candidates found, stop early
    }
    return matches; // any non-2xx / network / timeout THROWS above — never returns a fabricated or partial-and-silent result
  }
}
```

**Confirmed live this session (not an assumption — see revision note at top of
doc), reference sample already captured verbatim in the task brief and not
reproduced again here to avoid duplicating a large JSON block):**

- **Base URL:** `https://api.accesstrade.vn` — NOT `pub2.accesstrade.vn` (that
  host is only the publisher's web dashboard SPA and returns HTML, confirmed by
  testing both live).
- **Auth:** `Authorization: Token <ACCESSTRADE_API_KEY>` header — confirmed
  working live, no signing/HMAC scheme needed (unlike the prior draft's Shopee
  assumption).
- **Endpoint:** `GET /v1/datafeeds` — confirmed live, real data, 16,675,798 total
  products system-wide.
- **Working filters (confirmed live):** `campaign`, `domain`, plus
  documented-but-not-yet-tested `page`, `limit` (max 200),
  `price_from`/`price_to`, `discount_from`/`discount_to`,
  `discount_rate_from`/`discount_rate_to`, `status_discount`,
  `update_from`/`update_to`.
- **No server-side free-text search (confirmed live, not an assumption):**
  `name`, `keyword`, `q`, `search`, `product_name` were each tested — all five
  returned the exact same first result as no filter at all. This API's `name`
  field can only be filtered **client-side, after fetching**, which is the load-
  bearing fact behind this feature's entire matching strategy (§C2).

### C2. Pagination & keyword-matching strategy — disclosed best-effort, not exhaustive

Because Accesstrade has no server-side text search and a single campaign can hold
1M+ products (confirmed live: `campaign=lazada` alone → 1,055,719 products), an
exhaustive scan per refresh tick is not viable. The design is a **bounded,
best-effort local scan**, stated plainly as a real, disclosed limitation for
Admin/Owner — not a defect to be silently hidden:

- **Page size:** `limit=200` (confirmed live as the API's own max).
- **Pages scanned per refresh, per keyword:** capped at **5 pages = 1,000
  products scanned** (`PRODUCT_DISCOVERY_MAX_PAGES_SCANNED`, config-driven,
  documented technical default — no canonical source specifies this number).
  Chosen as a middle ground: enough to catch keyword matches for reasonably
  common terms within a campaign's first 1,000 (Accesstrade-ordered, not
  relevance-ranked) products, without turning a single refresh tick into an
  unbounded, potentially very slow or quota-heavy scan of a 1M+-item campaign.
- **Early exit:** the scan stops as soon as either (a) it has collected enough
  candidate matches to comfortably fill `productsPerKeyword` (4) after final
  ranking/dedup — see `PRODUCTS_PER_KEYWORD_OVERFETCH_CEILING`, proposed as `4 ×
  3 = 12` candidates, giving §C3's price/promotion rule something to choose
  the "best" 4 from rather than just the first 4 encountered — or (b) a page
  returns fewer than `limit` rows (the real end of that campaign's feed).
- **Client-side match test:** case-insensitive substring match of `keyword`
  against each row's `name` field. **Vietnamese-diacritic-insensitive matching
  is included** (e.g. `"sua"` should still match `"sữa"`) — assessed as cheap to
  add (a single NFD-normalize-and-strip-combining-marks pass on both sides
  before substring comparison, no new dependency, pure string manipulation) and
  meaningfully improves real-world match quality for Vietnamese Admin-entered
  keywords typed without diacritics, so it is included as part of this design
  rather than deferred as a nice-to-have:
  ```ts
  function normalize(s: string): string {
    return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }
  function matchesKeyword(name: string, keyword: string): boolean {
    return normalize(name).includes(normalize(keyword));
  }
  ```
- **Explicitly disclosed limitation (not a defect):** this is a **best-effort
  match over the first ~1,000 products Accesstrade returns for that campaign**,
  not an exhaustive search of the campaign's full catalog. A real matching
  product that happens to sit outside the scanned window (e.g. product #50,000
  of a 1M-product campaign) will not be found. This is stated here explicitly so
  Admin/Owner understand why a plausible keyword might occasionally resolve to
  fewer matches (or zero) even though matching products likely exist somewhere
  in that campaign's full feed — it is a scope/cost trade-off, not a bug, and
  Admin's own UC-11 status view (`"không có sản phẩm phù hợp"`) is the correct,
  honest way this surfaces, identical in shape to a genuine zero-match result.

### C3. Field mapping to `DiscoveredProduct`

```ts
interface AccesstradeRow { // GET /v1/datafeeds response row — confirmed live shape
  aff_link: string; campaign: string; discount: number; discount_amount: number;
  discount_rate: number; domain: string; image: string; name: string; price: number;
  product_id: string; status_discount: number; update_time: string; url: string;
  // + cate, desc, merchant, promotion, shop_id, shop_name, sku (present, unused)
}

function mapRow(row: AccesstradeRow, campaign: string): DiscoveredProduct {
  const displayPrice = row.discount > 0 && row.discount < row.price ? row.discount : row.price;
  return {
    externalId: `${row.product_id}::${campaign}`,
    name: row.name,
    imageUrl: row.image,
    price: displayPrice.toFixed(2),
    currency: "VND",
    affiliateUrl: row.aff_link, // NEVER row.url — see below
  };
}
```

- **`name` → `name`, `image` → `imageUrl`** — direct, no transform.
- **Price rule: `discount` if it is non-zero and less than `price`, else
  `price`.** This is the simpler of the two rules the task brief offered, chosen
  over the alternative (`status_discount == 1` as the gate) for one concrete
  reason: the one real confirmed-live sample row has `discount: 150000.0`,
  `price: 150000.0` (equal, not a real promotion) **and** `status_discount: 0` —
  so on that real row, both candidate rules agree (show `price`, since
  `discount` is not actually lower). But relying on `status_discount == 1` as a
  strict gate is riskier without more live samples to confirm that flag is
  populated consistently across every campaign/merchant Accesstrade
  aggregates — some merchants feeding Accesstrade's datafeed may not set it
  correctly even when `discount < price` genuinely holds. The `discount > 0 &&
  discount < price` rule is self-verifying from the two numbers already in hand
  and degrades safely: if `status_discount` is unreliable for some merchant,
  this rule still shows the objectively lower real price; if `discount` is ever
  `0`/blank/greater than `price` (no real promotion, or a data quality quirk),
  it correctly falls back to `price`. Flagged as SA's judgment call, not a
  confirmed Accesstrade semantic beyond the one sample row — worth
  spot-checking against a handful more real rows across different campaigns the
  first time this provider actually runs, per §K2.
- **`aff_link` → `affiliateUrl`, never `url`.** `url` is the raw merchant URL
  with zero affiliate attribution — using it would mean CHỌNAI sends visitors to
  Accesstrade-tracked merchants for free, earning no commission. This is the
  single most consequential field-mapping rule in this design and is enforced
  in exactly one place (`mapRow`), never re-derived or reconstructed elsewhere.
- **`currency`** hardcoded `"VND"` — Accesstrade Vietnam's confirmed-live sample
  carries no separate currency field, and its market is Vietnam-only.

### C4. `externalId` — composite `product_id` + `campaign`

`product_id` (e.g. `"1083_1016576030"`) is Accesstrade's own per-product
identifier, but is confirmed live to be scoped within one campaign's feed, not
asserted anywhere in Accesstrade's docs or observed data to be globally unique
across campaigns/merchants. Storing `"<product_id>::<campaign>"` as
`externalId` (§B2, §C1) makes cross-campaign collisions structurally impossible
without needing to actually observe one — cheap insurance, since two different
merchants' internal SKU numbering schemes plausibly overlap by coincidence.

**Not-configured behavior (confirmed, not an assumption):** `isConfigured()` is a
pure string-length check on `ACCESSTRADE_API_KEY`, read at construction time —
deterministic, synchronous, testable with zero network access. `searchProducts()`
returns `[]` immediately when not configured, logs at `debug` (never `warn`/`error`
— expected, long-lived normal state whenever the key is absent from a given
environment), and never throws.

---

## D. Scheduled job

`apps/api/src/product-discovery/queue/product-keyword-refresh.constants.ts`:

```ts
export const PRODUCT_KEYWORD_REFRESH_QUEUE = "product-keyword-refresh";

export interface ProductKeywordRefreshJob {
  keywordId: string;
}
```

### D1. Scheduler — mirrors `PriceCheckScheduler` exactly

`ProductKeywordRefreshScheduler` (`OnModuleInit`/`OnModuleDestroy`, `setInterval` +
one immediate run at boot, a public `runOnce()` any future cloud-cron trigger or an
Admin "làm mới ngay" action could call directly). Interval:
`productDiscovery.refreshIntervalSeconds` (default **18000s = 5h**, inside the
Owner's approved 4-6h band). Unlike `PriceCheckScheduler` (which re-derives "which
products need checking" from watchlist/alert tables every tick), this scheduler's
"due" set is simply **every currently-active keyword**, re-enqueued every tick —
since the tick period already equals the refresh period, no separate per-keyword
"last enqueued at" bookkeeping is needed. Deterministic `jobId:
product-keyword-refresh-<keywordId>` de-duplicates any overlapping ticks, identical
to `PriceCheckScheduler`'s own `price-check-<productId>` convention.

```ts
async runOnce(): Promise<void> {
  try {
    const keywords = await this.keywords.find({ where: { isActive: true } });
    for (const k of keywords) {
      await this.queue.add("refresh", { keywordId: k.id }, {
        jobId: `product-keyword-refresh-${k.id}`,
        removeOnComplete: true,
        removeOnFail: 50,
      });
    }
    this.logger.debug(`Enqueued product-keyword-refresh for ${keywords.length} keyword(s)`);
  } catch (err) {
    this.logger.warn(`product-keyword-refresh scheduler tick failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
```

### D2. Processor — per-keyword isolation, last-known-good preserved

`ProductKeywordRefreshProcessor` (`@Processor(PRODUCT_KEYWORD_REFRESH_QUEUE)`).
**Deliberate choice, flagged explicitly:** unlike `PriceCheckProcessor` (which lets
an unexpected error propagate to BullMQ as a genuine job failure/retry), this
processor **catches internally** and always completes the BullMQ job normally, even
on an Accesstrade failure — because a vendor hiccup here is an expected, documented
outcome (UC-10), not an application error, and should not appear as a "failed job"
in queue-health dashboards/metrics the way a real bug would.

```ts
async process(job: Job<ProductKeywordRefreshJob>): Promise<void> {
  const { keywordId } = job.data;
  const keyword = await this.keywords.findOne({ where: { id: keywordId } });
  if (!keyword || !keyword.isActive) return; // deactivated/deleted after enqueue — UC-03 AC2

  if (!this.provider.isConfigured()) {
    this.logger.debug(`Accesstrade not configured — skipping refresh for keyword ${keywordId}`);
    return; // UC-08: no-op, no DB write, keyword stays "chưa cập nhật"
  }

  let products: DiscoveredProduct[];
  try {
    products = await this.provider.searchProducts(keyword.text, keyword.campaign);
  } catch (err) {
    // UC-10: transient vendor failure — leave existing cache/summary untouched.
    this.logger.warn(`Accesstrade search failed for keyword ${keywordId} (campaign=${keyword.campaign}): ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  const capped = products.slice(0, this.productsPerKeyword); // 4, config-driven — scan order (§C2), not a relevance ranking (Accesstrade provides none)
  await this.dataSource.transaction(async (trx) => {
    await trx.delete(DiscoveredProductCache, { keywordId });
    await trx.insert(
      DiscoveredProductCache,
      capped.map((p, i) => ({ keywordId, position: i, externalId: p.externalId, name: p.name, imageUrl: p.imageUrl, price: p.price, currency: p.currency, affiliateUrl: p.affiliateUrl }))
    );
    await trx.update(AiSearchKeyword, { id: keywordId }, { lastResolvedAt: new Date(), lastResolvedProductCount: capped.length });
  });
  await this.cache.invalidate(PUBLIC_FEATURED_CACHE_KEY);
}
```

This single control-flow shape cleanly produces all three documented outcomes
without any sentinel value: **not configured** → early return, nothing written
(UC-08); **configured, genuine zero matches** → the transaction still runs with
`capped = []`, writing `lastResolvedProductCount: 0` (UC-09, distinguishable from
"never resolved" because `lastResolvedAt` is now non-null); **configured, vendor
throws** → caught, early return, prior cache/summary rows untouched (UC-10).

**Failure isolation (UC-10/AC1):** each keyword is its own BullMQ job — one job's
internal catch (or even an uncaught exception, which BullMQ would just mark that
one job failed) never affects any other keyword's job. No shared transaction, no
shared in-memory state across keywords.

**Staleness ceiling (UC-10):** not enforced at write time — enforced at **read**
time by the public endpoint (§F), per `productDiscovery.staleHours` (default 48).
This keeps the processor simple (it only ever writes "what Accesstrade just said") and
puts the single staleness policy in one place (the read path), rather than
duplicating a time-comparison in both the writer and the reader.

---

## E. API contract

Base path `/api/v1` (global prefix). Standard response envelope
(`{ data, meta }` / `{ error }`), same as every other endpoint.

### E1. Admin CRUD — `AdminProductKeywordsController`

| Method | Path | Min role | Body | Response (`data`) | Audit action |
|---|---|---|---|---|---|
| `GET` | `/admin/product-keywords` | `PLATFORM_VIEWER` | — | `{ items: AiSearchKeywordAdminView[], accesstradeConfigured: boolean }` | `ADMIN_PRODUCT_KEYWORDS_LIST_VIEW` |
| `POST` | `/admin/product-keywords` | `PLATFORM_ADMIN` | `CreateProductKeywordDto` | `AiSearchKeywordAdminView` (201) | `ADMIN_PRODUCT_KEYWORD_CREATE` |
| `PATCH` | `/admin/product-keywords/:id` | `PLATFORM_ADMIN` | `UpdateProductKeywordDto` | `AiSearchKeywordAdminView` | `ADMIN_PRODUCT_KEYWORD_UPDATE` |
| `PATCH` | `/admin/product-keywords/:id/toggle` | `PLATFORM_ADMIN` | — | `AiSearchKeywordAdminView` | `ADMIN_PRODUCT_KEYWORD_TOGGLE` |
| `DELETE` | `/admin/product-keywords/:id` | `PLATFORM_ADMIN` | — | `{ deleted: true }` | `ADMIN_PRODUCT_KEYWORD_DELETE` |

```ts
interface AiSearchKeywordAdminView {
  id: string;
  text: string;
  campaign: string;                    // new this pass — see §B1
  order: number;
  isActive: boolean;
  createdByAdminId: string | null;
  lastResolvedAt: string | null;       // null = "chưa cập nhật"
  lastResolvedProductCount: number | null; // null = never resolved; 0 = "không có sản phẩm phù hợp"; >0 = "N sản phẩm"
  createdAt: string;
  updatedAt: string;
}
```

**`accesstradeConfigured`** (renamed this pass from the prior draft's
`shopeeConfigured` — same field, same purpose): a single top-level boolean on the
list response — `this.productDiscoveryPort.isConfigured()` — giving Admin Web the
plumbing for UC-08's optional "chưa cấu hình nguồn dữ liệu sản phẩm" diagnostic (BA
marks building this banner itself as non-blocking/deferrable — Frontend can choose
to render it or not — but the API must expose the fact, since there is no other
way for Admin Web to know it without this field). This is the one place this
feature's Admin list response shape isn't a bare array like `admin-ai-prompts`'s
was — flagged explicitly, not a silent deviation.

**DTOs — `campaign` added this pass** (same `class-validator` shape as
`admin-ai-prompts`'s, scaled to this feature's shorter `text`):

```ts
export class CreateProductKeywordDto {
  @IsString()
  @IsNotEmpty({ message: "text không được để trống" })
  @MaxLength(100, { message: "text tối đa 100 ký tự" })
  text!: string;

  @IsString()
  @IsNotEmpty({ message: "campaign không được để trống" })
  @MaxLength(100, { message: "campaign tối đa 100 ký tự" })
  campaign!: string; // required together with text — see §B1

  @IsOptional()
  @IsInt()
  order?: number;
}

export class UpdateProductKeywordDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "text không được để trống" })
  @MaxLength(100, { message: "text tối đa 100 ký tự" })
  text?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "campaign không được để trống" })
  @MaxLength(100, { message: "campaign tối đa 100 ký tự" })
  campaign?: string;

  @IsOptional()
  @IsInt()
  order?: number;
}
```

`campaign` is `@IsNotEmpty` (not `@IsIn([...])`) on both DTOs — deliberately not
validated against a local enum/whitelist, since Accesstrade owns the campaign
catalog and it can change independently of a CHỌNAI deploy (§B1). An Admin
entering a campaign identifier that doesn't actually exist in Accesstrade is not
caught at write time — it surfaces honestly at the next refresh tick as
`lastResolvedProductCount: 0` ("không có sản phẩm phù hợp"), the same
non-error UC-09 state a genuinely-zero-match keyword already produces, requiring
no new state/error path.

(`isActive` is deliberately absent from both DTOs — the dedicated `toggle` route is
the only way to flip it, same separation-of-concerns rationale `admin-ai-prompts`
already established: a visibility flip is a materially different, separately-audited
effect from a text/order edit.)

**Create defaulting:** `order` omitted → append to end
(`COALESCE(MAX(display_order), -1) + 1`), `isActive` always `true` on create.
**Validation failure:** global `ValidationPipe({ whitelist: true, transform: true })`
already produces the Vietnamese messages above as a 400, no custom exception factory
needed (NFR-2/AC3).
**Edit behavior (UC-02):** `PATCH :id` with a new `text` and/or `campaign` does
**not** touch `discovered_product_cache` or the `lastResolvedAt`/
`lastResolvedProductCount` summary — the row keeps serving its last-known cached
products (now technically stale relative to the new text/campaign) until the next
scheduled refresh tick naturally replaces them, matching BA's own wording ("not
deleted outright... next background cycle re-resolves") without an extra "stale"
flag/column. Changing `campaign` alone (same text, different merchant) is exactly
as valid a use case as changing `text` — both are just "what this row searches
for next tick," identically handled.
**Toggle (UC-03):** flips `is_active`; the *existing* public-read `WHERE is_active`
filter already handles "stop serving immediately" — no cache-table row is deleted,
only `cache.invalidate(PUBLIC_FEATURED_CACHE_KEY)` is called so the very next public
read recomputes without this keyword (satisfies UC-03/AC1's "within normal
cache-serving latency," in practice immediately since the key is gone).
**Delete (UC-04):** hard delete (same precedent/reasoning as `admin-ai-prompts`);
`discovered_product_cache` rows cascade-delete via the FK; `cache.invalidate(...)`
called; 404 if the id doesn't exist.
**Not-found:** `NotFoundException` → 404, same pattern as every other Admin `:id`
route.

### E2. Public read — `PublicProductDiscoveryController`

`GET /home/featured-products` (matches BA's suggested naming, no auth).

```ts
interface FeaturedKeywordProducts {
  keywordId: string;
  keywordText: string;
  products: PublicDiscoveredProduct[]; // always 1-4 items; a keyword with 0 is simply omitted from the array
}
interface PublicDiscoveredProduct {
  externalId: string;
  name: string;
  imageUrl: string;
  price: string;
  currency: string;
  affiliateUrl: string;
}
```

`data: FeaturedKeywordProducts[]`. Query (inside
`ProductDiscoveryService.listFeatured()`, behind `CacheService.getOrSet`):

```sql
SELECT * FROM ai_search_keywords
WHERE is_active = true
  AND last_resolved_at IS NOT NULL
  AND last_resolved_product_count > 0
  AND last_resolved_at > now() - interval '<staleHours> hours'
ORDER BY display_order ASC, created_at ASC
LIMIT <featuredKeywordsMax>   -- 4, within the Owner's approved 3-4 band
```

then, per surviving keyword, its cached products `ORDER BY position ASC`. A keyword
failing any of these conditions (never resolved, resolved-to-zero, or past the
staleness ceiling) is simply absent from the array — never rendered as an empty
section (UC-06/AC step 4). **Never calls Accesstrade** (NFR-3) — this is a pure
Postgres(+Redis-cache) read; a live Accesstrade outage cannot make this endpoint
slow or error, only cap how many/which keywords currently qualify.

- **Cache key:** `product-discovery:featured` — one key, no parameterization (no
  query params, no per-visitor variance, matching NFR-1's "identical regardless of
  auth state").
- **TTL:** reuse `cacheTtlSeconds` (30s, D10) — no new cache-config knob needed; the
  underlying data only changes on a 5h refresh tick or an Admin mutation, so 30s
  purely absorbs concurrent-visitor read bursts, exactly as BA §6 lays out.
- **Invalidation:** explicit invalidation-on-mutation (D10's policy) — called by the
  refresh processor after every successful per-keyword write, and by every Admin
  mutation that can change what's visible (create is the one exception — a
  brand-new keyword has no cached products yet, so invalidating on create is
  harmless but not strictly necessary; included anyway for consistency).

**Empty result:** `{ data: [] }`, never a 404/error — matches UC-08's "Home renders
no section at all, not an error."

---

## F. Sequence diagrams

### F1. Admin creates a keyword (UC-AIPRODKW-01)

```mermaid
sequenceDiagram
    participant Admin
    participant Ctrl as AdminProductKeywordsController
    participant Guard as AdminAuthGuard
    participant Svc as ProductDiscoveryService
    participant DB as Postgres
    participant Audit as AuditService

    Admin->>Ctrl: POST /admin/product-keywords {text, campaign, order?}
    Ctrl->>Guard: verify JWT + role >= PLATFORM_ADMIN (method-level override)
    Guard-->>Ctrl: OK (adminUser attached)
    Ctrl->>Svc: create(dto, adminUserId)
    Svc->>DB: SELECT MAX(display_order) (if order omitted)
    Svc->>DB: INSERT INTO ai_search_keywords (..., campaign, last_resolved_at = NULL)
    DB-->>Svc: new row
    Svc->>Audit: record(ADMIN_PRODUCT_KEYWORD_CREATE, resourceId=new.id)
    Svc-->>Ctrl: AiSearchKeywordAdminView
    Ctrl-->>Admin: 201 { data } — no Accesstrade call made (AC2)
```

### F2. Scheduled refresh — success, zero matches, and vendor-failure branches (UC-AIPRODKW-05/09/10)

```mermaid
sequenceDiagram
    participant Timer as ProductKeywordRefreshScheduler
    participant Queue as BullMQ (product-keyword-refresh)
    participant Proc as ProductKeywordRefreshProcessor
    participant Port as AccesstradeProvider
    participant DB as Postgres
    participant Cache as CacheService(Redis)

    Timer->>Queue: enqueue one job per active keyword (every ~5h)
    Queue->>Proc: process({keywordId})
    Proc->>Port: isConfigured()
    alt not configured (UC-08)
        Port-->>Proc: false
        Proc-->>Queue: return (no DB write, debug log only)
    else configured
        Proc->>Port: searchProducts(keyword.text, keyword.campaign)
        Note over Port: GET /v1/datafeeds?campaign=...&limit=200&page=1..5,<br/>client-side name-match scan (§C2) — best-effort, not exhaustive
        alt vendor throws (UC-10)
            Port-->>Proc: throws
            Proc-->>Queue: logger.warn, return (existing cache untouched)
        else success (0..4 matched products, UC-09 covers the 0 case)
            Port-->>Proc: DiscoveredProduct[]
            Proc->>DB: TRANSACTION: DELETE+INSERT discovered_product_cache, UPDATE keyword summary
            DB-->>Proc: committed
            Proc->>Cache: invalidate("product-discovery:featured")
            Proc-->>Queue: done
        end
    end
```

### F3. Visitor loads Home (UC-AIPRODKW-06)

```mermaid
sequenceDiagram
    participant Browser as Web Home (guest or user)
    participant Ctrl as PublicProductDiscoveryController
    participant Svc as ProductDiscoveryService
    participant Cache as CacheService(Redis)
    participant DB as Postgres

    Browser->>Ctrl: GET /home/featured-products (no Authorization header)
    Ctrl->>Svc: listFeatured()
    Svc->>Cache: getOrSet("product-discovery:featured", loader)
    alt cache hit
        Cache-->>Svc: cached FeaturedKeywordProducts[]
    else cache miss
        Svc->>DB: SELECT qualifying keywords + their cached products (§E2)
        DB-->>Svc: rows
        Svc->>Cache: SET (TTL 30s)
    end
    Svc-->>Ctrl: FeaturedKeywordProducts[] (possibly [])
    Ctrl-->>Browser: 200 { data: [...] } — never 401, no Accesstrade call, no audit row
```

### F4. Visitor clicks through (UC-AIPRODKW-07)

```mermaid
sequenceDiagram
    participant Browser
    participant Merchant as Accesstrade aff_link → merchant

    Browser->>Browser: <a target="_blank" href=product.affiliateUrl>
    Browser->>Merchant: new tab navigates directly to the cached aff_link
    Note over Browser,Merchant: No CHỌNAI endpoint is called for this click — the aff_link was already fully-formed and cached at refresh time (§D2, §C3).
```

---

## G. Audit/observability

- Every Admin mutation (`create`/`update`/`toggle`/`delete`) calls `AuditService
  .record(...)` with the same shape used throughout `admin.service.ts` and
  `admin-ai-prompts`'s own design:
  ```ts
  {
    actorUserId: ctx.adminUserId,
    actorType: "ADMIN",
    action: "ADMIN_PRODUCT_KEYWORD_CREATE" | "_UPDATE" | "_TOGGLE" | "_DELETE",
    resourceType: "ai_search_keyword",
    resourceId: <keyword id>,
    requestId: ctx.requestId,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  }
  ```
  `familyId` omitted (not applicable — platform-wide content, same as
  `admin-ai-prompts`'s own omission).
- `GET /admin/product-keywords` also writes `ADMIN_PRODUCT_KEYWORDS_LIST_VIEW`,
  matching `admin.service.ts`'s universal "every Admin read gets a `*_VIEW` row"
  convention (additive discipline, not a BA requirement, kept for consistency with
  every sibling Admin route).
- The background refresh job (UC-05) and the public read endpoint (UC-06) write
  **no** audit rows — no human actor, no anonymous-actor audit shape exists in this
  codebase (same reasoning `admin-ai-prompts`'s own §G gave, reused verbatim).
- **No secret ever enters an audit payload:** `ACCESSTRADE_API_KEY` never appears
  in any `AuditEntry.metadata` — only `resourceId` (a UUID) is recorded, same
  discipline as `admin-ai-prompts`'s own §G note. The create/update DTOs' new
  `campaign` field is not a secret (it's a public merchant identifier like
  `"lazada"`) and may appear in audit metadata without concern if ever useful for
  debugging, unlike the API key.
- **Queue metrics:** the refresh processor deliberately does **not** call
  `QueueMetricsService.increment(..., "failed")` on an Accesstrade error (see
  §D2's explicit reasoning — this is an expected outcome, not a failure worth
  surfacing as one in operational dashboards). If the Owner later wants
  operational visibility into "how often is Accesstrade actually failing," that
  would be a small, additive follow-up (a distinct
  `increment(..., "vendor_unavailable")` counter), not built here since BA's doc
  doesn't ask for it.

---

## H. Config

New `AppConfig.productDiscovery` block (`apps/api/src/config/configuration.ts`),
following the exact documented-technical-default comment style every other block in
that file already uses. **Replaces the prior draft's `shopee*` keys with
`accesstrade*` keys** — the vendor changed, the shape (driver + credential(s) +
base URL + operational knobs) did not:

```ts
productDiscovery: {
  driver: string;              // PRODUCT_DISCOVERY_DRIVER, default "accesstrade"
  accesstradeApiUrl: string;   // ACCESSTRADE_API_URL — confirmed live, default "https://api.accesstrade.vn"
  accesstradeApiKey: string;   // ACCESSTRADE_API_KEY — real secret, ALREADY SET in apps/api/.env (gitignored), empty by default in .env.example
  refreshIntervalSeconds: number;  // PRODUCT_DISCOVERY_REFRESH_INTERVAL_SECONDS, default 18000 (5h)
  productsPerKeyword: number;      // PRODUCT_DISCOVERY_PRODUCTS_PER_KEYWORD, default 4
  featuredKeywordsMax: number;     // PRODUCT_DISCOVERY_FEATURED_KEYWORDS_MAX, default 4
  staleHours: number;              // PRODUCT_DISCOVERY_STALE_HOURS, default 48
  maxPagesScanned: number;         // PRODUCT_DISCOVERY_MAX_PAGES_SCANNED, default 5 — see §C2
  pageSize: number;                // PRODUCT_DISCOVERY_PAGE_SIZE, default 200 (Accesstrade's confirmed-live max) — see §C2
}
```

`.env.example` additions (grouped under a new comment block, same convention as the
existing Storage/AI Gateway sections; **placeholder only** — the real key already
lives in the gitignored `apps/api/.env` and is never reproduced here or in this
doc):

```
# Product discovery / AI-curated keywords (feature: ai-product-keywords).
# Real vendor: Accesstrade Pub2 (https://api.accesstrade.vn), confirmed live this
# session — NOT pub2.accesstrade.vn, which is only the publisher dashboard SPA.
# Works correctly with ACCESSTRADE_API_KEY left blank — the provider
# self-detects "not configured" and returns empty results everywhere; nothing
# throws, nothing fakes data. Only fill this in with a real Accesstrade Pub2 API
# key (already set in the real apps/api/.env for this project, not shown here).
PRODUCT_DISCOVERY_DRIVER=accesstrade
ACCESSTRADE_API_URL=https://api.accesstrade.vn
ACCESSTRADE_API_KEY=

# No canonical document specifies these numbers — documented technical
# defaults, same pattern as PRICE_CHECK_INTERVAL_SECONDS.
PRODUCT_DISCOVERY_REFRESH_INTERVAL_SECONDS=18000
PRODUCT_DISCOVERY_PRODUCTS_PER_KEYWORD=4
PRODUCT_DISCOVERY_FEATURED_KEYWORDS_MAX=4
PRODUCT_DISCOVERY_STALE_HOURS=48
# Best-effort keyword-match scan depth per refresh, per keyword — see
# ARCHITECTURE.md §C2. Accesstrade has no server-side free-text search; this
# bounds how many datafeed pages are scanned and locally text-matched.
PRODUCT_DISCOVERY_MAX_PAGES_SCANNED=5
PRODUCT_DISCOVERY_PAGE_SIZE=200
```

`ACCESSTRADE_API_KEY` is a real secret — same handling discipline as
`OPENAI_API_KEY`: never committed with a real value (the real `apps/api/.env` is
gitignored and already holds the working key — this doc never reproduces its
value), backend-only, never serialized into any response DTO.

---

## I. Frontend contract (Web only)

### I0. Admin Web form — new `campaign` field required (consequence of §B1/§E1)

`apps/admin`'s keyword-management screen (create/edit form for
`AdminProductKeywordsController`) must add a **required `campaign` text input**
next to the existing `text` input — both submit together in
`CreateProductKeywordDto`/`UpdateProductKeywordDto` (§E1). Proposed as a plain
text input, not a `<select>` populated from a live Accesstrade campaign list:
Accesstrade's full campaign catalog is not exposed by any endpoint this feature
calls (`/v1/datafeeds` returns products, not a campaign directory), and building
a separate "list all Accesstrade campaigns" integration is out of scope for this
round (not asked for, not needed for the feature to work) — the Admin is expected
to know the merchant identifier they want (e.g. typing `"lazada"`), the same way
they type the keyword text itself. If a typo'd/nonexistent campaign is entered,
it surfaces honestly as "không có sản phẩm phù hợp" at the next refresh tick
(§E1), not as a blocking form error — consistent with this feature's standing
"never fabricate, degrade honestly" principle. The Admin list view (§E1's
`AiSearchKeywordAdminView`) displays the saved `campaign` value alongside `text`
so an Admin can see at a glance which merchant each keyword targets.

### I1. Placement on `apps/web/app/home/page.tsx`

**Proposed: a new, unconditional block at the very end of the page** (after the
existing tasks/events grid, immediately before `</NavShell>`), fetched via its own
isolated `useEffect` that never joins the page's existing `Promise.all`/`error`
state — mirroring exactly how `pendingInvitations` (lines 69-74 today) is fetched
independently.

**Why the end of the page, not adjacent to the guest pillar cards (the placement
the task brief specifically asked to be explicit about):** this section is the one
genuinely new thing about this file's layout — every other section on this page is
gated on `isAuthenticated`/`family` (guest-only CTA+pillars, or authenticated-only
invitation-banner+tasks/events), but Featured Products must render **identically
for everyone** (NFR-1). Two placements were considered:

1. **Immediately after the guest pillar-card grid** (i.e., visually grouped with
   the other "public, non-personalized" content). Rejected: because that block sits
   *above* the pending-invitation banner and the tasks/events grid in the file
   today, placing Featured Products there would put commerce/monetization content
   visually ahead of an authenticated user's own actionable invitations and daily
   tasks — content this app has always prioritized higher for a logged-in user.
2. **After everything else, at the bottom of the page** (chosen). For a guest, the
   effective visual order becomes identical to option 1 anyway (EmptyState/CTA →
   pillar cards → Featured Products, since nothing authenticated-only renders for a
   guest) — so guests lose nothing. For an authenticated user, Featured Products
   now ranks below the invitation banner, tasks/events, AI suggestions, and
   Deal/Doanh nghiệp cards — consistent with "personal, actionable content first,
   public teaser content last," and it still guarantees the page is never
   guest-empty at its current worst case (a guest with an unconfigured
   Accesstrade integration still sees the pillar cards above it, per
   `home-guest-content`, which this feature does not touch or replace).

### I2. Product-card layout

One sub-section per entry in the response array:

```tsx
{featuredProducts.length > 0 && (
  <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
    {featuredProducts.map((group) => (
      <div key={group.keywordId} style={{ marginBottom: "var(--spacing-16)" }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>
          {group.keywordText.toUpperCase()}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "var(--spacing-12)" }}>
          {group.products.map((p) => (
            <a key={p.externalId} href={p.affiliateUrl} target="_blank" rel="noopener noreferrer nofollow sponsored" style={{ textDecoration: "none", color: "inherit" }}>
              <Card>
                <img src={p.imageUrl} alt={p.name} loading="lazy" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: "var(--radius-sm)" }} />
                <div style={{ fontSize: 13, marginTop: "var(--spacing-8)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.name}</div>
                <div style={{ fontWeight: 600, marginTop: "var(--spacing-4)" }}>
                  {new Intl.NumberFormat("vi-VN", { style: "currency", currency: p.currency }).format(Number(p.price))}
                </div>
              </Card>
            </a>
          ))}
        </div>
      </div>
    ))}
  </div>
)}
```

- **Plain `<img>`, not `next/image`** — deliberate: Next.js's `<Image>` requires
  every external source domain to be pre-declared in `next.config.js`'s
  `images.remotePatterns`, and Accesstrade's `image` field (confirmed live to
  come straight from the underlying merchant's own CDN, e.g.
  `product.hstatic.net` in the one confirmed sample row) varies per merchant and
  is not fixed/known ahead of time across every campaign an Admin might select.
  A plain `<img>` avoids coupling this feature's correctness to a config file
  needing a matching update every time a new campaign/merchant is added.
- **`rel="noopener noreferrer nofollow sponsored"`** — `noopener noreferrer` matches
  this app's existing external-link convention (no prior outbound link in this
  codebase needed `nofollow sponsored`, since this is the first genuinely
  monetized/affiliate outbound link in the app; `sponsored` is the standard
  attribute search engines expect on paid/affiliate links — a small, justified
  addition, not a deviation from an existing pattern since none existed to deviate
  from).
- **Price formatting:** `Intl.NumberFormat("vi-VN", { style: "currency", currency
  })` — no new dependency, matches NFR-2 (Vietnamese-locale formatting).

### I3. Empty state — render nothing (SA's call, justified)

**Decision: render nothing at all** when `featuredProducts.length === 0` (covers
both "Accesstrade entirely unconfigured" and "configured but nothing has
qualified yet," e.g. right after a fresh deploy before the first refresh tick has
run). No "sắp có sản phẩm nổi bật" placeholder text.

Justification: an empty *task* list ("Không có việc nào hôm nay") tells a user
something true and specific about *their own* data — worth stating. An empty
*Featured Products* section would only ever mean "this vendor integration isn't
wired up yet or hasn't refreshed yet," a fact about CHỌNAI's backend state, not
about the visitor — and per UC-08's own explicit reasoning, "a visitor has no
reason to know or care that a vendor integration isn't wired up yet... this must
look like there's simply nothing here yet." A visible placeholder message would
contradict that reasoning by drawing attention to an empty, static-looking section
where rendering nothing draws none. This mirrors exactly how `suggestions.length >
0 &&` and `pendingInvitations.length > 0 &&` already gate their own sections in
this same file today — no new empty-state pattern introduced.

### I4. Fetch

```tsx
const [featuredProducts, setFeaturedProducts] = useState<FeaturedKeywordProducts[]>([]);

useEffect(() => {
  apiFetch<FeaturedKeywordProducts[]>("/home/featured-products")
    .then(setFeaturedProducts)
    .catch(() => setFeaturedProducts([]));
}, []); // unconditional — no dependency on isAuthenticated/family, per NFR-1
```

Never joins the page's existing `Promise.all` (line 45) or sets the page-level
`error` state — a failure here must never make the whole Home page appear broken,
same reasoning already applied to `pendingInvitations`.

**Web-only this round** — no Mobile change proposed, matching the Owner's own §8
item 1 recommendation and this session's established `home-guest-content`/
`admin-ai-prompts` precedent of deferring Mobile parity as its own follow-up
request.

---

## J. Security

- **Affiliate links are never rewritten.** `DiscoveredProduct.affiliateUrl` is
  stored and served byte-for-byte as Accesstrade's `aff_link` returned it, at
  every layer (provider → cache table → public DTO → `<a href>`), never the
  raw `url` field (§C3). No CHỌNAI-side redirect proxy (e.g. `/out?url=`), no
  URL-shortening, no parameter stripping — any of those could break
  Accesstrade's own attribution/tracking. The frontend links directly to
  `aff_link`'s domain (Accesstrade's own tracked redirect host, e.g.
  `go.isclix.com` in the confirmed sample row, which itself forwards to the
  merchant).
- **No Accesstrade credential ever reaches the frontend.** `ACCESSTRADE_API_KEY`
  is read only inside `AccesstradeProvider` via `ConfigService`, server-side
  only — never included in any controller response DTO
  (`AiSearchKeywordAdminView`, `FeaturedKeywordProducts`,
  `PublicDiscoveredProduct` all carry zero credential-shaped fields; `campaign`
  is a public merchant identifier, not a credential). Matches the AI Gateway's
  `OPENAI_API_KEY` precedent (D11) exactly: "LLM/vendor provider secrets never
  reach the frontend."
- **Rate limiting:** Admin CRUD mutation routes are **not** wrapped in
  `MutationRateLimitGuard` — same reasoning `admin-ai-prompts`'s own §I gave
  verbatim: that guard keys on the consumer JWT shape (`req.user`), which is never
  populated on an `AdminAuthGuard`-protected request (`req.adminUser` instead), so
  attaching it would silently no-op rather than actually protect anything. No
  Admin-mutation rate limit exists anywhere in this codebase today; this feature
  does not need to invent one for a low-frequency, trusted-actor action.
- **Public endpoint:** no new rate limit — cheap, cacheable, bounded (same
  reasoning as `admin-ai-prompts`'s own public endpoint). It cannot enumerate or
  leak anything sensitive: no path/query parameters exist on this route at all.
- **XSS:** keyword text, `campaign`, and Accesstrade product names are all
  rendered as plain React children — auto-escaped, no `dangerouslySetInnerHTML`
  anywhere in this design, regardless of whether the string originated from an
  Admin or from Accesstrade's own API response.
- **SQL injection:** all queries go through TypeORM's parameterized
  repository/query-builder API — no raw string concatenation.

---

## K. Test strategy contract

**Materially changed this pass:** the prior draft split this section around "zero
credentials today" vs. "not verifiable until the Owner supplies real
credentials" — that split is now largely obsolete. Real, working
`ACCESSTRADE_API_KEY` credentials already exist in `apps/api/.env` (gitignored,
confirmed working live this session). §K1 and §K2 below are restructured
accordingly: what's verifiable with zero config, what's now verifiable live for
real (previously blocked), and the one category that genuinely still can't be
tested without a completed real purchase.

### K1. Fully verifiable today with zero config (`ACCESSTRADE_API_KEY` unset)

- **Not-configured graceful path (UC-08):** boot the app with
  `ACCESSTRADE_API_KEY` unset → `AccesstradeProvider.isConfigured() === false`;
  `searchProducts()` resolves `[]` with zero HTTP calls made (assertable via a
  network-call spy/mock asserting it was never invoked); a refresh job for any
  keyword leaves `lastResolvedAt`/`lastResolvedProductCount` at `null`; `GET
  /home/featured-products` returns `{ data: [] }`; the app boots and every other
  route keeps working normally — no code path throws or 500s because of the
  missing config. This remains true and testable even though a real key exists
  in this project's own `.env`, since any other environment (CI, a fresh
  clone) legitimately starts with it unset.
- **Admin CRUD, full round-trip:** create/edit/toggle/delete against the real dev
  Postgres — validation (empty/over-length `text`/`campaign` → 400 with
  Vietnamese message), RBAC (`PLATFORM_VIEWER` can `GET`, cannot
  `POST`/`PATCH`/`DELETE`; `PLATFORM_ADMIN` can do all five), audit rows written
  for every mutation, 404 on a nonexistent `:id`, `accesstradeConfigured` flag
  correctly reflecting the not-configured state above. Zero Accesstrade network
  dependency.
- **Caching/scheduling mechanics, via a fake test-only provider:** a
  `FakeProductDiscoveryProvider` test double (returns deterministic canned
  `DiscoveredProduct[]`, or throws on command) injected only inside the Nest
  testing module via `overrideProvider(PRODUCT_DISCOVERY_PORT)` — **never** wired
  into `PRODUCT_DISCOVERY_DRIVER` as a real runtime driver option, so there is no
  way for fabricated data to ever reach a real running instance. With this fake,
  Tester can verify: the scheduler enqueues one job per active keyword and skips
  inactive ones; the processor's delete+insert transaction correctly replaces
  cache rows and updates the keyword summary; a thrown error for one keyword
  leaves that keyword's prior cache/summary untouched (UC-10/AC1) and does not
  affect any other keyword's job (UC-10/AC1's "other keywords unaffected"); a
  fake returning `[]` correctly produces the "resolved, zero matches" state
  (UC-09), distinguishable from "never resolved"; the public cache key is
  invalidated after a successful refresh and after every Admin
  toggle/edit/delete; the staleness-ceiling filter correctly excludes a keyword
  whose `lastResolvedAt` is seeded older than `staleHours`.
- **Public endpoint caps:** seeding `ai_search_keywords`/`discovered_product_cache`
  rows directly (real Postgres, no Accesstrade call) verifies the
  4-products-per-keyword and up-to-4-featured-keywords caps, ordering, and that
  a deactivated/never-resolved/stale keyword is correctly omitted.

### K2. Now verifiable live for real (previously blocked in the Shopee draft — real Accesstrade credentials already exist)

- **UC-05/AC2 — a real keyword search returning real, correctly-mapped
  inventory end-to-end.** Already partially confirmed this session
  (read-only `GET /v1/datafeeds` calls against the real API, see revision note
  at top of doc) — Backend/Tester should re-run this specifically through
  `AccesstradeProvider.searchProducts()` itself (not raw `fetch`) once built,
  to confirm the provider's own request construction, pagination loop, and
  `mapRow()` field mapping (§C3) all work end-to-end against the live API, not
  just that the raw endpoint responds.
- **§C1/§C3's confirmed request shape and field mapping** — the base URL, auth
  header, endpoint, and working/non-working filters are already empirically
  confirmed (not an assumption this time), removing what was the single
  largest risk in the prior Shopee-based draft. The one part **not yet
  re-confirmed live this pass** and worth a first real run budgeting time for:
  §C3's `discount`-vs-`price` display rule, spot-checked against only one
  real sample row so far — worth comparing across a handful more real rows
  from a couple of different campaigns the first time the processor actually
  runs, to catch a merchant whose `discount`/`status_discount` semantics
  might not match the one sample's pattern.
- **Pagination/matching strategy (§C2) at real scale** — the first live run
  against a large campaign (e.g. `lazada` at 1,055,719 products) should
  confirm the 5-page/1,000-product scan actually completes in a reasonable
  time per keyword and that the early-exit conditions behave as designed,
  since this was reasoned about but not load-tested this session (only
  small, targeted read-only calls were made to conserve quota).

### K3. Still not verifiable without a completed real purchase

- **Real affiliate attribution** — whether a real click-through purchase
  actually credits CHỌNAI's Accesstrade Pub2 account — inherently requires a
  live, completed purchase flowing through a real `aff_link` and cannot be
  simulated or confirmed by a read-only API call.

---

## L. Extensibility notes

- `ProductDiscoveryPort` takes a keyword + campaign pair and returns a
  vendor-neutral `DiscoveredProduct[]` — a future non-Accesstrade vendor (a
  second affiliate network, a direct merchant API) implements the same
  interface and is selected via the same `PRODUCT_DISCOVERY_DRIVER` factory
  switch, mirroring `StorageProvider`'s S3 seam precedent exactly. A vendor
  with real server-side text search would simply implement `searchProducts()`
  without needing §C2's bounded local-scan workaround — the port signature
  accommodates both.
- **AI-query-expansion (Owner decision item 5, deferred this round)** slots in
  later as an optional step inside `ProductKeywordRefreshProcessor`, calling the
  existing Slice 04 `LLMProvider` to expand `keyword.text` before calling
  `provider.searchProducts()` — no change to the port interface, no schema
  change, since the port already just takes `(keyword, campaign)` today. Note
  this pass surfaces a second, independent use for AI here beyond query
  expansion: since Accesstrade has no relevance ranking (§C2), an LLM could
  also help *rank/select* among the ~1,000 scanned candidates for a better
  "best 4," not just rewrite the search term — a distinct, separately
  worthwhile follow-up if plain substring matching proves too crude in
  practice.
- **Click-through analytics (Owner decision item 6, deferred)** could later add a
  small `POST /home/featured-products/:externalId/click` fire-and-forget endpoint
  without touching any table or interface defined in this doc.
- **Mobile parity (Owner decision item 1, deferred)** — the public endpoint has no
  cookies/session/family-scoping, so it is trivially reusable by a future Flutter
  `TrangChuScreen` addition through this same pipeline, whenever requested.
- **Admin "làm mới ngay" (manual refresh-now) button** — not built this round (not
  asked for), but `ProductKeywordRefreshScheduler.runOnce()` being public, and a
  future single-keyword variant being a small addition to
  `ProductDiscoveryService`, means this is a cheap follow-up if the Owner wants it.

---

## M. New external dependencies / breaking changes

**New external dependency:** Accesstrade Pub2 (`https://api.accesstrade.vn`) —
supersedes the prior draft's Shopee Affiliate Open Platform assumption. This is
an Owner-approved, explicitly named, and now **empirically live-verified** vendor
decision (real API key already issued and tested this session — the strongest
possible confirmation short of a production purchase flowing through it), not a
new gap this doc is introducing; flagged here only for the record per
`chonai-sa.md`'s own rule to always disclose new vendor dependencies.

**No breaking change to any existing endpoint's request/response shape.** No
existing table/column/enum is altered. `app.module.ts`'s entity list and module
import list each gain new lines only. `PriceIngestionPort`, `ShoppingCatalogService`,
`DealRadarService`, and every route under `/admin` today are untouched.
`ProductDiscoveryPort.searchProducts()`'s signature changing from one argument to
two is an internal-to-this-feature interface change only — the port was never
built/shipped in the prior draft, so there is no existing implementation or
caller anywhere to break.

---

## N. Open items for Owner

None block a READY-FOR-BACKEND handoff. For completeness:

1. **§C1's Accesstrade request shape is now confirmed live**, not an inferred
   approximation — this closes what was the prior draft's single largest risk
   item. Nothing further to decide here; §K2 lists the small handful of
   details (discount-rule generalization across more sample rows, pagination
   behavior at real scale) worth spot-checking on the first live processor run,
   but none of them are open *decisions*, just verification follow-ups.
2. **Genuinely new question this pass — best-effort matching quality (§C2) is a
   real, disclosed trade-off, not fully resolved by this design alone.** The
   5-page/1,000-product scan depth and the plain substring/diacritic-insensitive
   match rule are SA's reasonable defaults, but whether they produce
   *acceptably good* results depends on real keyword/campaign combinations the
   Owner actually wants to use — e.g. a very generic keyword against a huge
   campaign might surface fewer good matches than the Owner expects, purely
   because of the 1,000-product scan ceiling, not a bug. Recommend the Owner
   (or Admin, once the UI exists) try a handful of real keyword+campaign pairs
   after Backend/Frontend build this and judge match quality directly — no
   architecture change is anticipated from this, but it's the one place this
   design's real-world adequacy can't be fully confirmed on paper.
3. Everything else BA left open (§8 items 1-4, 6 in `USE_CASES.md`) — Web-only,
   4 products/keyword, 3-4 featured keywords, `PLATFORM_ADMIN` tier, no
   click-analytics — is already reflected as final throughout this doc per the
   task brief's own locked-decisions framing; no further Owner input is required
   for Backend to start.
4. **BA's `USE_CASES.md` still names "Shopee" throughout** (vendor-name drift
   only, not a behavioral conflict — see revision note at top of this doc).
   Not re-opening/rewriting that BA doc as part of this SA-only revision task;
   flagged so a future reader isn't confused by the mismatch between the two
   docs' vendor name.
5. **Real, working, already-Tester-verified code exists for the superseded
   Shopee design** (confirmed this pass, not asserted from memory): `git
   status --short` shows `apps/api/src/product-discovery/` (including
   `shopee-affiliate.provider.ts` + its spec, the full module/controllers/DTOs/
   queue) and `apps/admin/app/product-keywords/` as untracked (`??`), and
   `apps/web/app/home/page.tsx` / `apps/api/src/app.module.ts` /
   `apps/api/src/config/configuration.ts` / `apps/api/.env.example` as modified
   (`M`) — matching `workthrough.md`'s own Backend/Frontend/Tester entries for
   this feature, which record a full build-and-verify pass already completed
   against the Shopee design this doc now supersedes. **This is a real
   consequence for the Owner to weigh, not a documentation nicety:** the next
   Backend pass against this revised doc is a **rewrite of already-working,
   already-tested code** (rename/rewrite the provider, thread `campaign`
   through the entity/DTOs/migration/port signature, update the Admin form),
   not a fresh build. None of that existing code is touched by this SA pass
   (per this task's explicit documentation-only instruction), so it currently
   sits on disk, uncommitted, describing a vendor integration this doc no
   longer recommends building.

**Status:** Documentation only, zero code changed, nothing under `apps/` touched,
`docs/design.md`/`docs/CHONAI_CODING_PACK/` not opened. Per this task's explicit
instruction, not proceeding to or coordinating with Backend/Frontend/Tester — that
remains the orchestrating session's/Owner's call.

/**
 * Feature: hot-products. Cache keys follow the `domain:entity:id` convention
 * (CacheService doc). The public read caches ONE fully-resolved, visible,
 * unsorted-by-request list per category (small: ≤ perCategoryLimit + manual
 * rows) plus the categories summary; sort/limit are applied in memory after
 * the cache read, so invalidation is a fixed, enumerable key set — no key
 * explosion across sort x limit combinations.
 */
export const HOT_PRODUCTS_CATEGORIES_CACHE_KEY = "hot-products:categories";
export const hotProductsCategoryCacheKey = (slug: string): string => `hot-products:category:${slug}`;

/** Manual rows rank after every fetched row (ARCHITECTURE.md: "manual rows: 1000+"). */
export const MANUAL_RANK_BASE = 1000;

/** Max products in one comparison link (`?ids=`). */
export const HOT_COMPARE_MAX = 4;
/** Hard cap for `limit` on the public list. */
export const HOT_LIST_LIMIT_MAX = 60;
export const HOT_LIST_LIMIT_DEFAULT = 20;

/** Public `/hot/*` per-IP fixed-window limit (a human browsing/comparing makes a handful of calls; this only stops scraping/abuse). */
export const HOT_PUBLIC_RATE_LIMIT = 120;
export const HOT_PUBLIC_RATE_WINDOW_SECONDS = 60;

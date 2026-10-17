"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, ApiClientError } from "../../lib/api";
import { isSafeHttpUrl } from "../../lib/url";
import { ProductCard } from "../../components/ProductCard";
import { ComparisonGrid } from "../../components/ComparisonTable";
import { Button, Card, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Feature: hot-products (ARCHITECTURE.md "Web"). Public showcase of the most
 * bought products per category + 2-4 product comparison.
 *
 * GUEST-SAFE BY CONSTRUCTION: this page only ever calls the two public,
 * unauthenticated `/hot/*` endpoints through `apiFetch`. It deliberately does
 * NOT use `useCurrentFamily` (or any authed endpoint) — an authed call from a
 * guest would trip apiFetch's 401 interceptor and hard-redirect to login.
 * `NavShell` is fine: it only reads localStorage.
 *
 * Owner-requested deviation from canonical (User Web Shopping browse was
 * DEFERRED) — see ARCHITECTURE.md "Origin & Owner decisions".
 *
 * State model: `category` + `compareIds` are React state (so rapid clicks
 * never race a router round-trip) and are MIRRORED into the URL
 * (`/hot?category=..&compare=id1,id2`) with `router.replace`, so a
 * link is shareable and survives reload. On load, compare ids are fetched
 * via `?ids=` (they may belong to a different category than the active tab).
 */

const MAX_COMPARE = 4;
const GRID_LIMIT = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface HotCategory {
  slug: string;
  label: string;
  count: number;
}

/** Mirrors the public `GET /hot/products` item (ARCHITECTURE.md). Every number may be null — render nothing for nulls, never invent. */
interface HotProduct {
  id: string;
  name: string;
  brand: string | null;
  imageUrl: string;
  price: number;
  listPrice: number | null;
  discountPercent: number | null;
  rating: number | null;
  reviewCount: number | null;
  soldCount: number | null;
  sellerName: string | null;
  source: string;
  sourceLabel: string | null;
  categorySlug: string;
  url: string;
  linkType: "affiliate" | "direct";
}

type SortKey = "hot" | "discount" | "price_asc" | "price_desc";
const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "hot", label: "Hot nhất" },
  { value: "discount", label: "Giảm giá nhiều" },
  { value: "price_asc", label: "Giá thấp → cao" },
  { value: "price_desc", label: "Giá cao → thấp" },
];

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function formatPrice(value: number): string {
  return vnd.format(value);
}

/** "Đã bán 6,2k" for >= 1000 (truncated, never rounded up), plain number below; nothing for null/0. */
function formatSoldShort(sold: number | null): string | undefined {
  if (typeof sold !== "number" || !(sold > 0)) return undefined;
  if (sold >= 1000) return `Đã bán ${(Math.floor(sold / 100) / 10).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}k`;
  return `Đã bán ${sold.toLocaleString("vi-VN")}`;
}

function parseCompareIds(raw: string | null): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (UUID_RE.test(id) && !out.includes(id)) out.push(id);
  }
  return out.slice(0, MAX_COMPARE);
}

function buildQuery(category: string | null, compareIds: string[]): string {
  const parts: string[] = [];
  if (category) parts.push(`category=${encodeURIComponent(category)}`);
  if (compareIds.length > 0) parts.push(`compare=${compareIds.join(",")}`);
  return parts.join("&");
}

function normalizeQuery(qs: string): string {
  return new URLSearchParams(qs).toString();
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

function safeProducts(list: HotProduct[]): HotProduct[] {
  return list.filter((p) => isSafeHttpUrl(p.url));
}

const chipStyle = (active: boolean): React.CSSProperties => ({
  minHeight: "var(--touch-target-min)",
  padding: "0 var(--spacing-16)",
  borderRadius: "var(--radius-pill)",
  border: `1px solid ${active ? "var(--color-action-primary)" : "var(--color-border-default)"}`,
  background: active ? "var(--color-action-primary)" : "var(--color-background-surface)",
  color: active ? "var(--color-text-inverse)" : "var(--color-text-primary)",
  fontSize: "var(--font-size-body)",
  fontWeight: active ? 600 : 500,
  cursor: "pointer",
});

function HotContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();

  const [category, setCategory] = useState<string | null>(() => searchParams.get("category"));
  const [compareIds, setCompareIds] = useState<string[]>(() => parseCompareIds(searchParams.get("compare")));
  const [compareOpen, setCompareOpen] = useState<boolean>(() => parseCompareIds(searchParams.get("compare")).length >= 2);
  const [sort, setSort] = useState<SortKey>("hot");

  const [categories, setCategories] = useState<HotCategory[] | null>(null);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoriesReload, setCategoriesReload] = useState(0);

  const [products, setProducts] = useState<HotProduct[] | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productsReload, setProductsReload] = useState(0);

  /** Every product the user ever selected or loaded via `?ids=` — compare columns read from here, so they survive switching category tabs. */
  const [cache, setCache] = useState<Record<string, HotProduct>>({});
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareReload, setCompareReload] = useState(0);
  const requestedIds = useRef<Set<string>>(new Set());

  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Queries we pushed with router.replace and have not seen echoed back through `useSearchParams` yet (rapid clicks can queue several). */
  const pendingWrites = useRef<Set<string>>(new Set());
  const firstSync = useRef(true);
  /** The query the URL is (or is about to be) showing; stops redundant router.replace calls. */
  const intendedQuery = useRef<string>(normalizeQuery(queryString));
  const compareSectionRef = useRef<HTMLDivElement | null>(null);
  const scrollToCompare = useRef(false);

  // External URL change (e.g. clicking the nav link back to bare `/hot`) -> re-init state from it.
  useEffect(() => {
    const normalized = normalizeQuery(queryString);
    if (firstSync.current) {
      firstSync.current = false;
      return;
    }
    if (pendingWrites.current.delete(normalized)) return;
    intendedQuery.current = normalized;
    const ids = parseCompareIds(searchParams.get("compare"));
    setCategory(searchParams.get("category"));
    setCompareIds(ids);
    setCompareOpen(ids.length >= 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryString]);

  // Categories (public).
  useEffect(() => {
    let cancelled = false;
    setCategoriesError(null);
    apiFetch<HotCategory[]>("/hot/categories")
      .then((c) => {
        if (!cancelled) setCategories(c);
      })
      .catch((err) => {
        if (!cancelled) setCategoriesError(errorMessage(err, "Không tải được danh mục"));
      });
    return () => {
      cancelled = true;
    };
  }, [categoriesReload]);

  // Active tab defaults to the first category; an unknown slug in the URL falls back to it too.
  useEffect(() => {
    if (!categories || categories.length === 0) return;
    if (!category || !categories.some((c) => c.slug === category)) setCategory(categories[0].slug);
  }, [categories, category]);

  // Products of the active category + sort (public).
  useEffect(() => {
    if (!category || !categories?.some((c) => c.slug === category)) return;
    let cancelled = false;
    setProducts(null);
    setProductsError(null);
    apiFetch<HotProduct[]>(`/hot/products?category=${encodeURIComponent(category)}&sort=${sort}&limit=${GRID_LIMIT}`)
      .then((list) => {
        if (!cancelled) setProducts(safeProducts(list));
      })
      .catch((err) => {
        if (!cancelled) setProductsError(errorMessage(err, "Không tải được sản phẩm"));
      });
    return () => {
      cancelled = true;
    };
  }, [category, sort, categories, productsReload]);

  // Mirror category + selection into the URL (router.replace: no history spam; keeps Next's own searchParams in sync so re-clicking the nav link resets the page).
  useEffect(() => {
    if (!category || !categories) return;
    const qs = buildQuery(category, compareIds);
    const normalized = normalizeQuery(qs);
    if (normalized === intendedQuery.current) return;
    intendedQuery.current = normalized;
    pendingWrites.current.add(normalized);
    router.replace(`/hot?${qs}`, { scroll: false });
  }, [category, categories, compareIds, router]);

  // Load selected products we do not have yet (shared link / reload) via `?ids=`.
  useEffect(() => {
    const missing = compareIds.filter((id) => !cache[id] && !requestedIds.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => requestedIds.current.add(id));
    setCompareError(null);
    apiFetch<HotProduct[]>(`/hot/products?ids=${missing.join(",")}`)
      .then((list) => {
        const safe = safeProducts(list);
        setCache((prev) => {
          const next = { ...prev };
          safe.forEach((p) => {
            next[p.id] = p;
          });
          return next;
        });
        // Ids that no longer exist / are hidden: drop them from the selection.
        const returned = new Set(safe.map((p) => p.id));
        const gone = missing.filter((id) => !returned.has(id));
        if (gone.length > 0) setCompareIds((cur) => cur.filter((id) => !gone.includes(id)));
      })
      .catch((err) => {
        missing.forEach((id) => requestedIds.current.delete(id));
        setCompareError(errorMessage(err, "Không tải được sản phẩm đã chọn"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareIds, compareReload]);

  // Comparison needs >= 2; closing it automatically when the selection shrinks below that.
  useEffect(() => {
    if (compareIds.length < 2) setCompareOpen(false);
  }, [compareIds]);

  useEffect(() => {
    if (compareOpen && scrollToCompare.current) {
      scrollToCompare.current = false;
      compareSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [compareOpen]);

  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    []
  );

  const showHint = useCallback((message: string) => {
    setHint(message);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 4000);
  }, []);

  function toggleCompare(p: HotProduct) {
    if (compareIds.includes(p.id)) {
      setCompareIds(compareIds.filter((id) => id !== p.id));
      setHint(null);
      return;
    }
    if (compareIds.length >= MAX_COMPARE) {
      showHint(`Chỉ so sánh tối đa ${MAX_COMPARE} sản phẩm. Hãy bỏ bớt một sản phẩm để chọn thêm.`);
      return;
    }
    setCache((prev) => ({ ...prev, [p.id]: p }));
    setCompareIds([...compareIds, p.id]);
  }

  function clearCompare() {
    setCompareIds([]);
    setCompareOpen(false);
    setHint(null);
  }

  function openCompare() {
    scrollToCompare.current = true;
    setCompareOpen(true);
  }

  const compareProducts = useMemo(() => compareIds.map((id) => cache[id]).filter((p): p is HotProduct => Boolean(p)), [compareIds, cache]);
  const lowestPriceIds = useMemo(() => {
    const prices = compareProducts.map((p) => p.price).filter((n) => Number.isFinite(n));
    if (prices.length === 0) return [];
    const min = Math.min(...prices);
    return compareProducts.filter((p) => p.price === min).map((p) => p.id);
  }, [compareProducts]);

  const showTable = compareOpen && compareProducts.length >= 2;

  return (
    <div style={{ paddingBottom: "var(--spacing-16)" }}>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", margin: 0 }}>Sản phẩm Hot</h1>
        <p style={{ margin: "var(--spacing-4) 0 0", color: "var(--color-text-secondary)", fontSize: "var(--font-size-body)" }}>
          Những sản phẩm được mua nhiều nhất theo danh mục — chọn 2–4 sản phẩm để so sánh.
        </p>
      </div>

      {showTable && (
        <div ref={compareSectionRef} style={{ padding: "0 var(--spacing-16) var(--spacing-16)", scrollMarginTop: "var(--spacing-8)" }}>
          <Card>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--spacing-8)", flexWrap: "wrap", marginBottom: "var(--spacing-8)" }}>
              <h2 style={{ fontSize: "var(--font-size-h3)", fontWeight: "var(--font-weight-h3)", lineHeight: "var(--line-height-h3)", margin: 0 }}>
                So sánh {compareProducts.length} sản phẩm
              </h2>
              <Button variant="ghost" onClick={() => setCompareOpen(false)}>
                Đóng
              </Button>
            </div>
            <ComparisonGrid
              caption="Bảng so sánh sản phẩm"
              highlightColumn={lowestPriceIds}
              highlightLabel="Giá thấp nhất"
              columns={compareProducts.map((p) => ({
                id: p.id,
                header: (
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", alignItems: "flex-start" }}>
                    <img
                      src={p.imageUrl}
                      alt=""
                      loading="lazy"
                      style={{ width: 64, height: 64, objectFit: "cover", borderRadius: "var(--radius-sm)" }}
                    />
                    <span
                      style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", fontSize: "var(--font-size-body)", fontWeight: 600 }}
                    >
                      {p.name}
                    </span>
                    <button
                      onClick={() => toggleCompare(p)}
                      aria-label={`Bỏ ${p.name} khỏi so sánh`}
                      style={{
                        minHeight: "var(--touch-target-min)",
                        padding: "0 var(--spacing-12)",
                        background: "none",
                        border: "1px solid var(--color-border-default)",
                        borderRadius: "var(--radius-md)",
                        color: "var(--color-text-secondary)",
                        cursor: "pointer",
                        fontSize: "var(--font-size-caption)",
                      }}
                    >
                      Bỏ
                    </button>
                  </div>
                ),
              }))}
              rows={[
                { label: "Giá", cells: compareProducts.map((p) => <strong key={p.id}>{formatPrice(p.price)}</strong>) },
                {
                  label: "Giá gốc",
                  cells: compareProducts.map((p) =>
                    typeof p.listPrice === "number" && p.listPrice > p.price ? (
                      <span key={p.id} style={{ textDecoration: "line-through", color: "var(--color-text-tertiary)" }}>
                        {formatPrice(p.listPrice)}
                      </span>
                    ) : null
                  ),
                },
                {
                  label: "Giảm",
                  cells: compareProducts.map((p) =>
                    typeof p.discountPercent === "number" && p.discountPercent > 0 ? (
                      <span key={p.id} style={{ color: "var(--color-status-error)", fontWeight: 600 }}>
                        -{p.discountPercent}%
                      </span>
                    ) : null
                  ),
                },
                {
                  label: "Đánh giá",
                  cells: compareProducts.map((p) =>
                    typeof p.rating === "number" && p.rating > 0
                      ? `★ ${p.rating.toFixed(1)}${typeof p.reviewCount === "number" && p.reviewCount > 0 ? ` (${p.reviewCount.toLocaleString("vi-VN")} đánh giá)` : ""}`
                      : null
                  ),
                },
                {
                  label: "Lượt bán",
                  cells: compareProducts.map((p) =>
                    typeof p.soldCount === "number" && p.soldCount > 0 ? `Đã bán ${p.soldCount.toLocaleString("vi-VN")}` : null
                  ),
                },
                { label: "Người bán", cells: compareProducts.map((p) => p.sellerName || null) },
                { label: "Nguồn", cells: compareProducts.map((p) => p.sourceLabel || null) },
                {
                  label: "Liên kết",
                  cells: compareProducts.map((p) => (
                    <a
                      key={p.id}
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow sponsored"
                      style={{ display: "inline-flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
                    >
                      Xem sản phẩm
                    </a>
                  )),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {categoriesError && <ErrorState message={categoriesError} onRetry={() => setCategoriesReload((n) => n + 1)} />}

      {!categoriesError && !categories && (
        <div style={{ padding: "0 var(--spacing-16)" }}>
          <Skeleton height={44} />
        </div>
      )}

      {categories && categories.length === 0 && <EmptyState message="Chưa có sản phẩm hot nào. Vui lòng quay lại sau." />}

      {categories && categories.length > 0 && (
        <>
          <div style={{ padding: "0 var(--spacing-16)", display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
            <div role="group" aria-label="Danh mục sản phẩm" style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-8)" }}>
              {categories.map((c) => (
                <button key={c.slug} onClick={() => setCategory(c.slug)} aria-pressed={c.slug === category} style={chipStyle(c.slug === category)}>
                  {c.label}
                </button>
              ))}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}>Sắp xếp</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="chonai-input"
                style={{
                  border: "1px solid var(--color-border-default)",
                  borderRadius: "var(--radius-md)",
                  padding: "0 var(--spacing-12)",
                  fontSize: "var(--font-size-body)",
                  minHeight: "var(--touch-target-min)",
                  background: "var(--color-background-surface)",
                  color: "var(--color-text-primary)",
                  maxWidth: "100%",
                }}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ padding: "var(--spacing-16)" }}>
            {productsError && <ErrorState message={productsError} onRetry={() => setProductsReload((n) => n + 1)} />}

            {!productsError && !products && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "var(--spacing-12)" }} aria-busy="true">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} height={260} />
                ))}
              </div>
            )}

            {products && products.length === 0 && <EmptyState message="Danh mục này chưa có sản phẩm hot." />}

            {products && products.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "var(--spacing-12)" }}>
                {products.map((p) => {
                  const selected = compareIds.includes(p.id);
                  return (
                    <div key={p.id} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", minWidth: 0 }}>
                      {/* flex:1 + stretch so every card in a row is equal height and the "So sánh" toggles line up */}
                      <div style={{ flex: 1, display: "flex" }}>
                        <ProductCard
                          image={p.imageUrl}
                          name={p.name}
                          price={formatPrice(p.price)}
                          listPrice={typeof p.listPrice === "number" && p.listPrice > p.price ? formatPrice(p.listPrice) : undefined}
                          discountPercent={typeof p.discountPercent === "number" && p.discountPercent > 0 ? p.discountPercent : undefined}
                          rating={typeof p.rating === "number" && p.rating > 0 ? p.rating : undefined}
                          reviewCount={typeof p.reviewCount === "number" && p.reviewCount > 0 ? p.reviewCount : undefined}
                          soldLabel={formatSoldShort(p.soldCount)}
                          sourceLabel={p.sourceLabel ?? undefined}
                          href={p.url}
                        />
                      </div>
                      <label
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--spacing-8)",
                          minHeight: "var(--touch-target-min)",
                          padding: "0 var(--spacing-12)",
                          border: `1px solid ${selected ? "var(--color-action-primary)" : "var(--color-border-default)"}`,
                          background: selected ? "var(--color-action-secondary)" : "var(--color-background-surface)",
                          borderRadius: "var(--radius-md)",
                          cursor: "pointer",
                          fontSize: "var(--font-size-body)",
                          fontWeight: selected ? 600 : 500,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleCompare(p)}
                          aria-label={`So sánh ${p.name}`}
                          style={{ width: 18, height: 18, accentColor: "var(--color-action-primary)", cursor: "pointer" }}
                        />
                        So sánh
                      </label>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {compareIds.length > 0 && (
        <div
          role="region"
          aria-label="Thanh so sánh"
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 10,
            background: "var(--color-background-surface)",
            borderTop: "1px solid var(--color-border-default)",
            boxShadow: "var(--elevation-md)",
            padding: "var(--spacing-8) var(--spacing-16)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--spacing-4)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
            <strong>So sánh ({compareIds.length})</strong>
            <div style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
              <Button variant="ghost" onClick={clearCompare}>
                Xóa
              </Button>
              <Button onClick={openCompare} disabled={compareProducts.length < 2}>
                Xem so sánh
              </Button>
            </div>
          </div>
          {compareIds.length === 1 && !hint && (
            <span style={{ fontSize: "var(--font-size-caption)", color: "var(--color-text-secondary)" }}>Chọn thêm ít nhất 1 sản phẩm để so sánh.</span>
          )}
          {compareError && (
            <span role="alert" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-error)" }}>
              {compareError}{" "}
              <button
                onClick={() => setCompareReload((n) => n + 1)}
                style={{ background: "none", border: "none", padding: 0, color: "var(--color-action-primary)", cursor: "pointer", textDecoration: "underline", font: "inherit" }}
              >
                Thử lại
              </button>
            </span>
          )}
          <span role="status" aria-live="polite" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-error)", minHeight: hint ? undefined : 0 }}>
            {hint}
          </span>
        </div>
      )}
    </div>
  );
}

export default function HotPage() {
  return (
    <NavShell>
      <Suspense
        fallback={
          <div style={{ padding: "var(--spacing-16)" }}>
            <Skeleton height={44} />
          </div>
        }
      >
        <HotContent />
      </Suspense>
    </NavShell>
  );
}

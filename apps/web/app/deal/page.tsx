"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { ProductCard, ProductCardData, formatVndPrice } from "../../components/ProductCard";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

interface WatchlistItemData {
  id: string;
  productId: string;
  targetPrice: string | null;
  status: string;
}

/**
 * Screen: dealRadar (User Web.dc.html, route /deal) —
 * GET /deal-radar/watchlist. CHONAI_API_DB_CONTRACT.md §2, seeded data
 * only (Owner Decision 1). Read-only: User Web Shopping (product
 * browse/detail, and therefore any add-to-watchlist flow) is explicitly
 * deferred/NOT MVP (IMPLEMENTATION_PLAN.md §19) — building a product
 * picker here would itself be Web Shopping, so this page only displays
 * whatever is already on the user's watchlist (added via Mobile).
 */
export default function DealPage() {
  const [status, setStatus] = useState<"target_reached" | "watching">("target_reached");
  const [items, setItems] = useState<WatchlistItemData[] | null>(null);
  const [products, setProducts] = useState<Record<string, ProductCardData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch<{ items: WatchlistItemData[] }>(`/deal-radar/watchlist?status=${status}`)
      .then(async (res) => {
        setItems(res.items);
        const missing = res.items.filter((i) => !products[i.productId]);
        const fetched = await Promise.all(
          missing.map((i) =>
            apiFetch<ProductCardData>(`/shopping/products/${i.productId}`)
              .then((p) => [i.productId, p] as const)
              .catch(() => null)
          )
        );
        setProducts((prev) => {
          const next = { ...prev };
          for (const entry of fetched) {
            if (entry) next[entry[0]] = entry[1];
          }
          return next;
        });
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)", maxWidth: 900 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-16)" }}>Deal Radar</h1>
        <div style={{ display: "flex", gap: "var(--spacing-8)", marginBottom: "var(--spacing-16)" }}>
          {(["target_reached", "watching"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              style={{
                height: 32,
                padding: "0 var(--spacing-12)",
                borderRadius: "var(--radius-pill)",
                border: "none",
                background: status === s ? "var(--color-text-primary)" : "var(--color-background-secondary)",
                color: status === s ? "var(--color-text-inverse)" : "var(--color-text-secondary)",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {s === "target_reached" ? "Đang có deal" : "Đang theo dõi"}
            </button>
          ))}
        </div>

        {loading && <Skeleton height={120} />}
        {error && <ErrorState message={error} />}
        {!loading && !error && items && items.length === 0 && <EmptyState message="Chưa theo dõi sản phẩm nào" />}
        {!loading && !error && items && items.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--spacing-12)" }}>
            {items.map((item) => {
              const product = products[item.productId];
              if (!product) return null;
              return (
                <ProductCard
                  key={item.id}
                  product={product}
                  priceLabel={item.targetPrice ? `Mục tiêu: ${formatVndPrice(item.targetPrice)}` : undefined}
                />
              );
            })}
          </div>
        )}
      </div>
    </NavShell>
  );
}

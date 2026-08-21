import { DealScoreBadge } from "./DealScoreBadge";

export interface ProductCardData {
  id: string;
  name: string;
  brand: string | null;
  dealScore: number | null;
}

/** Formats a Postgres numeric string ("17490000.00") as VND currency ("17.490.000đ"). */
export function formatVndPrice(raw: string): string {
  const normalized = Math.round(Number(raw)).toString();
  return `${normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;
}

/**
 * Component Library.dc.html `meta.productCard`: props [image, name, price,
 * discountPercent, dealScore, brand, rating, onPress], radius.lg (12px).
 * `rating`/`discountPercent` are not modeled anywhere in the Slice 06
 * backend — omitted rather than fabricated.
 */
export function ProductCard({ product, priceLabel }: { product: ProductCardData; priceLabel?: string }) {
  return (
    <div
      style={{
        background: "var(--color-background-surface)",
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--spacing-12)",
        display: "flex",
        gap: "var(--spacing-12)",
      }}
    >
      <div style={{ width: 56, height: 56, borderRadius: "var(--radius-md)", background: "var(--color-background-secondary)", flexShrink: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontWeight: 500, fontSize: 14 }}>{product.name}</span>
        {priceLabel && <span style={{ fontWeight: 700, fontSize: 14 }}>{priceLabel}</span>}
        {product.dealScore !== null && (
          <div style={{ marginTop: 2 }}>
            <DealScoreBadge score={product.dealScore} />
          </div>
        )}
      </div>
    </div>
  );
}

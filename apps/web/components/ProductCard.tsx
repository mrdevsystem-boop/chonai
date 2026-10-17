import { KeyboardEvent } from "react";
import { DealScoreBadge } from "./DealScoreBadge";
import { Skeleton } from "./ui";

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

export type ProductCardVariant = "default" | "compact";
export type ProductCardState = "default" | "pressed" | "loading" | "error";

/**
 * Legacy call shape (Deal Radar's `/deal` page — `GET
 * /shopping/products/:id` only ever returns id/name/brand/dealScore, no
 * image/price of its own; `priceLabel` is a caller-formatted string, e.g.
 * "Mục tiêu: ...").
 */
interface LegacyProps {
  product: ProductCardData;
  priceLabel?: string;
}

/**
 * Canonical `Component Library.dc.html` `meta.productCard` flat props —
 * added for feature `ai-product-search` (ARCHITECTURE.md Decisions 1-2):
 * Home's "Sản phẩm Hot"/"Sản phẩm dành cho bạn" and the AI chat's
 * `search_products` results, both backed by `PublicDiscoveredProduct`
 * (`externalId`/`name`/`imageUrl`/`price`/`currency`/`affiliateUrl`) — which
 * only ever has image/name/price. `discountPercent`/`dealScore`/`brand`/
 * `rating` are accepted but simply omitted from render when absent, never
 * fabricated (see `discovered-product-cache.entity.ts`'s "byte-traceable to
 * a real Accesstrade API response" rule — inventing a fake discount/score
 * for data that doesn't have one would violate that same rule).
 */
interface CanonicalProps {
  image: string;
  name: string;
  /** Already-formatted price string (e.g. `Intl.NumberFormat("vi-VN", {style:"currency",currency}).format(...)`) — this component never formats currency itself, callers own that per their own data source's currency. */
  price: string;
  discountPercent?: number;
  dealScore?: number | null;
  brand?: string | null;
  rating?: number;
  /**
   * Optional extras (feature: hot-products, `/hot`) — all render nothing
   * when absent, so every existing caller is byte-identical. Strings are
   * caller-formatted (same rule as `price`); never fabricated.
   */
  /** Pre-discount price, already formatted — shown struck through next to `price`. */
  listPrice?: string;
  /** When given with `rating`, the rating renders as "★ 4.8 (123)" instead of "4.8★". */
  reviewCount?: number;
  /** e.g. "Đã bán 6,2k". */
  soldLabel?: string;
  /** Source/merchant name, e.g. "Tiki" — small tertiary text. */
  sourceLabel?: string;
  /**
   * Real outbound link (e.g. an Accesstrade `affiliateUrl`) — renders a real
   * `<a href rel="noopener noreferrer nofollow sponsored">`, not a
   * JS-driven `window.open()`. Bug fix (found by Tester, 2026-09-17): an
   * earlier version used `onPress` + `window.open` for this exact case,
   * which silently dropped the `nofollow sponsored` affiliate-disclosure
   * attribute and broke native middle-click/right-click/"open in new tab"
   * link semantics — a real regression from the pre-existing
   * `ai-product-keywords` code's plain `<a>` tag. Callers must still run
   * their own `isSafeHttpUrl()` filter before passing this (same as before
   * — this component does not re-validate the scheme itself).
   */
  href?: string;
  /** Non-link interactive use only — mutually exclusive with `href` in practice (every current caller uses one or the other, never both). */
  onPress?: () => void;
  variant?: ProductCardVariant;
  state?: ProductCardState;
}

function isLegacyProps(props: LegacyProps | CanonicalProps): props is LegacyProps {
  return "product" in props;
}

/**
 * Component Library.dc.html `meta.productCard`: props [image, name, price,
 * discountPercent, dealScore, brand, rating, onPress], variants
 * [default, compact], states [default, pressed, loading, error], radius.lg
 * (12px). a11y: "Price and discount conveyed in text, not color alone" /
 * "Deal Score exposed as text ... not color alone" — both rendered as plain
 * text here, never color-only.
 */
export function ProductCard(props: LegacyProps | CanonicalProps) {
  if (isLegacyProps(props)) {
    const { product, priceLabel } = props;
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

  const { image, name, price, listPrice, discountPercent, dealScore, brand, rating, reviewCount, soldLabel, sourceLabel, href, onPress, variant = "default", state = "default" } = props;
  const compact = variant === "compact";
  const Wrapper = href ? "a" : "div";
  const wrapperInteractionProps = href
    ? { href, target: "_blank", rel: "noopener noreferrer nofollow sponsored" }
    : {
        role: onPress ? "button" : undefined,
        tabIndex: onPress ? 0 : undefined,
        onClick: onPress,
        onKeyDown: onPress
          ? (e: KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPress();
              }
            }
          : undefined,
      };

  if (state === "loading") {
    return (
      <div
        style={{
          background: "var(--color-background-surface)",
          border: "1px solid var(--color-border-default)",
          borderRadius: "var(--radius-lg)",
          padding: compact ? "var(--spacing-8)" : "var(--spacing-12)",
          display: "flex",
          flexDirection: compact ? "row" : "column",
          gap: "var(--spacing-8)",
        }}
      >
        <Skeleton height={compact ? 56 : 120} />
        <Skeleton height={14} />
        <Skeleton height={14} />
      </div>
    );
  }

  return (
    <Wrapper
      {...wrapperInteractionProps}
      data-state={state === "pressed" ? "pressed" : undefined}
      className={href || onPress ? "chonai-product-card" : undefined}
      style={{
        background: "var(--color-background-surface)",
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-lg)",
        padding: compact ? "var(--spacing-8)" : "var(--spacing-12)",
        display: "flex",
        flexDirection: compact ? "row" : "column",
        gap: "var(--spacing-8)",
        cursor: href || onPress ? "pointer" : undefined,
        width: "100%",
        textAlign: "left",
        textDecoration: "none",
        color: "inherit",
      }}
    >
      <img
        src={image}
        alt={name}
        loading="lazy"
        style={{
          width: compact ? 56 : "100%",
          height: compact ? 56 : undefined,
          aspectRatio: compact ? undefined : "1",
          objectFit: "cover",
          borderRadius: "var(--radius-sm)",
          flexShrink: 0,
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span
          style={{
            fontSize: compact ? 13 : 14,
            fontWeight: 500,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {name}
        </span>
        <span style={{ fontWeight: 700, fontSize: compact ? 13 : 14 }}>{price}</span>
        {listPrice && (
          <span style={{ fontSize: 12, color: "var(--color-text-tertiary)", textDecoration: "line-through" }}>{listPrice}</span>
        )}
        {typeof discountPercent === "number" && (
          <span style={{ fontSize: 12, color: "var(--color-status-error)", fontWeight: 600 }}>-{discountPercent}%</span>
        )}
        {typeof dealScore === "number" && (
          <div style={{ marginTop: 2 }}>
            <DealScoreBadge score={dealScore} />
          </div>
        )}
        {brand && <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{brand}</span>}
        {typeof rating === "number" && (
          <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>
            {typeof reviewCount === "number" ? `★ ${rating.toFixed(1)} (${reviewCount.toLocaleString("vi-VN")})` : `${rating.toFixed(1)}★`}
          </span>
        )}
        {soldLabel && <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{soldLabel}</span>}
        {sourceLabel && <span style={{ fontSize: 11, color: "var(--color-text-tertiary)" }}>{sourceLabel}</span>}
        {state === "error" && <span style={{ fontSize: 12, color: "var(--color-status-error)" }}>Không tải được sản phẩm</span>}
      </div>
    </Wrapper>
  );
}

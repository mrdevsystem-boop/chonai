export interface ShoppingItemData {
  id: string;
  name: string;
  quantity: string | null;
  status: "NEEDED" | "IN_CART" | "PURCHASED" | "CANCELLED";
}

const statusLabel: Record<ShoppingItemData["status"], string> = {
  NEEDED: "Cần mua",
  IN_CART: "Trong giỏ",
  PURCHASED: "Đã mua",
  CANCELLED: "Đã hủy",
};

const statusColor: Record<ShoppingItemData["status"], string> = {
  NEEDED: "var(--color-text-secondary)",
  IN_CART: "var(--color-action-primary)",
  PURCHASED: "var(--color-status-success)",
  CANCELLED: "var(--color-status-error)",
};

/** Props per COMPONENT_SPEC.md: name, quantity, status, onToggle. Height 56px. */
export function ShoppingItemRow({ item, onToggle }: { item: ShoppingItemData; onToggle?: () => void }) {
  const disabled = item.status === "PURCHASED" || item.status === "CANCELLED";
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
        minHeight: 56,
        opacity: item.status === "CANCELLED" ? 0.6 : 1,
      }}
    >
      <div>
        <div style={{ fontWeight: 500 }}>{item.name}</div>
        {item.quantity && <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>{item.quantity}</div>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--spacing-12)" }}>
        {/* Status conveyed by text label in addition to color/icon — COMPONENT_SPEC.md */}
        <span style={{ fontSize: 12, fontWeight: 600, color: statusColor[item.status] }}>{statusLabel[item.status]}</span>
        {!disabled && onToggle && (
          <button onClick={onToggle} style={{ background: "none", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-sm)", padding: "4px 8px", cursor: "pointer" }}>
            Đã mua
          </button>
        )}
      </div>
    </div>
  );
}

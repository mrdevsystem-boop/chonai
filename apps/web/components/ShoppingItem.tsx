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

/**
 * Props per COMPONENT_SPEC.md: name, quantity, status, onToggle. Height 56px.
 * "Bật tắt trạng thái" (toggle status) per `User Web.dc.html#shopping` is
 * bidirectional — PURCHASED items can be toggled back, not just marked
 * once. CANCELLED stays non-interactive (no reversal action is specified
 * anywhere in canonical; B3's own note is "no UI/filter treatment
 * invented here" for that status).
 */
export function ShoppingItemRow({ item, onToggle }: { item: ShoppingItemData; onToggle?: () => void }) {
  const disabled = item.status === "CANCELLED";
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
          // Final Design Audit: same bug class already fixed on MemberRow's
          // equivalent small text-action button (Phase 5) — no `chonai-btn`
          // class, zero hover/focus/disabled feedback.
          <button onClick={onToggle} className="chonai-btn" style={{ background: "none", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-sm)", padding: "4px 8px", cursor: "pointer" }}>
            {item.status === "PURCHASED" ? "Đánh dấu cần mua" : "Đã mua"}
          </button>
        )}
      </div>
    </div>
  );
}

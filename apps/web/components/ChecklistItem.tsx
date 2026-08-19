export interface ChecklistItemData {
  id: string;
  label: string;
  position: number;
  completedAt: string | null;
}

/** Props per COMPONENT_SPEC.md: label, checked, order, onToggle. */
export function ChecklistItemRow({ item, onToggle }: { item: ChecklistItemData; onToggle?: () => void }) {
  const checked = item.completedAt !== null;
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: "var(--spacing-12)",
        padding: "var(--spacing-12) var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
      }}
    >
      <input type="checkbox" checked={checked} aria-checked={checked} onChange={onToggle} disabled={checked || !onToggle} />
      {/* Checked state announced via aria-checked; strikethrough is a visual reinforcement, not the only signal — COMPONENT_SPEC.md */}
      <span style={{ textDecoration: checked ? "line-through" : "none", color: checked ? "var(--color-text-tertiary)" : "var(--color-text-primary)" }}>
        {item.label}
      </span>
    </label>
  );
}

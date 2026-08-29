"use client";

export type TaskPriorityValue = "LOW" | "NORMAL" | "HIGH" | "URGENT";

const labels: Record<TaskPriorityValue, string> = {
  LOW: "Thấp",
  NORMAL: "Trung bình",
  HIGH: "Cao",
  URGENT: "Khẩn cấp",
};

const order: TaskPriorityValue[] = ["LOW", "NORMAL", "HIGH", "URGENT"];

/**
 * Props per COMPONENT_SPEC.md: value, onChange. Variant: segmented — the
 * primary listed variant ("Select task priority... segmented, radio-list").
 * Values match the approved `TaskPriority` enum (task.entity.ts) — the
 * component doc's own "low/medium/high" wording is descriptive, not a
 * literal value list; the enum is the approved data contract.
 */
export function PriorityPicker({ value, onChange }: { value: TaskPriorityValue; onChange: (value: TaskPriorityValue) => void }) {
  return (
    <div role="radiogroup" aria-label="Độ ưu tiên" style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
      {order.map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={value === p}
          onClick={() => onChange(p)}
          style={{
            border: value === p ? "1px solid var(--color-action-primary)" : "1px solid var(--color-border-default)",
            background: value === p ? "var(--color-action-secondary)" : "var(--color-background-primary)",
            color: value === p ? "var(--color-action-primary)" : "var(--color-text-secondary)",
            borderRadius: "var(--radius-pill)",
            padding: "var(--spacing-8) var(--spacing-16)",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            minHeight: "var(--touch-target-min)",
          }}
        >
          {labels[p]}
        </button>
      ))}
    </div>
  );
}

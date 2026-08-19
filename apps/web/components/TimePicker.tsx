"use client";
/** Props per COMPONENT_SPEC.md: value, onChange, format. */
export function TimePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="time"
      value={value}
      aria-label={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12)",
        fontSize: 14,
        minHeight: "var(--touch-target-min)",
      }}
    />
  );
}

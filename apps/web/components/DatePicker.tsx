"use client";
/** Props per COMPONENT_SPEC.md: value, minDate, onChange. */
export function DatePicker({
  value,
  minDate,
  onChange,
}: {
  value: string;
  minDate?: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="date"
      value={value}
      min={minDate}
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

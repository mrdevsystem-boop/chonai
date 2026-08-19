"use client";
/** Props per COMPONENT_SPEC.md: value, placeholder, onChange, onClear, loading. role=searchbox. */
export function SearchInput({ value, placeholder, onChange }: { value: string; placeholder?: string; onChange: (value: string) => void }) {
  return (
    <input
      role="searchbox"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        border: "1px solid var(--color-border-default)",
        borderRadius: "var(--radius-md)",
        padding: "var(--spacing-12)",
        fontSize: 14,
        width: "100%",
        minHeight: "var(--touch-target-min)",
      }}
    />
  );
}

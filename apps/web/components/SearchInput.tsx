"use client";
/** Props per COMPONENT_SPEC.md: value, placeholder, onChange, onClear, loading. role=searchbox. */
export function SearchInput({
  value,
  placeholder,
  onChange,
  onClear,
}: {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onClear?: () => void;
}) {
  return (
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
      <input
        role="searchbox"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{
          border: "1px solid var(--color-border-default)",
          borderRadius: "var(--radius-md)",
          padding: "var(--spacing-12) var(--spacing-32) var(--spacing-12) var(--spacing-12)",
          fontSize: 14,
          width: "100%",
          minHeight: "var(--touch-target-min)",
        }}
      />
      {value && onClear && (
        <button
          onClick={onClear}
          aria-label="Xóa tìm kiếm"
          style={{ position: "absolute", right: 8, background: "none", border: "none", cursor: "pointer", color: "var(--color-text-tertiary)" }}
        >
          ×
        </button>
      )}
    </div>
  );
}

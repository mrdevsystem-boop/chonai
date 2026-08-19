"use client";

/** COMPONENT_SPEC.md: lightweight proactive suggestion chip, tap opens AIActionCard. Height 40px, radius pill. */
export function AISuggestion({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <button
      onClick={onPress}
      aria-label={text}
      style={{
        height: 40,
        borderRadius: "var(--radius-pill)",
        border: "1px solid var(--color-border-default)",
        background: "var(--color-background-surface)",
        color: "var(--color-text-primary)",
        padding: "0 var(--spacing-16)",
        fontSize: 13,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </button>
  );
}

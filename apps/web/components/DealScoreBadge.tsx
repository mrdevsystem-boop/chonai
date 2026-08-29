/** Component Library.dc.html `meta.dealScoreBadge`: props [score, onPress], height 24px, radius.pill, color.accent.deal background. */
export function DealScoreBadge({ score }: { score: number }) {
  return (
    <span
      style={{
        height: 24,
        padding: "0 var(--spacing-8)",
        borderRadius: "var(--radius-pill)",
        background: "var(--color-accent-deal)",
        color: "var(--color-text-inverse)",
        fontWeight: 600,
        fontSize: 11,
        display: "inline-flex",
        alignItems: "center",
      }}
    >
      Deal Score {score}
    </span>
  );
}

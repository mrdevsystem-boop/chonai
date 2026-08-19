"use client";

/** COMPONENT_SPEC.md: conversation bubble for user or assistant turns. Max width 85% of conversation column. */
export interface AIMessageData {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export function AIMessage({ role, text, timestamp }: { role: "user" | "assistant"; text: string; timestamp: string }) {
  const isUser = role === "user";
  return (
    <div style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start", marginBottom: "var(--spacing-12)" }}>
      <div
        style={{
          maxWidth: "85%",
          background: isUser ? "var(--color-action-primary)" : "var(--color-background-secondary)",
          color: isUser ? "var(--color-text-inverse)" : "var(--color-text-primary)",
          borderRadius: "var(--radius-lg)",
          padding: "var(--spacing-12) var(--spacing-16)",
        }}
        role="log"
        aria-live="polite"
      >
        <div style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{text}</div>
        <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>{new Date(timestamp).toLocaleTimeString()}</div>
      </div>
    </div>
  );
}

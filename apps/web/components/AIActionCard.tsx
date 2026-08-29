"use client";
import { Button } from "./ui";

/** COMPONENT_SPEC.md: proposed action from AI. Never mutates until the user confirms. States: proposed/confirmed/executing/completed/failed/cancelled. */
export type AiActionState = "PROPOSED" | "CONFIRMED" | "EXECUTING" | "COMPLETED" | "FAILED" | "CANCELLED";

export interface AIActionCardData {
  id: string;
  title: string;
  description: string | null;
  actionType: string;
  payload: Record<string, unknown>;
  status: AiActionState;
  resultSummary: string | null;
  errorMessage: string | null;
}

const STATE_LABEL: Record<AiActionState, string> = {
  PROPOSED: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  EXECUTING: "Đang thực hiện...",
  COMPLETED: "Hoàn thành",
  FAILED: "Thất bại",
  CANCELLED: "Đã huỷ",
};

export function AIActionCard({ action, onConfirm, onCancel }: { action: AIActionCardData; onConfirm?: () => void; onCancel?: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        border: "1px solid var(--color-action-primary)",
        borderRadius: "var(--radius-lg)",
        padding: "var(--spacing-16)",
        marginBottom: "var(--spacing-12)",
        background: "var(--color-background-surface)",
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 14 }}>{action.title}</div>
      {action.description && <div style={{ fontSize: 13, color: "var(--color-text-secondary)", marginTop: 4 }}>{action.description}</div>}
      <div style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginTop: 8 }}>{STATE_LABEL[action.status]}</div>
      {action.resultSummary && <div style={{ fontSize: 13, marginTop: 4 }}>{action.resultSummary}</div>}
      {action.errorMessage && <div style={{ fontSize: 13, color: "var(--color-status-error)", marginTop: 4 }}>{action.errorMessage}</div>}
      {action.status === "PROPOSED" && (
        <div style={{ display: "flex", gap: "var(--spacing-8)", marginTop: "var(--spacing-12)" }}>
          <Button onClick={onConfirm}>Xác nhận</Button>
          {/* Final Design Audit: this raw <button> hand-copied the exact
              padding/border/background the `ghost` variant (used correctly
              right above for "Xác nhận"'s sibling) already provides — same
              recurring bug class, converted to the real component. */}
          <Button variant="ghost" onClick={onCancel}>Huỷ</Button>
        </div>
      )}
    </div>
  );
}

"use client";

/**
 * COMPONENT_SPEC.md: proposed action from AI. Read-only in Admin (C15: "no
 * raw conversation/model-provider exposure") — no confirm/cancel controls,
 * unlike the consumer Web/Mobile version.
 */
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
  createdAt: string;
}

export const STATE_LABEL: Record<AiActionState, string> = {
  PROPOSED: "Đề xuất",
  CONFIRMED: "Đã xác nhận",
  EXECUTING: "Đang thực thi",
  COMPLETED: "Hoàn thành",
  FAILED: "Thất bại",
  CANCELLED: "Đã hủy",
};

export function AIActionCard({ action }: { action: AIActionCardData }) {
  return (
    <div style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-lg)", padding: "var(--spacing-16)" }}>
      <div style={{ fontWeight: 600 }}>{action.title}</div>
      <div style={{ fontSize: 13, color: "var(--color-text-secondary)", marginTop: 4 }}>
        {action.actionType} · {STATE_LABEL[action.status]}
      </div>
      {action.resultSummary && <div style={{ fontSize: 13, marginTop: 8 }}>{action.resultSummary}</div>}
      {action.errorMessage && <div style={{ fontSize: 13, color: "var(--color-status-error)", marginTop: 8 }}>{action.errorMessage}</div>}
    </div>
  );
}

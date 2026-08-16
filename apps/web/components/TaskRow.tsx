"use client";
import Link from "next/link";

export interface TaskRowData {
  id: string;
  title: string;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  dueAt: string | null;
}

const statusColor: Record<TaskRowData["status"], string> = {
  TODO: "var(--color-text-secondary)",
  IN_PROGRESS: "var(--color-action-primary)",
  COMPLETED: "var(--color-status-success)",
  CANCELLED: "var(--color-status-error)",
};

export function TaskRow({ task }: { task: TaskRowData }) {
  return (
    <Link
      href={`/tasks/${task.id}`}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
        textDecoration: "none",
        color: "var(--color-text-primary)",
        minHeight: 72,
      }}
    >
      <div>
        <div style={{ fontWeight: 500 }}>{task.title}</div>
        {task.dueAt && (
          <div style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
            {new Date(task.dueAt).toLocaleDateString()}
          </div>
        )}
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color: statusColor[task.status] }}>{task.status}</span>
    </Link>
  );
}

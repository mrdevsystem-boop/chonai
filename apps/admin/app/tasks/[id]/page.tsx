"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface TaskDetail {
  id: string;
  title: string;
  familyId: string;
  familyName: string | null;
  assigneeId: string | null;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  dueAt: string | null;
}

const statusColor: Record<TaskDetail["status"], string> = {
  TODO: "var(--color-text-secondary)",
  IN_PROGRESS: "var(--color-action-primary)",
  COMPLETED: "var(--color-status-success)",
  CANCELLED: "var(--color-status-error)",
};

/** Screen: taskDetail (Admin Web.dc.html `is.taskDetail`) — GET /admin/tasks/:id. PLATFORM_VIEWER+, read-only (uses the approved Task lifecycle, C8). */
export default function AdminTaskDetailPage() {
  const params = useParams<{ id: string }>();
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    adminApiFetch<TaskDetail>(`/admin/tasks/${params.id}`)
      .then(setTask)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!task && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {task && (
          <Card>
            <span style={{ color: statusColor[task.status], fontWeight: 600, fontSize: 12, display: "block", marginBottom: 8 }}>
              {task.status}
            </span>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: 16 }}>{task.title}</h1>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 16 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-tertiary)", textTransform: "uppercase" }}>Gia đình</div>
                {/* Phase 7 deep-verify: live-caught — computed height was
                    20px (inline text), under the canonical
                    `--touch-target-min` (44px). Same token/fix as User
                    Detail's family links. */}
                <div>
                  <Link
                    href={`/families/${task.familyId}`}
                    style={{ display: "inline-flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
                  >
                    {task.familyName ?? `${task.familyId.slice(0, 8)}…`}
                  </Link>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-tertiary)", textTransform: "uppercase" }}>Người thực hiện</div>
                <div>{task.assigneeId ? `${task.assigneeId.slice(0, 8)}…` : "—"}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-tertiary)", textTransform: "uppercase" }}>Hạn</div>
                <div>{task.dueAt ? new Date(task.dueAt).toLocaleDateString() : "—"}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-text-tertiary)", textTransform: "uppercase" }}>Ưu tiên</div>
                <div>{task.priority}</div>
              </div>
            </div>
            <div style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginTop: 16 }}>Chỉ xem — không chỉnh sửa từ Admin.</div>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { NavShell } from "../../components/NavShell";

interface TaskRow {
  id: string;
  title: string;
  familyId: string;
  status: "TODO" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
}

const statusColor: Record<TaskRow["status"], string> = {
  TODO: "var(--color-text-secondary)",
  IN_PROGRESS: "var(--color-action-primary)",
  COMPLETED: "var(--color-status-success)",
  CANCELLED: "var(--color-status-error)",
};

/**
 * Screen: tasks (Admin Web.dc.html `is.tasks`) — GET /admin/tasks?status=&familyId=.
 * PLATFORM_VIEWER+, read-only. Server-side status/familyId filters exist on
 * the endpoint per the canonical API contract; the UI here follows every
 * other Admin list screen's established pattern (plain client-side
 * SearchInput over the fetched list, e.g. checklists/audit-logs) rather than
 * inventing new dropdown-filter controls that don't exist anywhere else in
 * this app.
 */
export default function AdminTasksPage() {
  const [tasks, setTasks] = useState<TaskRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    adminApiFetch<TaskRow[]>("/admin/tasks")
      .then(setTasks)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  const filtered = tasks?.filter((t) => t.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Công việc</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm công việc..." />
      </div>
      {!tasks && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có công việc." />}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Tên</th>
                <th>Gia đình</th>
                <th>Trạng thái</th>
                <th>Ưu tiên</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/tasks/${t.id}`}>{t.title}</Link>
                  </td>
                  <td>{t.familyId.slice(0, 8)}…</td>
                  <td style={{ color: statusColor[t.status], fontWeight: 600, fontSize: 12 }}>{t.status}</td>
                  <td>{t.priority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

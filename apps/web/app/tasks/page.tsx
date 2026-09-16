"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { TaskRow, TaskRowData } from "../../components/TaskRow";
import { Button, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/** Screen: tasks — GET /tasks. */
export default function TasksPage() {
  const { family } = useCurrentFamily();
  const [tasks, setTasks] = useState<TaskRowData[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<TaskRowData[]>(`/tasks?familyId=${family.id}`)
      .then(setTasks)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [family]);

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Nhiệm vụ</h1>
        {family && (
          <Link href="/tasks/new">
            <Button>+ Tạo mới</Button>
          </Link>
        )}
      </div>
      {!tasks && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {tasks && tasks.length === 0 && <EmptyState message="Chưa có nhiệm vụ nào." />}
      {tasks && tasks.map((t) => <TaskRow key={t.id} task={t} />)}
    </NavShell>
  );
}

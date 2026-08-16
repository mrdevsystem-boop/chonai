"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { TaskRow, TaskRowData } from "../../components/TaskRow";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/** Screen: home — GET /tasks?due=today, GET /notifications?unread=true. */
export default function HomePage() {
  const { family, loading: familyLoading, error: familyError } = useCurrentFamily();
  const [tasks, setTasks] = useState<TaskRowData[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!family) return;
    Promise.all([
      apiFetch<TaskRowData[]>(`/tasks?familyId=${family.id}&due=today`),
      apiFetch<unknown[]>("/notifications?unread=true"),
    ])
      .then(([t, n]) => {
        setTasks(t);
        setUnreadCount(n.length);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [family]);

  return (
    <NavShell unreadCount={unreadCount}>
      <h1 style={{ fontSize: 20, padding: "var(--spacing-16)" }}>Trang chủ</h1>
      {(familyLoading || (family && !tasks && !error)) && (
        <div style={{ padding: "var(--spacing-16)" }}>
          <Skeleton />
        </div>
      )}
      {(familyError || error) && <ErrorState message={familyError ?? error ?? ""} />}
      {family === null && !familyLoading && <EmptyState message="Bạn chưa thuộc gia đình nào." />}
      {tasks && tasks.length === 0 && <EmptyState message="Không có việc nào hôm nay." />}
      {tasks && tasks.map((t) => <TaskRow key={t.id} task={t} />)}
      {family && (
        <Link href="/tasks" style={{ display: "block", padding: "var(--spacing-16)", color: "var(--color-action-primary)" }}>
          Xem tất cả nhiệm vụ →
        </Link>
      )}
    </NavShell>
  );
}

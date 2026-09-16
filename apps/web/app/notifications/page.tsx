"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import { NotificationRow, NotificationRowData } from "../../components/NotificationRow";
import { Button, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/** Screen: notifications — GET /notifications, PATCH /notifications/read-all (C11). */
export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationRowData[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    apiFetch<NotificationRowData[]>("/notifications")
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, []);

  async function markAllRead() {
    await apiFetch("/notifications/read-all", { method: "PATCH" });
    load();
  }

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Thông báo</h1>
        {items && items.length > 0 && <Button onClick={markAllRead}>Đánh dấu tất cả đã đọc</Button>}
      </div>
      {!items && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {items && items.length === 0 && <EmptyState message="Không có thông báo." />}
      {items && items.map((n) => <NotificationRow key={n.id} notification={n} />)}
    </NavShell>
  );
}

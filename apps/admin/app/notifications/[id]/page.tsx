"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface NotificationDetail {
  id: string;
  title: string;
  body: string | null;
  type: string;
  userId: string;
  familyId: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Screen: notificationDetail (Admin Web.dc.html `is.notificationDetail`) — GET /admin/notifications/:id. PLATFORM_VIEWER+, read-only. */
export default function AdminNotificationDetailPage() {
  const params = useParams<{ id: string }>();
  const [notification, setNotification] = useState<NotificationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    adminApiFetch<NotificationDetail>(`/admin/notifications/${params.id}`)
      .then(setNotification)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!notification && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {notification && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h3)", fontWeight: "var(--font-weight-h3)", lineHeight: "var(--line-height-h3)", marginBottom: "var(--spacing-8)" }}>{notification.title}</h1>
            {notification.body && <p style={{ fontSize: 14, color: "var(--color-text-secondary)" }}>{notification.body}</p>}
            <div style={{ fontSize: 14, color: "var(--color-text-secondary)", marginTop: 8 }}>
              {notification.userId.slice(0, 8)}… · {notification.familyId ? `${notification.familyId.slice(0, 8)}…` : "—"} ·{" "}
              {new Date(notification.createdAt).toLocaleString()}
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: notification.readAt ? "var(--color-text-tertiary)" : "var(--color-action-primary)",
                marginTop: 10,
                display: "inline-block",
              }}
            >
              {notification.readAt ? "Đã đọc" : "Chưa đọc"}
            </span>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

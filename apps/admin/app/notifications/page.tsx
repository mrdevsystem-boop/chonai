"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

interface NotificationRow {
  id: string;
  title: string;
  body: string | null;
  type: string;
  familyId: string | null;
  readAt: string | null;
  createdAt: string;
}

/**
 * Screen: notifications (Admin Web.dc.html `is.notifications`) —
 * GET /admin/notifications. PLATFORM_VIEWER+, read-only.
 *
 * Deviation from the raw mockup (documented, not silently built around):
 * the mockup's own action list pairs "Đánh dấu đã đọc tất cả" with
 * `PATCH /notifications/read-all` — but that literal route is the
 * *consumer* endpoint (JwtAuthGuard, scoped to a real user's own userId),
 * not an admin-authenticated `/admin/*` mutation, and
 * IMPLEMENTATION_PLAN.md §16 states the entire `/api/v1/admin/*` surface is
 * GET-only (C15/C16). No `PATCH /admin/notifications/read-all` exists in
 * any canonical source, so this button is intentionally omitted — see
 * ADMIN_TASKS_NOTIFICATIONS_IMPLEMENTATION_REPORT.md §9.
 */
export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<NotificationRow[]>("/admin/notifications")
      .then(setNotifications)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Thông báo</h1>
      </div>
      {!notifications && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {notifications && notifications.length === 0 && <EmptyState message="Không có thông báo." />}
      {notifications && notifications.length > 0 && (
        <div style={{ maxWidth: 600, display: "flex", flexDirection: "column", gap: 4, padding: "0 var(--spacing-16)" }}>
          {notifications.map((n) => (
            <Link
              key={n.id}
              href={`/notifications/${n.id}`}
              style={{
                textDecoration: "none",
                color: "inherit",
                display: "flex",
                gap: 10,
                padding: "14px 16px",
                borderRadius: "var(--radius-md)",
                background: n.readAt ? "transparent" : "var(--color-action-secondary)",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: n.readAt ? "transparent" : "var(--color-action-primary)",
                  flexShrink: 0,
                  marginTop: 4,
                }}
              />
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontWeight: n.readAt ? 500 : 600, color: n.readAt ? "var(--color-text-secondary)" : "var(--color-text-primary)" }}>
                  {n.title}
                </span>
                <span style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
                  {n.type} · {new Date(n.createdAt).toLocaleString()}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </NavShell>
  );
}

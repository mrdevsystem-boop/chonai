export interface NotificationRowData {
  id: string;
  title: string;
  body: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationRow({ notification }: { notification: NotificationRowData }) {
  return (
    <div
      style={{
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
        background: notification.readAt ? "transparent" : "var(--color-action-secondary)",
      }}
    >
      <div style={{ fontWeight: notification.readAt ? 400 : 600 }}>{notification.title}</div>
      {notification.body && (
        <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>{notification.body}</div>
      )}
      <div style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>
        {new Date(notification.createdAt).toLocaleString()}
      </div>
    </div>
  );
}

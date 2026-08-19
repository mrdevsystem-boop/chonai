export interface EventRowData {
  id: string;
  title: string;
  startAt: string;
  endAt: string | null;
  attendeeIds?: string[];
}

function formatTimeRange(startAt: string, endAt: string | null): string {
  const start = new Date(startAt);
  const startLabel = start.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  if (!endAt) return startLabel;
  const end = new Date(endAt);
  const endLabel = end.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return `${startLabel} – ${endLabel}`;
}

/** Props per COMPONENT_SPEC.md: title, startAt, endAt, attendees, onPress. */
export function EventRow({ event, onPress }: { event: EventRowData; onPress?: () => void }) {
  return (
    <div
      onClick={onPress}
      role={onPress ? "button" : undefined}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
        cursor: onPress ? "pointer" : undefined,
        minHeight: 56,
      }}
    >
      <div>
        <div style={{ fontWeight: 500 }}>{event.title}</div>
        {/* Time range read as a single accessible label, not two separate fragments — COMPONENT_SPEC.md */}
        <div aria-label={formatTimeRange(event.startAt, event.endAt)} style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
          {formatTimeRange(event.startAt, event.endAt)}
        </div>
      </div>
      {event.attendeeIds && event.attendeeIds.length > 0 && (
        <span style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>{event.attendeeIds.length} người tham gia</span>
      )}
    </div>
  );
}

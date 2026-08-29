"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { EventRow, EventRowData } from "../../components/EventRow";
import { Button, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { Modal } from "../../components/Modal";
import { DatePicker } from "../../components/DatePicker";
import { TimePicker } from "../../components/TimePicker";
import { MemberPicker, PickableMember } from "../../components/MemberPicker";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: calendar (route /calendar) — GET /calendar/events.
 *
 * P0 fix (LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md): canonical
 * `User Web.dc.html#calendar` requires "Nhấp sự kiện" → "Edit Event
 * (Modal, edit mode)", and `#createEvent`'s own purpose states "Tạo HOẶC
 * sửa sự kiện — cùng một Modal cho cả hai (đã duyệt C4, không có Event
 * Detail riêng)" — one Modal serves both create and edit, no separate
 * detail screen/route. `EventRow` was simply never given an `onPress`, so
 * clicking an event did nothing. Edit/Delete use the already-approved,
 * already-implemented `PATCH /calendar/events/:id` /
 * `DELETE /calendar/events/:id` (apps/api/src/calendar/calendar.controller.ts)
 * — no backend change.
 */
export default function CalendarPage() {
  const { family } = useCurrentFamily();
  const [events, setEvents] = useState<EventRowData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventRowData | "new" | null>(null);
  const [members, setMembers] = useState<PickableMember[]>([]);

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<EventRowData[]>(`/calendar/events?familyId=${family.id}`)
      .then(setEvents)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }

  useEffect(load, [family]);

  async function openModal(target: EventRowData | "new") {
    if (family) {
      const m = await apiFetch<PickableMember[]>(`/families/${family.id}/members`);
      setMembers(m);
    }
    if (target === "new") {
      setEditingEvent("new");
      return;
    }
    // GET /calendar/events (list) omits attendeeIds; GET /calendar/events/:id
    // includes it — fetch the detail so the edit modal pre-fills attendees.
    const detail = await apiFetch<EventRowData>(`/calendar/events/${target.id}`);
    setEditingEvent(detail);
  }

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Lịch</h1>
        {family && <Button onClick={() => openModal("new")}>+ Tạo sự kiện</Button>}
      </div>
      {!events && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {events && events.length === 0 && <EmptyState message="Chưa có sự kiện nào." />}
      {events && events.map((e) => <EventRow key={e.id} event={e} onPress={() => openModal(e)} />)}

      {editingEvent && family && (
        <EventModal
          familyId={family.id}
          members={members}
          event={editingEvent === "new" ? null : editingEvent}
          onClose={() => setEditingEvent(null)}
          onSaved={() => {
            setEditingEvent(null);
            load();
          }}
        />
      )}
    </NavShell>
  );
}

function toDateInput(iso: string): string {
  return iso.slice(0, 10);
}
function toTimeInput(iso: string): string {
  return new Date(iso).toTimeString().slice(0, 5);
}

function EventModal({
  familyId,
  members,
  event,
  onClose,
  onSaved,
}: {
  familyId: string;
  members: PickableMember[];
  event: EventRowData | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = event !== null;
  const [title, setTitle] = useState(event?.title ?? "");
  const [date, setDate] = useState(event ? toDateInput(event.startAt) : new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(event ? toTimeInput(event.startAt) : "18:00");
  const [attendeeIds, setAttendeeIds] = useState<string[]>(event?.attendeeIds ?? []);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const startAt = new Date(`${date}T${time}:00`).toISOString();
      if (isEdit) {
        await apiFetch(`/calendar/events/${event.id}`, { method: "PATCH", body: JSON.stringify({ title, startAt, attendeeIds }) });
      } else {
        await apiFetch("/calendar/events", { method: "POST", body: JSON.stringify({ familyId, title, startAt, attendeeIds }) });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function onDelete() {
    if (!event) return;
    setLoading(true);
    setError(null);
    try {
      await apiFetch(`/calendar/events/${event.id}`, { method: "DELETE" });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <Modal title={isEdit ? "Sửa sự kiện" : "Tạo sự kiện"} onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        {/* Final Design Audit: was a raw <input> hand-copying Input's
            border/radius/padding but missing width:100%, the touch-target
            min-height, font tokens, and — most significantly — the focus
            ring / chonai-input class entirely. */}
        <Input placeholder="Tiêu đề" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
          <DatePicker value={date} onChange={setDate} />
          <TimePicker value={time} onChange={setTime} />
        </div>
        <MemberPicker members={members} selected={attendeeIds} onChange={setAttendeeIds} />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}

        {!confirmDelete && (
          <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
            <Button type="submit" disabled={loading}>
              {loading ? "Đang lưu..." : isEdit ? "Cập nhật" : "Tạo"}
            </Button>
            {isEdit && (
              <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)} disabled={loading}>
                Xoá
              </Button>
            )}
          </div>
        )}

        {confirmDelete && (
          <div style={{ padding: "var(--spacing-16)", border: "1px solid var(--color-status-error)", borderRadius: "var(--radius-md)" }}>
            <p>Xoá sự kiện này? Không thể hoàn tác.</p>
            <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
              <Button type="button" variant="destructive" onClick={onDelete} disabled={loading}>
                {loading ? "Đang xoá..." : "Xác nhận xoá"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={loading}>
                Huỷ
              </Button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

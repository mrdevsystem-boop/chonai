"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { EventRow, EventRowData } from "../../components/EventRow";
import { Button, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { Modal } from "../../components/Modal";
import { DatePicker } from "../../components/DatePicker";
import { TimePicker } from "../../components/TimePicker";
import { MemberPicker, PickableMember } from "../../components/MemberPicker";
import { NavShell } from "../../components/NavShell";

/** Screen: calendar (route /calendar) — GET /calendar/events. */
export default function CalendarPage() {
  const { family } = useCurrentFamily();
  const [events, setEvents] = useState<EventRowData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [members, setMembers] = useState<PickableMember[]>([]);

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<EventRowData[]>(`/calendar/events?familyId=${family.id}`)
      .then(setEvents)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }

  useEffect(load, [family]);

  async function openCreate() {
    if (family) {
      const m = await apiFetch<PickableMember[]>(`/families/${family.id}/members`);
      setMembers(m);
    }
    setShowCreate(true);
  }

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: 20 }}>Lịch</h1>
        {family && <Button onClick={openCreate}>+ Tạo sự kiện</Button>}
      </div>
      {!events && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {events && events.length === 0 && <EmptyState message="Chưa có sự kiện nào." />}
      {events && events.map((e) => <EventRow key={e.id} event={e} />)}

      {showCreate && family && (
        <CreateEventModal
          familyId={family.id}
          members={members}
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </NavShell>
  );
}

function CreateEventModal({
  familyId,
  members,
  onClose,
  onCreated,
}: {
  familyId: string;
  members: PickableMember[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("18:00");
  const [attendeeIds, setAttendeeIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const startAt = new Date(`${date}T${time}:00`).toISOString();
      await apiFetch("/calendar/events", { method: "POST", body: JSON.stringify({ familyId, title, startAt, attendeeIds }) });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Tạo sự kiện" onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <input
          placeholder="Tiêu đề"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)" }}
        />
        <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
          <DatePicker value={date} onChange={setDate} />
          <TimePicker value={time} onChange={setTime} />
        </div>
        <MemberPicker members={members} selected={attendeeIds} onChange={setAttendeeIds} />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang tạo..." : "Tạo"}
        </Button>
      </form>
    </Modal>
  );
}

"use client";
import { useEffect, useState } from "react";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { Modal } from "../../components/Modal";
import { NavShell } from "../../components/NavShell";

interface EventRow {
  id: string;
  title: string;
  startAt: string;
  familyId: string;
}
interface EventDetail extends EventRow {
  description: string | null;
  attendeeIds: string[];
}

/** Screen: calendar — GET /admin/calendar/events. PLATFORM_VIEWER+, read-only. */
export default function AdminCalendarPage() {
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<EventDetail | null>(null);

  useEffect(() => {
    adminApiFetch<EventRow[]>("/admin/calendar/events")
      .then(setEvents)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  async function openDetail(id: string) {
    const d = await adminApiFetch<EventDetail>(`/admin/calendar/events/${id}`);
    setDetail(d);
  }

  const filtered = events?.filter((e) => e.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Calendar</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm sự kiện..." />
      </div>
      {!events && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có sự kiện." />}
      {/* Final Product Conformance Gate: same overflow-wrapper gap already
          fixed on Tasks/AI/Checklists/Shopping/Audit Logs (Phase 7) — see
          Users' identical comment for the live measurement that proved
          this silently hid real columns rather than just looking cramped. */}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id} onClick={() => openDetail(e.id)} style={{ cursor: "pointer" }}>
                  <td>{e.title}</td>
                  <td>{new Date(e.startAt).toLocaleString("vi-VN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <Modal title={detail.title} onClose={() => setDetail(null)}>
          <p>{new Date(detail.startAt).toLocaleString("vi-VN")}</p>
          {detail.description && <p>{detail.description}</p>}
          <p style={{ color: "var(--color-text-tertiary)" }}>{detail.attendeeIds.length} người tham gia</p>
        </Modal>
      )}
    </NavShell>
  );
}

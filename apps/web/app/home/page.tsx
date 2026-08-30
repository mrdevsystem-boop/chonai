"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { TaskRow, TaskRowData } from "../../components/TaskRow";
import { EventRow, EventRowData } from "../../components/EventRow";
import { AISuggestion } from "../../components/AISuggestion";
import { EmptyState, ErrorState, Skeleton, Card } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: home (Slice 05) — extends the Slice 01 family-daily-overview
 * reads (GET /tasks?due=today, GET /notifications?unread=true) with the
 * approved cross-pillar teaser content (GET /ai/suggestions,
 * GET /calendar/events?range=today). Web's `home` was always meant to
 * serve both roles (no trangChu/home split here — that split is Mobile-only,
 * per Slice 05 Decision A).
 *
 * Local Product Completion Phase (2026-08-22): the Deal/Doanh nghiệp
 * teaser cards below used to say "Sắp ra mắt" — stale since Slice 06/07
 * shipped both pillars as real, functional pages (`/deal`,
 * `/settings/business`) elsewhere in this same app
 * (LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md §3). Both now link there.
 */
export default function HomePage() {
  const router = useRouter();
  const { family, loading: familyLoading, error: familyError, isAuthenticated } = useCurrentFamily({ allowGuest: true });
  const [tasks, setTasks] = useState<TaskRowData[] | null>(null);
  const [events, setEvents] = useState<EventRowData[] | null>(null);
  const [suggestions, setSuggestions] = useState<{ text: string }[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!family) return;
    Promise.all([
      apiFetch<TaskRowData[]>(`/tasks?familyId=${family.id}&due=today`),
      apiFetch<unknown[]>("/notifications?unread=true"),
      apiFetch<EventRowData[]>(`/calendar/events?familyId=${family.id}&range=today`),
      apiFetch<{ text: string }[]>(`/ai/suggestions?familyId=${family.id}`),
    ])
      .then(([t, n, e, s]) => {
        setTasks(t);
        setUnreadCount(n.length);
        setEvents(e);
        setSuggestions(s);
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"));
  }, [family]);

  return (
    <NavShell unreadCount={unreadCount}>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Trang chủ</h1>
      {(familyLoading || (family && !tasks && !error)) && (
        <div style={{ padding: "var(--spacing-16)" }}>
          <Skeleton />
        </div>
      )}
      {(familyError || error) && <ErrorState message={familyError ?? error ?? ""} />}
      {/*
        Phase 7B (public-access audit, Owner decision 2026-08-30): guest
        (no session) and "logged in, zero families" are different states
        and need different copy — the old single EmptyState branch used
        the logged-in wording for both, which is misleading for a guest
        who was never asked to log in. No canonical copy exists for this
        new guest state (it couldn't be reached before this pass), so this
        is new but minimal text using only the existing action-primary
        link pattern already used elsewhere in this file (see "Xem tất cả
        nhiệm vụ →" below) — no new color/spacing/component invented.
      */}
      {!isAuthenticated && !familyLoading && (
        <EmptyState message="Đăng nhập để xem việc, sự kiện và gợi ý dành riêng cho gia đình bạn." />
      )}
      {isAuthenticated && family === null && !familyLoading && <EmptyState message="Bạn chưa thuộc gia đình nào." />}
      {!isAuthenticated && !familyLoading && (
        <div style={{ padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          {/* FINAL OWNER GATE: live-caught — this link measured 20px,
              under COMPONENT_SPEC.md's canonical 44px touch target. Same
              `--touch-target-min` token used everywhere else in this
              codebase (Admin's cross-nav links, NavShell's own items). */}
          <Link
            href="/auth/login"
            style={{ display: "inline-flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
          >
            Đăng nhập →
          </Link>
        </div>
      )}

      {/*
        User Web.dc.html#home responsive: "CSS grid with auto-fit/minmax:
        two columns (tasks+events / AI+family snapshot) on desktop, single
        column on tablet/mobile — same content, no business-logic change."
        auto-fit/minmax(300px,1fr) collapses to 1 column once the viewport
        can't fit two 300px tracks side by side (never forces horizontal
        overflow on real phone widths), matching that rule without a
        hardcoded breakpoint duplicating NavShell's own.
      */}
      {(tasks || family) && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "var(--spacing-16)",
            padding: "0 var(--spacing-16) var(--spacing-16)",
            alignItems: "start",
          }}
        >
          <div>
            {tasks && (
              <>
                {tasks.length === 0 && <EmptyState message="Không có việc nào hôm nay." />}
                {tasks.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
                {events && events.map((e) => <EventRow key={e.id} event={e} />)}
                <Link href="/tasks" style={{ display: "block", paddingTop: "var(--spacing-16)", color: "var(--color-action-primary)" }}>
                  Xem tất cả nhiệm vụ →
                </Link>
              </>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
            {suggestions.length > 0 && (
              <div style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap" }}>
                {suggestions.map((s, i) => (
                  <AISuggestion key={i} text={s.text} onPress={() => router.push("/ai")} />
                ))}
              </div>
            )}

            {family && (
              <>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)" }}>DEAL DÀNH CHO BẠN</div>
                <Link href="/deal" style={{ textDecoration: "none", color: "inherit" }}>
                  <Card>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>Deal Radar</div>
                        <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Theo dõi giá, cảnh báo khi có deal tốt</div>
                      </div>
                      <span>→</span>
                    </div>
                  </Card>
                </Link>

                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)", marginTop: "var(--spacing-12)" }}>
                  DOANH NGHIỆP
                </div>
                <Link href="/settings/business" style={{ textDecoration: "none", color: "inherit" }}>
                  <Card>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>Doanh nghiệp</div>
                        <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>Giải pháp phần mềm cho doanh nghiệp của bạn</div>
                      </div>
                      <span>→</span>
                    </div>
                  </Card>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </NavShell>
  );
}

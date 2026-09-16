"use client";
import { useEffect, useState } from "react";
import { adminApiFetch } from "../../lib/api";
import { Card, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

interface Summary {
  userCount: number;
  familyCount: number;
  taskCount: number;
}

/** Screen: dashboard — GET /admin/dashboard/summary. PLATFORM_VIEWER+. */
export default function DashboardPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<Summary>("/admin/dashboard/summary")
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  return (
    <NavShell>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Tổng quan</h1>
      {!summary && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {summary && (
        <div style={{ display: "flex", gap: "var(--spacing-16)", padding: "var(--spacing-16)" }}>
          <Card>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{summary.userCount}</div>
            <div>Người dùng</div>
          </Card>
          <Card>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{summary.familyCount}</div>
            <div>Gia đình</div>
          </Card>
          <Card>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{summary.taskCount}</div>
            <div>Công việc</div>
          </Card>
        </div>
      )}
    </NavShell>
  );
}

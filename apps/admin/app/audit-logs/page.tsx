"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { NavShell } from "../../components/NavShell";

interface AuditLogRow {
  id: string;
  actorUserId: string | null;
  actorType: "USER" | "ADMIN" | "SYSTEM";
  action: string;
  resourceType: string;
  resourceId: string | null;
  familyId: string | null;
  createdAt: string;
}

/** Screen: auditLogs (route /audit-logs) — GET /admin/audit-logs. PLATFORM_VIEWER+, append-only, no edit/delete surface (C17). */
export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    adminApiFetch<AuditLogRow[]>("/admin/audit-logs")
      .then(setLogs)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  const filtered = logs?.filter(
    (l) =>
      l.action.toLowerCase().includes(query.toLowerCase()) ||
      l.resourceType.toLowerCase().includes(query.toLowerCase()) ||
      (l.resourceId ?? "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Nhật ký hoạt động</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo hành động, đối tượng..." />
      </div>
      {!logs && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có audit log." />}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 800 }}>
            <thead>
              <tr>
                <th>Hành động</th>
                <th>Đối tượng</th>
                <th>Người thực hiện</th>
                <th>Gia đình</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/audit-logs/${l.id}`}>{l.action}</Link>
                  </td>
                  <td>
                    {l.resourceType}
                    {l.resourceId ? ` (${l.resourceId.slice(0, 8)}…)` : ""}
                  </td>
                  <td>
                    {l.actorType}
                    {l.actorUserId ? ` ${l.actorUserId.slice(0, 8)}…` : ""}
                  </td>
                  <td>{l.familyId ? `${l.familyId.slice(0, 8)}…` : "—"}</td>
                  <td>{new Date(l.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

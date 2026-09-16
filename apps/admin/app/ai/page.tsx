"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { NavShell } from "../../components/NavShell";
import { AiActionState, STATE_LABEL } from "../../components/AIActionCard";

interface AiActionRow {
  id: string;
  title: string;
  actionType: string;
  status: AiActionState;
  familyId: string;
  createdAt: string;
}

/** Screen: ai (route /ai) — GET /admin/ai/actions. PLATFORM_VIEWER+, read-only, no raw conversation/model-provider exposure (C15). */
export default function AdminAiActionsPage() {
  const [actions, setActions] = useState<AiActionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    adminApiFetch<AiActionRow[]>("/admin/ai/actions")
      .then(setActions)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  const filtered = actions?.filter(
    (a) => a.title.toLowerCase().includes(query.toLowerCase()) || a.actionType.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Hành động AI</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm theo tiêu đề, loại hành động..." />
      </div>
      {!actions && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có AI action nào." />}
      {/* Phase 7: Round 1's Design Gap Matrix flagged this specific table as
          the real-risk one ("Missing horizontal-scroll safety net on a
          genuinely wide table" — 4 columns, P1). minWidth:640 matches
          Tasks' own already-approved 4-column sizing. */}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Loại</th>
                <th>Trạng thái</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/ai/${a.id}`}>{a.title}</Link>
                  </td>
                  <td>{a.actionType}</td>
                  <td>{STATE_LABEL[a.status]}</td>
                  <td>{new Date(a.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

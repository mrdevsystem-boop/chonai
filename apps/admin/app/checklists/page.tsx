"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { NavShell } from "../../components/NavShell";

interface ChecklistRow {
  id: string;
  title: string;
  familyId: string;
}

/** Screen: checklists — GET /admin/checklists. PLATFORM_VIEWER+, read-only. */
export default function AdminChecklistsPage() {
  const [checklists, setChecklists] = useState<ChecklistRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    adminApiFetch<ChecklistRow[]>("/admin/checklists")
      .then(setChecklists)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  const filtered = checklists?.filter((c) => c.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Checklists</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm checklist..." />
      </div>
      {!checklists && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có checklist." />}
      {/* Phase 7: same overflow-wrapper gap already fixed on Audit Logs/Tasks
          (Round 2) — a single-column table has no forced minWidth (nothing
          to protect against besides the text itself, which overflowX:auto
          already covers), but the wrapper is still applied for consistency
          with every other Admin list screen. */}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Tên</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/checklists/${c.id}`}>{c.title}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

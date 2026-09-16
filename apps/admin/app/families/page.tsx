"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

interface FamilyRow {
  id: string;
  name: string;
  createdAt: string;
}

/** Screen: families — GET /admin/families. Read-only (C16). */
export default function FamiliesPage() {
  const [families, setFamilies] = useState<FamilyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<FamilyRow[]>("/admin/families")
      .then(setFamilies)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  return (
    <NavShell>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Gia đình</h1>
      {!families && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {families && families.length === 0 && <EmptyState message="Không có gia đình nào." />}
      {/* Final Product Conformance Gate: same overflow-wrapper gap already
          fixed on Tasks/AI/Checklists/Shopping/Audit Logs (Phase 7) — see
          Users' identical comment for the live measurement that proved
          this silently hid real columns rather than just looking cramped. */}
      {families && families.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Tên</th>
                <th>Ngày tạo</th>
              </tr>
            </thead>
            <tbody>
              {families.map((f) => (
                <tr key={f.id}>
                  <td>
                    <Link href={`/families/${f.id}`}>{f.name}</Link>
                  </td>
                  <td>{new Date(f.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

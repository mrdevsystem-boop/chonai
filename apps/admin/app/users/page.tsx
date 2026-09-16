"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

interface UserRow {
  id: string;
  phone: string;
  displayName: string | null;
  createdAt: string;
}

/** Screen: users — GET /admin/users. Read-only (C16). */
export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<UserRow[]>("/admin/users")
      .then(setUsers)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  return (
    <NavShell>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", padding: "var(--spacing-16)" }}>Người dùng</h1>
      {!users && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {users && users.length === 0 && <EmptyState message="Không có người dùng nào." />}
      {/* Final Product Conformance Gate: live-caught at 375px — this table
          had no overflow wrapper, unlike Tasks/AI/Checklists/Shopping/Audit
          Logs (already fixed, Phase 7). Without it, the table silently
          overflowed its flex-item parent (measured 374.875px table vs.
          175.2px parent) with no page-level scrollbar to reveal it —
          real columns (Phone, Joined) were rendered but unreachable, not
          just visually cramped. Same established pattern as those 5 pages,
          `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §8: "tables degrade to
          horizontal scroll below tablet width". */}
      {users && users.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 480 }}>
            <thead>
              <tr>
                <th>Tên</th>
                <th>Số điện thoại</th>
                <th>Ngày tham gia</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link href={`/users/${u.id}`}>{u.displayName ?? "(chưa có tên)"}</Link>
                  </td>
                  <td>{u.phone}</td>
                  <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </NavShell>
  );
}

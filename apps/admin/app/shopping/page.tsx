"use client";
import { useEffect, useState } from "react";
import { adminApiFetch } from "../../lib/api";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { SearchInput } from "../../components/SearchInput";
import { Modal } from "../../components/Modal";
import { NavShell } from "../../components/NavShell";

interface ShoppingListRow {
  id: string;
  name: string;
  familyId: string;
}
interface ShoppingItemRow {
  id: string;
  name: string;
  quantity: string | null;
  status: string;
}
interface ShoppingListDetail extends ShoppingListRow {
  items: ShoppingItemRow[];
}

/** Matches apps/web/components/ShoppingItem.tsx's statusLabel map verbatim, for cross-app consistency. */
const STATUS_LABEL: Record<string, string> = {
  NEEDED: "Cần mua",
  IN_CART: "Trong giỏ",
  PURCHASED: "Đã mua",
  CANCELLED: "Đã hủy",
};

/** Screen: shopping — GET /admin/shopping. Family Shopping List, not the CHỌNAI Shopping pillar. Read-only. */
export default function AdminShoppingPage() {
  const [lists, setLists] = useState<ShoppingListRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<ShoppingListDetail | null>(null);

  useEffect(() => {
    adminApiFetch<ShoppingListRow[]>("/admin/shopping")
      .then(setLists)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, []);

  async function openDetail(id: string) {
    const d = await adminApiFetch<ShoppingListDetail>(`/admin/shopping/${id}`);
    setDetail(d);
  }

  const filtered = lists?.filter((l) => l.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Mua sắm</h1>
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm danh sách..." />
      </div>
      {!lists && !error && <Skeleton />}
      {error && <ErrorState message={error} />}
      {filtered && filtered.length === 0 && <EmptyState message="Không có danh sách." />}
      {/* Phase 7: same overflow-wrapper gap already fixed on Audit Logs/Tasks
          (Round 2) — see Checklists' identical comment for why no minWidth
          is forced on this single-column table. */}
      {filtered && filtered.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Tên</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id} onClick={() => openDetail(l.id)} style={{ cursor: "pointer" }}>
                  <td>{l.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <Modal title={detail.name} onClose={() => setDetail(null)}>
          <ul>
            {detail.items.map((item) => (
              <li key={item.id}>
                {item.name} {item.quantity ? `(${item.quantity})` : ""} — {STATUS_LABEL[item.status] ?? item.status}
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </NavShell>
  );
}

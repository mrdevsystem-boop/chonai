"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { ShoppingItemRow, ShoppingItemData } from "../../components/ShoppingItem";
import { Button, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { Modal } from "../../components/Modal";
import { NavShell } from "../../components/NavShell";

interface ShoppingListSummary {
  id: string;
  name: string;
}

interface ShoppingListData extends ShoppingListSummary {
  items: ShoppingItemData[];
}

/**
 * Screen: shopping (route /shopping) — GET /shopping/lists, GET /shopping/lists/:id.
 * Family Shopping List, not the CHỌNAI Shopping pillar.
 *
 * "Shopping Needed/Purchased" + "no list switcher" fix
 * (LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md, Round 3):
 * `family-os-mvp-spec/docs/API.md` §Shopping approves `GET/POST
 * /shopping/lists` (plural) as the list-of-lists endpoint — the backend
 * already supports multiple lists per family; this screen only ever
 * fetched `lists[0]`. `User Web.dc.html#shopping.responsive` requires
 * "Two-column (Needed / Purchased side by side) on desktop, stacked
 * sections on tablet/mobile" — items were rendered as one flat list.
 * Both fixed here; no backend change (both endpoints already existed).
 */
export default function ShoppingPage() {
  const { family } = useCurrentFamily();
  const [lists, setLists] = useState<ShoppingListSummary[] | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [list, setList] = useState<ShoppingListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function loadLists() {
    if (!family) return;
    setError(null);
    try {
      const summaries = await apiFetch<ShoppingListSummary[]>(`/shopping/lists?familyId=${family.id}`);
      setLists(summaries);
      setActiveListId((prev) => prev ?? summaries[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu");
    }
  }

  async function loadActiveList() {
    if (!activeListId) {
      setList(null);
      return;
    }
    try {
      const detail = await apiFetch<ShoppingListData>(`/shopping/lists/${activeListId}`);
      setList(detail);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu");
    }
  }

  useEffect(() => {
    loadLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family]);

  useEffect(() => {
    loadActiveList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeListId]);

  async function createList() {
    if (!family) return;
    await apiFetch("/shopping/lists", { method: "POST", body: JSON.stringify({ familyId: family.id, name: "Danh sách mua sắm" }) });
    loadLists();
  }

  async function setItemStatus(itemId: string, status: ShoppingItemData["status"]) {
    await apiFetch(`/shopping/items/${itemId}`, { method: "PATCH", body: JSON.stringify({ status }) });
    loadActiveList();
  }

  const needed = list?.items.filter((i) => i.status !== "PURCHASED") ?? [];
  const purchased = list?.items.filter((i) => i.status === "PURCHASED") ?? [];

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Mua sắm</h1>
        {list && <Button onClick={() => setShowAdd(true)}>+ Thêm</Button>}
      </div>

      {lists === null && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={loadLists} />}

      {lists && lists.length > 1 && (
        <div style={{ display: "flex", gap: "var(--spacing-8)", flexWrap: "wrap", padding: "0 var(--spacing-16) var(--spacing-16)" }}>
          {lists.map((l) => (
            <button
              key={l.id}
              onClick={() => setActiveListId(l.id)}
              style={{
                height: 32,
                padding: "0 var(--spacing-12)",
                borderRadius: "var(--radius-pill)",
                border: "none",
                background: activeListId === l.id ? "var(--color-text-primary)" : "var(--color-background-secondary)",
                color: activeListId === l.id ? "var(--color-text-inverse)" : "var(--color-text-secondary)",
                fontWeight: 600,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {l.name}
            </button>
          ))}
        </div>
      )}

      {lists && lists.length === 0 && (
        <>
          <EmptyState message="Gia đình chưa có danh sách mua sắm." />
          <div style={{ padding: "0 var(--spacing-16)" }}>
            <Button onClick={createList}>Tạo danh sách</Button>
          </div>
        </>
      )}

      {lists && lists.length > 0 && !list && <Skeleton />}

      {list && list.items.length === 0 && <EmptyState message="Danh sách trống." />}

      {list && list.items.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "var(--spacing-16)",
            padding: "0 var(--spacing-16)",
            alignItems: "start",
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)", padding: "var(--spacing-8) 0" }}>
              CẦN MUA
            </div>
            {needed.length === 0 && <EmptyState message="Không còn mục cần mua." />}
            {needed.map((item) => (
              <ShoppingItemRow key={item.id} item={item} onToggle={() => setItemStatus(item.id, "PURCHASED")} />
            ))}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)", padding: "var(--spacing-8) 0" }}>
              ĐÃ MUA
            </div>
            {purchased.length === 0 && <EmptyState message="Chưa mua mục nào." />}
            {purchased.map((item) => (
              <ShoppingItemRow key={item.id} item={item} onToggle={() => setItemStatus(item.id, "NEEDED")} />
            ))}
          </div>
        </div>
      )}

      {showAdd && list && (
        <AddItemModal listId={list.id} onClose={() => setShowAdd(false)} onAdded={() => { setShowAdd(false); loadActiveList(); }} />
      )}
    </NavShell>
  );
}

function AddItemModal({ listId, onClose, onAdded }: { listId: string; onClose: () => void; onAdded: () => void }) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch(`/shopping/lists/${listId}/items`, { method: "POST", body: JSON.stringify({ name, quantity: quantity || undefined }) });
      onAdded();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Thêm mục" onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        {/* Final Design Audit: same bug class fixed on Calendar/Checklists'
            equivalent modal inputs — raw <input>s, missing width/font
            tokens and the focus ring entirely. */}
        <Input placeholder="Tên mặt hàng" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input placeholder="Số lượng (vd. 2 hộp)" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang thêm..." : "Thêm"}
        </Button>
      </form>
    </Modal>
  );
}

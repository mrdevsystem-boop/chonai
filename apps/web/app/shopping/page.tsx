"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { ShoppingItemRow, ShoppingItemData } from "../../components/ShoppingItem";
import { Button, EmptyState, ErrorState, Skeleton } from "../../components/ui";
import { Modal } from "../../components/Modal";
import { NavShell } from "../../components/NavShell";

interface ShoppingListData {
  id: string;
  name: string;
  items: ShoppingItemData[];
}

/** Screen: shopping (route /shopping) — GET /shopping/lists/:id. Family Shopping List, not the CHỌNAI Shopping pillar. */
export default function ShoppingPage() {
  const { family } = useCurrentFamily();
  const [list, setList] = useState<ShoppingListData | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function load() {
    if (!family) return;
    setError(null);
    try {
      const lists = await apiFetch<{ id: string; name: string }[]>(`/shopping/lists?familyId=${family.id}`);
      if (lists.length === 0) {
        setList(null);
        return;
      }
      const detail = await apiFetch<ShoppingListData>(`/shopping/lists/${lists[0].id}`);
      setList(detail);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to load");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family]);

  async function createList() {
    if (!family) return;
    await apiFetch("/shopping/lists", { method: "POST", body: JSON.stringify({ familyId: family.id, name: "Danh sách mua sắm" }) });
    load();
  }

  async function completeItem(itemId: string) {
    await apiFetch(`/shopping/items/${itemId}/complete`, { method: "POST" });
    load();
  }

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: 20 }}>Mua sắm</h1>
        {list && <Button onClick={() => setShowAdd(true)}>+ Thêm</Button>}
      </div>
      {list === undefined && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {list === null && (
        <EmptyState message="Gia đình chưa có danh sách mua sắm." />
      )}
      {list === null && (
        <div style={{ padding: "0 var(--spacing-16)" }}>
          <Button onClick={createList}>Tạo danh sách</Button>
        </div>
      )}
      {list && list.items.length === 0 && <EmptyState message="Danh sách trống." />}
      {list &&
        list.items.map((item) => (
          <ShoppingItemRow key={item.id} item={item} onToggle={() => completeItem(item.id)} />
        ))}

      {showAdd && list && (
        <AddItemModal listId={list.id} onClose={() => setShowAdd(false)} onAdded={() => { setShowAdd(false); load(); }} />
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
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Thêm mục" onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <input
          placeholder="Tên mặt hàng"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)" }}
        />
        <input
          placeholder="Số lượng (vd. 2 hộp)"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)" }}
        />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang thêm..." : "Thêm"}
        </Button>
      </form>
    </Modal>
  );
}

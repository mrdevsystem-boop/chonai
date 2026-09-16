"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "../../../lib/api";
import { ChecklistItemRow, ChecklistItemData } from "../../../components/ChecklistItem";
import { Button, EmptyState, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface ChecklistDetail {
  id: string;
  title: string;
  items: ChecklistItemData[];
}

/** Screen: checklistDetail (route /checklists/[id]) — GET/POST items, complete. */
export default function ChecklistDetailPage() {
  const params = useParams<{ id: string }>();
  const [checklist, setChecklist] = useState<ChecklistDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState("");

  function load() {
    setError(null);
    apiFetch<ChecklistDetail>(`/checklists/${params.id}`)
      .then(setChecklist)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [params.id]);

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    await apiFetch(`/checklists/${params.id}/items`, { method: "POST", body: JSON.stringify({ label: newLabel }) });
    setNewLabel("");
    load();
  }

  async function completeItem(itemId: string) {
    await apiFetch(`/checklists/${params.id}/items/${itemId}/complete`, { method: "POST" });
    load();
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)", maxWidth: 480 }}>
        {!checklist && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {checklist && (
          <>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{checklist.title}</h1>
            {checklist.items.length === 0 && <EmptyState message="Chưa có mục nào." />}
            {checklist.items.map((item) => (
              <ChecklistItemRow key={item.id} item={item} onToggle={item.completedAt ? undefined : () => completeItem(item.id)} />
            ))}
            <form onSubmit={addItem} style={{ display: "flex", gap: "var(--spacing-8)", marginTop: "var(--spacing-16)" }}>
              <Input placeholder="Thêm mục mới" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
              <Button type="submit">Thêm</Button>
            </form>
          </>
        )}
      </div>
    </NavShell>
  );
}

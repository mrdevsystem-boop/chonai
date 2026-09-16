"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, ApiClientError } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { Button, Card, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { Modal } from "../../components/Modal";
import { NavShell } from "../../components/NavShell";

interface ChecklistData {
  id: string;
  title: string;
}

/** Screen: checklists (route /checklists) — GET /checklists. */
export default function ChecklistsPage() {
  const { family } = useCurrentFamily();
  const [checklists, setChecklists] = useState<ChecklistData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<ChecklistData[]>(`/checklists?familyId=${family.id}`)
      .then(setChecklists)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [family]);

  return (
    <NavShell>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Checklists</h1>
        {family && <Button onClick={() => setShowCreate(true)}>+ Tạo checklist</Button>}
      </div>
      {!checklists && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {checklists && checklists.length === 0 && <EmptyState message="Chưa có checklist nào." />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--spacing-16)", padding: "0 var(--spacing-16)" }}>
        {checklists?.map((c) => (
          <Link key={c.id} href={`/checklists/${c.id}`} style={{ textDecoration: "none", color: "inherit" }}>
            <Card>{c.title}</Card>
          </Link>
        ))}
      </div>

      {showCreate && family && (
        <CreateChecklistModal familyId={family.id} onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); load(); }} />
      )}
    </NavShell>
  );
}

function CreateChecklistModal({ familyId, onClose, onCreated }: { familyId: string; onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/checklists", { method: "POST", body: JSON.stringify({ familyId, title }) });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Tạo checklist" onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        {/* Final Design Audit: same bug class fixed on Calendar's equivalent
            create/edit modal — raw <input>, missing width/font tokens and
            the focus ring entirely. */}
        <Input placeholder="Tên checklist" value={title} onChange={(e) => setTitle(e.target.value)} required />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang tạo..." : "Tạo"}
        </Button>
      </form>
    </Modal>
  );
}

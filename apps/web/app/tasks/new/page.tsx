"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { useCurrentFamily } from "../../../lib/useCurrentFamily";
import { Button, Input } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

/** Screen: createTask — POST /tasks. */
export default function CreateTaskPage() {
  const router = useRouter();
  const { family } = useCurrentFamily();
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!family) return;
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/tasks", {
        method: "POST",
        body: JSON.stringify({ familyId: family.id, title, dueAt: dueAt ? new Date(dueAt).toISOString() : undefined }),
      });
      router.push("/tasks");
    } catch (err) {
      // preserves input on error, per Mobile/Web createTask screen spec
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <NavShell>
      <form onSubmit={onSubmit} style={{ maxWidth: 420, padding: "var(--spacing-24)", display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Tạo nhiệm vụ</h1>
        <Input placeholder="Tiêu đề" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading || !family}>
          {loading ? "Đang tạo..." : "Tạo"}
        </Button>
      </form>
    </NavShell>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { useCurrentFamily } from "../../../lib/useCurrentFamily";
import { Button, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

/** Screen: familySettings — PATCH/DELETE /families/:familyId. Owner-only (C13), backend-enforced. */
export default function FamilySettingsPage() {
  const router = useRouter();
  const { family, loading } = useCurrentFamily();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (family) setName(family.name);
  }, [family]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!family) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/families/${family.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!family) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/families/${family.id}`, { method: "DELETE" });
      router.push("/home");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: 20 }}>Cài đặt gia đình</h1>
        {loading && <Skeleton />}
        {error && <ErrorState message={error} />}
        {family && (
          <>
            <form onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
              <Button type="submit" disabled={busy}>Lưu</Button>
            </form>

            <div style={{ marginTop: "var(--spacing-32)", paddingTop: "var(--spacing-16)", borderTop: "1px solid var(--color-border-default)" }}>
              {!confirmingDelete ? (
                <Button disabled={busy} onClick={() => setConfirmingDelete(true)}>Xóa gia đình</Button>
              ) : (
                <div>
                  <p style={{ color: "var(--color-status-error)" }}>
                    Hành động này không thể hoàn tác. Bạn có chắc chắn?
                  </p>
                  <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
                    <Button disabled={busy} onClick={onDelete}>Xác nhận xóa</Button>
                    <Button disabled={busy} onClick={() => setConfirmingDelete(false)}>Hủy</Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </NavShell>
  );
}

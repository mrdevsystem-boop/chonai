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
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Cài đặt gia đình</h1>
        {loading && <Skeleton />}
        {error && <ErrorState message={error} />}
        {family && (
          <>
            <form onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
              <Button type="submit" disabled={busy}>Lưu</Button>
            </form>

            <div style={{ marginTop: "var(--spacing-32)", paddingTop: "var(--spacing-16)", borderTop: "1px solid var(--color-border-default)" }}>
              {/* Design conformance (Phase 5): these 3 buttons rendered as
                  the default ("primary", solid purple) variant — visually
                  identical to the safe "Lưu" action above, for an
                  irreversible delete. `apps/web/app/calendar/page.tsx` and
                  `apps/web/app/tasks/[id]/page.tsx` already established the
                  exact convention for this same "trigger→confirm/cancel"
                  delete shape (destructive trigger + destructive confirm +
                  ghost cancel) using this same Button component's existing
                  variants — this screen had simply never been given it. Not
                  a new variant, not a new color: reusing exactly what
                  Calendar/Tasks already do. */}
              {!confirmingDelete ? (
                <Button variant="destructive" disabled={busy} onClick={() => setConfirmingDelete(true)}>Xóa gia đình</Button>
              ) : (
                <div>
                  <p style={{ color: "var(--color-status-error)" }}>
                    Hành động này không thể hoàn tác. Bạn có chắc chắn?
                  </p>
                  {/* flexWrap: defensive parity with the same overflow bug
                      found and fixed on Admin's equivalent button rows in
                      Phase 4 (settings/change-password, settings) — this
                      row wasn't live-clicked here since it deletes the real
                      seeded "Gia đình UAT" family, but shares the exact
                      structure (unwrapped 2-button flex row, maxWidth:420
                      container) already confirmed safe at 375px on this
                      same page's sibling Change Password screen. */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-12)" }}>
                    <Button variant="destructive" disabled={busy} onClick={onDelete}>Xác nhận xóa</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => setConfirmingDelete(false)}>Hủy</Button>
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

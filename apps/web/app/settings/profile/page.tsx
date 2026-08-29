"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface Me {
  id: string;
  phone: string;
  displayName: string | null;
  avatar: string | null;
}

/**
 * Screen: profile (User Web.dc.html near-identical to Mobile.dc.html
 * `is.profile`) — GET /auth/me, PATCH /users/me. C3 (OPEN_ISSUES.md,
 * APPROVED): displayName is editable; phone is read-only (not part of the
 * approved PATCH /users/me scope). No avatar-upload flow exists in this
 * project (see UpdateMeDto) — the avatar circle shows initials only, same
 * documented deviation as Mobile's Profile screen.
 */
export default function ProfilePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<Me>("/auth/me")
      .then((data) => {
        setMe(data);
        setDisplayName(data.displayName ?? "");
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiFetch("/users/me", { method: "PATCH", body: JSON.stringify({ displayName: displayName.trim() }) });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  const initials = displayName.trim() ? displayName.trim()[0].toUpperCase() : "?";

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Hồ sơ</h1>
        {loading && <Skeleton />}
        {error && <ErrorState message={error} />}
        {me && (
          <form onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)", marginTop: "var(--spacing-16)" }}>
            <div
              style={{
                width: 80,
                height: 80,
                borderRadius: "50%",
                background: "var(--color-action-secondary)",
                color: "var(--color-action-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 28,
                fontWeight: 700,
              }}
            >
              {initials}
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Tên</span>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={120} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Số điện thoại</span>
              <Input value={me.phone} disabled />
            </label>
            {saved && <p style={{ color: "var(--color-status-success)" }}>Đã lưu.</p>}
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
          </form>
        )}
      </div>
    </NavShell>
  );
}

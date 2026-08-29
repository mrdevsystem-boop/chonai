"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, Input } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

/**
 * Screen: change-password (Phase 4, Authentication) — POST
 * /auth/change-password (authenticated, JwtAuthGuard). No canonical
 * `.dc.html` entry exists for this screen (same situation as
 * Register/Forgot/Reset — those were added under AUTH V1's own
 * Owner-approved email+password decision, which this screen completes).
 */
export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setConfirmError(null);
    if (newPassword !== confirmPassword) {
      setConfirmError("Mật khẩu xác nhận không khớp");
      return;
    }
    setLoading(true);
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setDone(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-16)" }}>
          Đổi mật khẩu
        </h1>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
          <Input
            type="password"
            label="Mật khẩu hiện tại"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            errorText={error ?? undefined}
            required
          />
          <Input
            type="password"
            label="Mật khẩu mới"
            helperText="Tối thiểu 8 ký tự"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />
          <Input
            type="password"
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            errorText={confirmError ?? undefined}
            minLength={8}
            required
          />
          {done && <span style={{ color: "var(--color-status-success)" }}>Đã đổi mật khẩu thành công.</span>}
          {/* flexWrap: defensive parity with the Admin copy of this page,
              where the equivalent row measurably overflowed at 375px (see
              Admin's own comment here) — Web didn't reproduce it (wider
              content column at the same viewport), but wrapping is a
              zero-risk safeguard, not a design change. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-12)" }}>
            <Button type="submit" disabled={loading}>
              {loading ? "Đang lưu..." : "Đổi mật khẩu"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.push("/settings")}>
              Quay lại
            </Button>
          </div>
        </form>
      </div>
    </NavShell>
  );
}

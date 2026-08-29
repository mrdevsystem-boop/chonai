"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearAdminToken, getCurrentAdminRole } from "../../lib/api";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: settings (Admin Web.dc.html `is.settings` block) — the canonical
 * mockup had only a static avatar/role display + Logout, no editable
 * fields. Phase 4 (Authentication, explicit Owner instruction) requires
 * Admin to have a real password-management path ("Không được chỉ có nút
 * Logout mà không có cách reset/change password") — this deliberately
 * supersedes that older mockup, the same way AUTH V1 superseded the
 * phone/OTP-only canonical login screen. See
 * lib/api.ts's getCurrentAdminRole() doc comment for why this does not call
 * a "GET /auth/me"-shaped endpoint.
 */
export default function AdminSettingsPage() {
  const router = useRouter();
  // role starts null on both server and first client render (localStorage
  // isn't available server-side) and is filled in after mount, so the
  // hydration pass always matches — see ADMIN_TASKS_NOTIFICATIONS
  // hydration-mismatch fix.
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    setRole(getCurrentAdminRole());
  }, []);

  function logout() {
    clearAdminToken();
    router.push("/login");
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-24)" }}>Cài đặt</h1>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--spacing-16)", marginBottom: "var(--spacing-24)" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              background: "var(--color-action-secondary)",
              color: "var(--color-action-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              fontWeight: 700,
            }}
          >
            A
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>Admin</div>
            {role && <div style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>{role}</div>}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-12)" }}>
          {/* Design conformance (Phase 4): Admin Web.dc.html §settings names
              components:["Avatar","Button"] — these two actions previously
              hand-copied Button's colors via inline style without the
              `chonai-btn`/`chonai-btn--variant` classes, so neither had any
              hover/focus-visible/disabled feedback (confirmed live:
              `className` was empty on both). Fixed by attaching the same
              classes the real Button component uses, so both pick up the
              shared, already-approved interactive states — no new colors
              or variants invented. `flexWrap` on this row and the
              avatar/name row above: live-caught at 375px — Admin's
              NavShell sidebar never collapses, so this narrow content
              column overflowed by 14px without it (same root cause as
              settings/change-password's own button row). */}
          <Link
            href="/settings/change-password"
            className="chonai-btn chonai-btn--secondary"
            style={{
              display: "inline-flex",
              alignItems: "center",
              textAlign: "center",
              borderRadius: "var(--radius-md)",
              padding: "var(--spacing-12) var(--spacing-20)",
              textDecoration: "none",
              fontWeight: 600,
            }}
          >
            Đổi mật khẩu
          </Link>
          <button
            onClick={logout}
            className="chonai-btn"
            style={{
              textAlign: "center",
              background: "none",
              border: "1px solid var(--color-status-error)",
              color: "var(--color-status-error)",
              borderRadius: "var(--radius-md)",
              padding: "var(--spacing-12) var(--spacing-20)",
              cursor: "pointer",
            }}
          >
            Đăng xuất
          </button>
        </div>
      </div>
    </NavShell>
  );
}

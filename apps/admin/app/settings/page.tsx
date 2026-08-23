"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearAdminToken, getCurrentAdminRole } from "../../lib/api";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: settings (Admin Web.dc.html `is.settings` block) — a static,
 * fully read-only screen: avatar + "Admin" label + role, then a Logout
 * button. No editable fields (Admin Web's mockup has none). See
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
        <h1 style={{ fontSize: 20, marginBottom: "var(--spacing-24)" }}>Cài đặt</h1>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--spacing-16)", marginBottom: "var(--spacing-24)" }}>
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
        <button
          onClick={logout}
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
    </NavShell>
  );
}

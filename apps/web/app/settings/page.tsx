"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearTokens } from "../../lib/api";
import { Card } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: settings (User Web.dc.html near-identical to Mobile.dc.html
 * `is.settings`) — GET /auth/me is only needed by the Profile sub-page.
 * "Thông báo đẩy" is a disabled toggle — no real push-notification
 * infrastructure exists in this project (same documented deviation as
 * Mobile's Settings screen). Ngôn ngữ/Giao diện are static info rows.
 */
export default function SettingsPage() {
  const router = useRouter();

  function logout() {
    clearTokens();
    router.push("/auth/login");
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480, display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
        <h1 style={{ fontSize: 20 }}>Cài đặt</h1>

        <Card>
          <Link href="/settings/profile" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Xem hồ sơ</span>
            <span>→</span>
          </Link>
        </Card>

        <Card>
          <Link href="/settings/business" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Doanh nghiệp</span>
            <span>→</span>
          </Link>
        </Card>

        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Thông báo đẩy</span>
            <input type="checkbox" checked={false} disabled aria-label="Thông báo đẩy (chưa khả dụng)" />
          </div>
        </Card>

        <Card>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Ngôn ngữ</span>
            <span style={{ color: "var(--color-text-tertiary)" }}>Tiếng Việt</span>
          </div>
        </Card>

        <Card>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Giao diện</span>
            <span style={{ color: "var(--color-text-tertiary)" }}>Hệ thống</span>
          </div>
        </Card>

        <Card>
          <Link href="/settings/ai-memory" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>AI &amp; Quyền riêng tư</span>
            <span>→</span>
          </Link>
        </Card>

        <Card>
          <Link href="/settings/preferences" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Sở thích &amp; thói quen</span>
            <span>→</span>
          </Link>
        </Card>

        <button
          onClick={logout}
          style={{
            marginTop: "var(--spacing-16)",
            textAlign: "center",
            background: "none",
            border: "1px solid var(--color-status-error)",
            color: "var(--color-status-error)",
            borderRadius: "var(--radius-md)",
            padding: "var(--spacing-12)",
            cursor: "pointer",
          }}
        >
          Đăng xuất
        </button>
      </div>
    </NavShell>
  );
}

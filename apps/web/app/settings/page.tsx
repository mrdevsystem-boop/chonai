"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearTokens, hasAccessToken } from "../../lib/api";
import { Card } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: settings (User Web.dc.html near-identical to Mobile.dc.html
 * `is.settings`) — GET /auth/me is only needed by the Profile sub-page.
 * "Thông báo đẩy" is a disabled toggle — no real push-notification
 * infrastructure exists in this project (same documented deviation as
 * Mobile's Settings screen). Ngôn ngữ/Giao diện are static info rows.
 *
 * Design Conformance pass (public-first audit): this page makes no API
 * call of its own, so it never triggered `apiFetch`'s 401→login-redirect
 * interceptor — harmless before the public-first decision (a guest could
 * never reach `/settings` at all, since `/` itself forced a login wall),
 * but now that `/` is public, a guest lands here directly and saw an
 * unconditional "Đăng xuất" button — implying an active session that
 * doesn't exist, and a no-op if clicked. Same bug class already fixed on
 * NavShell's own logout control (Phase 7B); reusing that exact
 * `hasAccessToken()` check here rather than inventing a new pattern. The
 * sub-links (Profile/Change Password/etc.) are left as-is — each already
 * gates correctly at the point of need via its own protected API call.
 */
export default function SettingsPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(true);
  useEffect(() => setAuthed(hasAccessToken()), []);

  function logout() {
    clearTokens();
    router.push("/auth/login");
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480, display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Cài đặt</h1>

        <Card>
          <Link href="/settings/profile" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Xem hồ sơ</span>
            <span>→</span>
          </Link>
        </Card>

        <Card>
          <Link href="/settings/change-password" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Đổi mật khẩu</span>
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

        {/* Final Design Audit: same bug class already fixed on Admin's
            Settings logout (Phase 4) and MemberRow's remove button (Phase
            5) — raw <button> with no `chonai-btn` class, so zero hover/
            focus-visible/disabled feedback. `chonai-btn` (base only)
            preserves the exact existing destructive-outline colors. */}
        {authed ? (
          <button
            onClick={logout}
            className="chonai-btn"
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
        ) : (
          <Link
            href="/auth/login?returnTo=%2Fsettings"
            className="chonai-btn"
            style={{
              marginTop: "var(--spacing-16)",
              textAlign: "center",
              background: "none",
              border: "1px solid var(--color-action-primary)",
              color: "var(--color-action-primary)",
              borderRadius: "var(--radius-md)",
              padding: "var(--spacing-12)",
            }}
          >
            Đăng nhập
          </Link>
        )}
      </div>
    </NavShell>
  );
}

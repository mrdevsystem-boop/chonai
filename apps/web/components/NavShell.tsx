"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearTokens } from "../lib/api";

/**
 * Slice 01 navigation only (Home, Tasks, Family, Notifications). The full
 * 5-tab shell (AI, Deal, cross-pillar Profile hub) is out of scope until
 * later slices per IMPLEMENTATION_PLAN.md §35 Slice 05 — not built here to
 * avoid presenting unbuilt pillars as if they existed.
 */
export function NavShell({ children, unreadCount = 0 }: { children: ReactNode; unreadCount?: number }) {
  const router = useRouter();

  function logout() {
    clearTokens();
    router.push("/auth/login");
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <nav
        style={{
          width: 200,
          borderRight: "1px solid var(--color-border-default)",
          padding: "var(--spacing-16)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--spacing-12)",
        }}
      >
        <strong>CHỌNAI</strong>
        <Link href="/home">Trang chủ</Link>
        <Link href="/tasks">Nhiệm vụ</Link>
        <Link href="/family">Gia đình</Link>
        <Link href="/notifications">
          Thông báo{unreadCount > 0 ? ` (${unreadCount})` : ""}
        </Link>
        <button onClick={logout} style={{ marginTop: "auto", textAlign: "left", background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer" }}>
          Đăng xuất
        </button>
      </nav>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearAdminToken } from "../lib/api";

/**
 * Admin sidebar order per CHONAI_DESIGN_TO_CODE_PACKAGE.md §10 (flat, not
 * nested — Admin's IA differs from the consumer apps' Gia đình grouping):
 * "Dashboard/Users/Families/Tasks/Calendar/Checklists/Shopping/Notifications
 * /AI/Audit Logs/Settings" — now all 11 sections are linked (Tasks and
 * Notifications, the last two, shipped in the Admin Tasks + Notifications
 * local-completion pass; see ADMIN_TASKS_NOTIFICATIONS_IMPLEMENTATION_REPORT.md).
 */
export function NavShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  function logout() {
    clearAdminToken();
    router.push("/login");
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
        <strong>CHỌNAI Admin</strong>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/users">Users</Link>
        <Link href="/families">Families</Link>
        <Link href="/tasks">Tasks</Link>
        <Link href="/calendar">Calendar</Link>
        <Link href="/checklists">Checklists</Link>
        <Link href="/shopping">Shopping</Link>
        <Link href="/notifications">Notifications</Link>
        <Link href="/ai">AI</Link>
        <Link href="/audit-logs">Audit Logs</Link>
        <Link href="/settings">Settings</Link>
        <button onClick={logout} style={{ marginTop: "auto", textAlign: "left", background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer" }}>
          Đăng xuất
        </button>
      </nav>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}

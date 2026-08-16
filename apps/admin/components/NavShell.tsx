"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearAdminToken } from "../lib/api";

/** Slice 01 admin navigation: Dashboard, Users, Families (all read-only, C16). */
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
        <button onClick={logout} style={{ marginTop: "auto", textAlign: "left", background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer" }}>
          Đăng xuất
        </button>
      </nav>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}

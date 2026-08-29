"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CSSProperties, ReactNode } from "react";
import { clearAdminToken } from "../lib/api";

/**
 * Admin sidebar order per CHONAI_DESIGN_TO_CODE_PACKAGE.md §10 (flat, not
 * nested — Admin's IA differs from the consumer apps' Gia đình grouping):
 * "Dashboard/Users/Families/Tasks/Calendar/Checklists/Shopping/Notifications
 * /AI/Audit Logs/Settings" — now all 11 sections are linked (Tasks and
 * Notifications, the last two, shipped in the Admin Tasks + Notifications
 * local-completion pass; see ADMIN_TASKS_NOTIFICATIONS_IMPLEMENTATION_REPORT.md).
 *
 * Design conformance pass (LOCAL_UX_AUTH_DATA_COMPLETION_REPORT.md, visual
 * audit round): these links previously had NO style at all — the browser's
 * default `<a>` color (classic unstyled blue) rendered untouched, with no
 * active-state indication whatsoever. `Admin Web.dc.html`'s own
 * `navActiveBg`/`navActiveColor` (line 781-782) specify active='#EFEBFC'
 * bg + '#6C5CE7' text, inactive=transparent + '#5F6368' — mapped to the
 * closest existing tokens (`--color-action-secondary` / `--color-action-primary`
 * / `--color-text-secondary`) rather than the literal one-off hex, same
 * mapping used for Web's NavShell.
 */
function navLinkStyle(active: boolean): CSSProperties {
  return {
    display: "block",
    padding: "9px 8px",
    borderRadius: "var(--radius-md)",
    background: active ? "var(--color-action-secondary)" : "transparent",
    color: active ? "var(--color-action-primary)" : "var(--color-text-secondary)",
    fontWeight: 500,
    textDecoration: "none",
  };
}

export function NavShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  function logout() {
    clearAdminToken();
    router.push("/login");
  }
  const links = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/users", label: "Users" },
    { href: "/families", label: "Families" },
    { href: "/tasks", label: "Tasks" },
    { href: "/calendar", label: "Calendar" },
    { href: "/checklists", label: "Checklists" },
    { href: "/shopping", label: "Shopping" },
    { href: "/notifications", label: "Notifications" },
    { href: "/ai", label: "AI" },
    { href: "/audit-logs", label: "Audit Logs" },
    { href: "/settings", label: "Settings" },
  ];
  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <nav
        style={{
          width: 200,
          borderRight: "1px solid var(--color-border-default)",
          padding: "var(--spacing-16)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--spacing-4)",
        }}
      >
        <strong style={{ marginBottom: "var(--spacing-8)" }}>CHỌNAI Admin</strong>
        {links.map((l) => (
          <Link key={l.href} href={l.href} style={navLinkStyle(pathname?.startsWith(l.href) ?? false)}>
            {l.label}
          </Link>
        ))}
        <button onClick={logout} style={{ marginTop: "auto", textAlign: "left", background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer", padding: "9px 8px" }}>
          Đăng xuất
        </button>
      </nav>
      {/*
        minWidth: 0 overrides the flex item's default `min-width: auto`,
        which otherwise refuses to shrink below a wide descendant's
        intrinsic width (e.g. Audit Logs' 800px table) — without it, the
        table's own `overflowX: auto` wrapper never gets a chance to
        engage, and the whole page scrolls horizontally instead. Required
        for the canonical "table with horizontal scroll below tablet
        width" rule (Admin Web.dc.html) to actually work; not a visual
        change on any screen whose content already fits.
      */}
      <main style={{ flex: 1, minWidth: 0 }}>{children}</main>
    </div>
  );
}

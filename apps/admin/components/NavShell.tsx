"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CSSProperties, ReactNode, useEffect, useState } from "react";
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
 *
 * Design Conformance Gate 2 (2026-08-31, GAP-4): independently re-confirmed
 * by two rounds of Design Control Agent review — `Admin Web.dc.html`'s own
 * `isMobileVp`/`toggleDrawer`/`navDrawerOpen` state model (lines 94-100,
 * 379-391) specifies a hamburger + 240px slide-in drawer over a
 * `rgba(23,23,23,0.4)` scrim at mobile width, replacing the sidebar
 * entirely — this had never been implemented; the sidebar rendered at a
 * hardcoded 200px at every viewport, consuming over half of a 375px
 * screen with zero responsive behavior. Fixed here by porting the exact
 * same, already-approved hamburger+drawer pattern from Web's own
 * `NavShell.tsx` (same 240px width, same scrim color/z-index, same
 * shadow) — not a new design, a straight port of an existing one.
 * Scoped narrowly per Owner instruction ("không mở rộng thành redesign
 * toàn bộ Admin"): only the missing MOBILE (<768px) tier is added here;
 * the existing, already-working tablet/desktop sidebar (≥768px) is
 * unchanged — Admin has no per-item iconography today, so a separate
 * tablet icon-rail tier (as Web's NavShell has) is out of scope for this
 * fix; the reported, live-measured defect was specifically the missing
 * mobile treatment, not the tablet one.
 */
function navLinkStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    padding: "9px 8px",
    borderRadius: "var(--radius-md)",
    background: active ? "var(--color-action-secondary)" : "transparent",
    color: active ? "var(--color-action-primary)" : "var(--color-text-secondary)",
    fontWeight: 500,
    textDecoration: "none",
    minHeight: "var(--touch-target-min)",
  };
}

const hamburgerIcon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="2">
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

function useIsMobileAdmin(): boolean {
  // Same <768px threshold already chosen (and documented as an ordinary,
  // undocumented-in-canonical technical default) for Web's own NavShell —
  // canonical specifies no breakpoint pixel values for either app
  // (`CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11: "No breakpoint pixel values
  // beyond the above are specified in source"), so reusing the same value
  // keeps the two apps consistent rather than inventing a second default.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    function compute() {
      setIsMobile(window.innerWidth < 768);
    }
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);
  return isMobile;
}

export function NavShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isMobile = useIsMobileAdmin();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => setDrawerOpen(false), [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function logout() {
    clearAdminToken();
    router.push("/login");
  }
  const links = [
    { href: "/dashboard", label: "Tổng quan" },
    { href: "/users", label: "Người dùng" },
    { href: "/families", label: "Gia đình" },
    { href: "/tasks", label: "Công việc" },
    { href: "/calendar", label: "Lịch" },
    { href: "/checklists", label: "Checklist" },
    { href: "/shopping", label: "Mua sắm" },
    { href: "/product-keywords", label: "Từ khóa sản phẩm AI" },
    { href: "/hot-products", label: "Sản phẩm hot" },
    { href: "/notifications", label: "Thông báo" },
    { href: "/ai", label: "AI" },
    { href: "/audit-logs", label: "Nhật ký hoạt động" },
    { href: "/settings", label: "Cài đặt" },
  ];

  const navLinks = (
    <>
      {links.map((l) => (
        <Link key={l.href} href={l.href} style={navLinkStyle(pathname?.startsWith(l.href) ?? false)}>
          {l.label}
        </Link>
      ))}
      <button
        onClick={logout}
        style={{
          marginTop: "auto",
          textAlign: "left",
          background: "none",
          border: "none",
          color: "var(--color-status-error)",
          cursor: "pointer",
          padding: "9px 8px",
          minHeight: "var(--touch-target-min)",
        }}
      >
        Đăng xuất
      </button>
    </>
  );

  if (isMobile) {
    return (
      <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <div
          style={{
            height: 52,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "0 16px",
            borderBottom: "1px solid var(--color-border-default)",
          }}
        >
          <button
            onClick={() => setDrawerOpen(true)}
            aria-label="Mở menu"
            style={{
              border: "none",
              background: "none",
              cursor: "pointer",
              padding: 4,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: "var(--touch-target-min)",
              minHeight: "var(--touch-target-min)",
            }}
          >
            {hamburgerIcon}
          </button>
          <strong>CHỌNAI Admin</strong>
        </div>

        {drawerOpen && (
          <>
            <div
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
              style={{ position: "fixed", inset: 0, background: "rgba(23,23,23,0.4)", zIndex: 20 }}
            />
            <nav
              aria-label="Điều hướng chính"
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                bottom: 0,
                width: 240,
                background: "var(--color-background-primary, #fff)",
                zIndex: 21,
                boxShadow: "2px 0 16px rgba(0,0,0,0.12)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--spacing-4)",
                padding: "16px 8px",
                overflowY: "auto",
              }}
            >
              <strong style={{ padding: "8px 8px 16px" }}>CHỌNAI Admin</strong>
              {navLinks}
            </nav>
          </>
        )}

        <main style={{ flex: 1, minWidth: 0 }}>{children}</main>
      </div>
    );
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
          gap: "var(--spacing-4)",
        }}
      >
        <strong style={{ marginBottom: "var(--spacing-8)" }}>CHỌNAI Admin</strong>
        {navLinks}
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

"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { clearTokens, hasAccessToken } from "../lib/api";

/**
 * Slice 02 nav restructure: Calendar/Checklists/Shopping now nest under
 * "Gia đình" alongside Tasks and Members, per the canonical IA
 * (CHONAI_DESIGN_TO_CODE_PACKAGE.md §10: "Gia đình(tasks/calendar/checklists
 * /shopping/family)") — not added as flat top-level tabs. Trang chủ/Thông
 * báo/Đăng xuất remain top-level, unchanged from Slice 01. Slice 06 adds
 * "Deal" as its own top-level link, per the canonical User Web IA
 * (IMPLEMENTATION_PLAN.md §19: "Home · AI · Deal · Family · Profile").
 *
 * Local Product Completion Phase (2026-08-22): this component previously
 * had zero responsive handling of any kind, despite
 * `CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11 explicitly requiring "Sidebar →
 * icon rail → hamburger drawer" for User Web — confirmed as a real,
 * unambiguous design-fidelity gap by `LOCAL_PRODUCT_COMPLETION_READINESS_REPORT.md`
 * §3/§13. Fixed here in three tiers, matching `User Web.dc.html`'s own
 * `viewport`/`isMobileVp`/`sidebarW`/`showLabels`/`navDrawerOpen` state
 * model (lines 834-984) as closely as this codebase's actual nav structure
 * allows:
 *
 * - Desktop (≥1024px): the original full sidebar, unchanged — width 220,
 *   text labels, family sub-links expanded.
 * - Tablet (768–1023px): a narrow icon-only rail (width 72, matching the
 *   design source's own `sidebarW = viewport === 'desktop' ? 220 : 72`).
 *   Design Control Gate (2026-08-31, GAP-2): this rail previously
 *   collapsed all 5 "Gia đình" sub-items into one /family icon, leaving
 *   Tasks/Calendar/Checklists/Shopping with no nav entry point at this
 *   width at all — flagged as an unresolved design gap (the prior
 *   comment here explained the simplification but never cited an actual
 *   Owner decision, unlike this file's genuinely-approved deviations
 *   below). Fixed: each sub-item now gets its own icon-only row, matching
 *   the design source's own rail (which keeps sub-item icons individually
 *   visible, never collapsing them) — same `Icon`/`navLinkStyle` pattern
 *   already used for the top-level items, just applied per family link.
 * - Mobile (<768px): a 52px hamburger header + a 240px slide-in drawer
 *   over a `rgba(23,23,23,0.4)` scrim, exact colors/dimensions from
 *   `User Web.dc.html` lines 472-486 — full link list (including the
 *   family sub-items, matching the design source's own drawer, which does
 *   NOT collapse them). Closes on navigation, on scrim click, and on Escape.
 *
 * Breakpoint pixel values (768/1024) are NOT specified anywhere in the
 * canonical source (`CHONAI_DESIGN_TO_CODE_PACKAGE.md` §11: "No breakpoint
 * pixel values beyond the above are specified in source — none are
 * invented here [by that document]") — chosen here as an ordinary,
 * industry-standard technical default (same discipline as every other
 * undocumented numeric default in this codebase, e.g. cacheTtlSeconds).
 */
const familyLinks = [
  { href: "/tasks", label: "Nhiệm vụ", icon: "tasks" as const },
  { href: "/calendar", label: "Lịch", icon: "calendar" as const },
  { href: "/checklists", label: "Checklist", icon: "checklists" as const },
  { href: "/shopping", label: "Mua sắm", icon: "shopping" as const },
  { href: "/family", label: "Thành viên", icon: "family" as const },
];

/**
 * Canonical active/inactive nav-item colors — read directly from
 * `User Web.dc.html`'s own state (`navActiveBg`/`navActiveColor`, line
 * 977-978): active = background '#EFEBFC' + color '#6C5CE7'; inactive =
 * transparent + '#5F6368'. No token file entry names '#EFEBFC' exactly,
 * so this maps to the closest existing token pairing with the same
 * intent (a light tint of action.primary behind the active item) —
 * `--color-action-secondary` — rather than hardcoding a one-off hex not
 * in the token system. Was previously entirely missing: only a
 * bold/normal fontWeight toggle existed, no color or background change.
 */
function navLinkStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "9px 8px",
    // FINAL OWNER GATE: live-caught — every nav item using this shared
    // function (including the new guest "Đăng nhập" link added in Phase
    // 7B) measured 38px, under COMPONENT_SPEC.md's canonical "Touch target
    // ≥44px on all platforms" (line 43) — the same `--touch-target-min`
    // token already used on every Admin cross-nav link (Phase 7). This is
    // a component-level fix (one shared function), not per-link, since the
    // gap was systemic across all 7 nav items, not specific to what
    // Phase 7B added.
    minHeight: "var(--touch-target-min)",
    borderRadius: "var(--radius-md)",
    background: active ? "var(--color-action-secondary)" : "transparent",
    color: active ? "var(--color-action-primary)" : "var(--color-text-secondary)",
    fontWeight: 500,
    textDecoration: "none",
  };
}

type Viewport = "desktop" | "tablet" | "mobile";

function useViewport(): Viewport {
  const [viewport, setViewport] = useState<Viewport>("desktop");
  useEffect(() => {
    function compute() {
      const w = window.innerWidth;
      setViewport(w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop");
    }
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);
  return viewport;
}

function Icon({ path, size = 18 }: { path: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0 }}>
      {path}
    </svg>
  );
}

const icons: Record<string, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />,
  ai: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M17.5 15.5 20 18M6 18l2.5-2.5M17.5 8.5 20 6" />,
  deal: (
    <>
      <path d="M20.59 13.41 12 22l-9.41-9.41A2 2 0 0 1 2 11.17V4a2 2 0 0 1 2-2h7.17a2 2 0 0 1 1.41.59L21.41 12a2 2 0 0 1-.82 1.41z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </>
  ),
  // Feature: hot-products — flame outline, same 24x24 stroke style as the rest.
  hot: <path d="M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.4.9 2.2 1.7 2.7C10.4 8 10.8 4.6 12 2z" />,
  family: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  // Agent B design-control finding (2026-08-31, GAP-2): the tablet icon
  // rail collapsed all 5 "Gia đình" sub-items into a single /family icon,
  // leaving Tasks/Calendar/Checklists/Shopping with no nav entry point at
  // all at that width — flagged as an unresolved DESIGN GAP (the comment
  // explaining the simplification never cited an actual Owner decision,
  // unlike this codebase's other documented deviations). Fixed minimally
  // by giving each its own icon-only row, reusing the exact SVG paths
  // already approved for these same concepts in Admin Web.dc.html's own
  // sidebar (`Admin Web.dc.html` navIcon defs) — not inventing new
  // iconography, just carrying the canonical shapes over to Web's rail.
  tasks: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <polyline points="8 12 11 15 16 9" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="16" y1="2" x2="16" y2="6" />
    </>
  ),
  checklists: <path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
  shopping: (
    <>
      <path d="M6 8h12l-1 12H7L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
};

const hamburgerIcon = (
  <>
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </>
);
const closeIcon = (
  <>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </>
);

export function NavShell({ children, unreadCount = 0 }: { children: ReactNode; unreadCount?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const viewport = useViewport();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Phase 7B (public-access audit): NavShell renders for guests too now
  // that Home is public — it previously always showed "Đăng xuất" even
  // with no session, which is misleading (implies a logged-in state that
  // doesn't exist) and, if clicked, is a harmless no-op that still reads
  // as broken. Read after mount only (localStorage isn't available during
  // SSR) to avoid a hydration mismatch; defaults to the authenticated
  // rendering so a real session's first paint is unaffected.
  const [authed, setAuthed] = useState(true);
  useEffect(() => setAuthed(hasAccessToken()), [pathname]);

  useEffect(() => setDrawerOpen(false), [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function logout() {
    clearTokens();
    router.push("/auth/login");
  }

  const inFamilySection = familyLinks.some((l) => pathname?.startsWith(l.href));
  // FINAL OWNER GATE: live-caught — `topLinks`/`notificationsSettingsLogout`
  // are shared between the desktop sidebar AND the mobile drawer, but this
  // file's own doc comment (above) says the mobile drawer shows a "full
  // link list" matching the design source, unlike the tablet rail's
  // intentional icon-only collapse. `viewport === "desktop"` made mobile
  // icon-only too (a screenshot at 375px confirmed: Trang chủ/AI/Deal/
  // Thông báo/Cài đặt/Đăng nhập showed no text in the open drawer, while
  // the family sub-links — which never checked `showLabels` — correctly
  // did). `!== "tablet"` is a no-op for desktop/tablet (identical truth
  // values to before) and only changes mobile: false → true, restoring
  // the drawer's documented "full link list" without touching the tablet
  // rail's own, separately-and-correctly-collapsed behavior below.
  const showLabels = viewport !== "tablet";
  const sidebarWidth = viewport === "desktop" ? 220 : 72;

  const topLinks = (
    <>
      <Link href="/home" title="Trang chủ" style={navLinkStyle(pathname === "/home")}>
        <Icon path={icons.home} /> {showLabels && "Trang chủ"}
      </Link>
      <Link href="/ai" title="AI" style={navLinkStyle(pathname === "/ai")}>
        <Icon path={icons.ai} /> {showLabels && "AI"}
      </Link>
      <Link href="/deal" title="Deal" style={navLinkStyle(pathname === "/deal")}>
        <Icon path={icons.deal} /> {showLabels && "Deal"}
      </Link>
      <Link href="/hot" title="Sản phẩm hot" style={navLinkStyle(pathname === "/hot")}>
        <Icon path={icons.hot} /> {showLabels && "Sản phẩm hot"}
      </Link>
    </>
  );

  const notificationsSettingsLogout = (
    <>
      <Link
        href="/notifications"
        title="Thông báo"
        style={{ ...navLinkStyle(pathname === "/notifications"), marginTop: "var(--spacing-12)" }}
      >
        <Icon path={icons.notifications} /> {showLabels && `Thông báo${unreadCount > 0 ? ` (${unreadCount})` : ""}`}
      </Link>
      <Link href="/settings" title="Cài đặt" style={navLinkStyle(pathname?.startsWith("/settings") ?? false)}>
        <Icon path={icons.settings} /> {showLabels && "Cài đặt"}
      </Link>
      {authed ? (
        <button
          onClick={logout}
          title="Đăng xuất"
          style={{
            marginTop: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
            textAlign: "left",
            background: "none",
            border: "none",
            color: "var(--color-status-error)",
            cursor: "pointer",
            padding: 0,
          }}
        >
          <Icon path={<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>} />
          {showLabels && "Đăng xuất"}
        </button>
      ) : (
        <Link
          href={`/auth/login?returnTo=${encodeURIComponent(pathname ?? "/home")}`}
          title="Đăng nhập"
          style={{ ...navLinkStyle(false), marginTop: "auto", color: "var(--color-action-primary)" }}
        >
          <Icon path={<><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" /></>} />
          {showLabels && "Đăng nhập"}
        </Link>
      )}
    </>
  );

  if (viewport === "mobile") {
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
          {/* Owner Verification Gate: live-caught at 375px while checking
              touch targets on a Task Detail screen (unrelated to that
              screen's own logic — this hamburger button is shared by
              every Web screen at mobile width via NavShell) — measured
              28x28px, under COMPONENT_SPEC.md's IconButton spec (44x44px
              hit area). Same `--touch-target-min` token used everywhere
              else in this codebase; icon itself stays 20px, only the
              clickable area grows. */}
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
            <Icon path={hamburgerIcon} size={20} />
          </button>
          <strong>CHỌNAI</strong>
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
                gap: "var(--spacing-8)",
                padding: "16px 12px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <strong>CHỌNAI</strong>
                <button
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Đóng menu"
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
                  <Icon path={closeIcon} size={18} />
                </button>
              </div>
              {topLinks}
              <div style={{ marginTop: "var(--spacing-12)", fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600 }}>GIA ĐÌNH</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", paddingLeft: 4 }}>
                {familyLinks.map((l) => (
                  <Link key={l.href} href={l.href} style={navLinkStyle(pathname?.startsWith(l.href) ?? false)}>
                    {l.label}
                  </Link>
                ))}
              </div>
              {notificationsSettingsLogout}
            </nav>
          </>
        )}

        <main style={{ flex: 1 }}>{children}</main>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <nav
        style={{
          width: sidebarWidth,
          flexShrink: 0,
          borderRight: "1px solid var(--color-border-default)",
          padding: "var(--spacing-16)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--spacing-8)",
        }}
      >
        {showLabels && <strong style={{ marginBottom: "var(--spacing-8)" }}>CHỌNAI</strong>}
        {topLinks}

        {showLabels ? (
          <>
            <div style={{ marginTop: "var(--spacing-12)", fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600 }}>GIA ĐÌNH</div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "var(--spacing-8)",
                paddingLeft: "var(--spacing-12)",
                borderLeft: inFamilySection ? "2px solid var(--color-action-primary)" : "2px solid transparent",
              }}
            >
              {/* Design conformance (Phase 5): this desktop-sidebar branch
                  previously used only `fontWeight` for its active state —
                  inconsistent with (a) every other desktop nav item (Home/
                  AI/Deal/Settings, all via navLinkStyle()) and (b) this
                  exact same familyLinks array's own drawer/mobile rendering
                  a few lines above, which already correctly calls
                  navLinkStyle(). Not a new style — reusing the function
                  already used everywhere else; the borderLeft group-accent
                  above is untouched/additive. */}
              {familyLinks.map((l) => (
                <Link key={l.href} href={l.href} style={navLinkStyle(pathname?.startsWith(l.href) ?? false)}>
                  {l.label}
                </Link>
              ))}
            </div>
          </>
        ) : (
          // Tablet icon rail (GAP-2 fix): each "Gia đình" sub-item gets its
          // own icon-only row, matching User Web.dc.html's own icon rail
          // (which keeps sub-item icons individually visible, never
          // collapses them) — previously all 5 collapsed into a single
          // /family icon, leaving Tasks/Calendar/Checklists/Shopping
          // unreachable from the nav at this width.
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", marginTop: "var(--spacing-4)" }}>
            {familyLinks.map((l) => (
              <Link key={l.href} href={l.href} title={l.label} style={navLinkStyle(pathname?.startsWith(l.href) ?? false)}>
                <Icon path={icons[l.icon]} />
              </Link>
            ))}
          </div>
        )}

        {notificationsSettingsLogout}
      </nav>
      <main style={{ flex: 1, minWidth: 0 }}>{children}</main>
    </div>
  );
}

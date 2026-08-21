"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearTokens } from "../lib/api";

/**
 * Slice 02 nav restructure: Calendar/Checklists/Shopping now nest under
 * "Gia đình" alongside Tasks and Members, per the canonical IA
 * (CHONAI_DESIGN_TO_CODE_PACKAGE.md §10: "Gia đình(tasks/calendar/checklists
 * /shopping/family)") — not added as flat top-level tabs. Trang chủ/Thông
 * báo/Đăng xuất remain top-level, unchanged from Slice 01. Slice 06 adds
 * "Deal" as its own top-level link, per the canonical User Web IA
 * (IMPLEMENTATION_PLAN.md §19: "Home · AI · Deal · Family · Profile").
 */
const familyLinks = [
  { href: "/tasks", label: "Nhiệm vụ" },
  { href: "/calendar", label: "Calendar" },
  { href: "/checklists", label: "Checklists" },
  { href: "/shopping", label: "Shopping" },
  { href: "/family", label: "Thành viên" },
];

export function NavShell({ children, unreadCount = 0 }: { children: ReactNode; unreadCount?: number }) {
  const router = useRouter();
  const pathname = usePathname();

  function logout() {
    clearTokens();
    router.push("/auth/login");
  }

  const inFamilySection = familyLinks.some((l) => pathname?.startsWith(l.href));

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <nav
        style={{
          width: 220,
          borderRight: "1px solid var(--color-border-default)",
          padding: "var(--spacing-16)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--spacing-8)",
        }}
      >
        <strong style={{ marginBottom: "var(--spacing-8)" }}>CHỌNAI</strong>
        <Link href="/home" style={{ fontWeight: pathname === "/home" ? 700 : 400 }}>
          Trang chủ
        </Link>
        <Link href="/ai" style={{ fontWeight: pathname === "/ai" ? 700 : 400 }}>
          AI
        </Link>
        <Link href="/deal" style={{ fontWeight: pathname === "/deal" ? 700 : 400 }}>
          Deal
        </Link>

        <div style={{ marginTop: "var(--spacing-12)", fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600 }}>
          GIA ĐÌNH
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--spacing-8)",
            paddingLeft: "var(--spacing-12)",
            borderLeft: inFamilySection ? "2px solid var(--color-action-primary)" : "2px solid transparent",
          }}
        >
          {familyLinks.map((l) => (
            <Link key={l.href} href={l.href} style={{ fontWeight: pathname?.startsWith(l.href) ? 700 : 400 }}>
              {l.label}
            </Link>
          ))}
        </div>

        <Link href="/notifications" style={{ marginTop: "var(--spacing-12)", fontWeight: pathname === "/notifications" ? 700 : 400 }}>
          Thông báo{unreadCount > 0 ? ` (${unreadCount})` : ""}
        </Link>
        <Link href="/settings" style={{ fontWeight: pathname?.startsWith("/settings") ? 700 : 400 }}>
          Cài đặt
        </Link>
        <button
          onClick={logout}
          style={{ marginTop: "auto", textAlign: "left", background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer" }}
        >
          Đăng xuất
        </button>
      </nav>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}

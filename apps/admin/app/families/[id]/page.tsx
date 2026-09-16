"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface MemberRow {
  id: string;
  userId: string;
  role: string;
  displayName: string | null;
  phone: string;
}

/** Canonical labels — User Web.dc.html t.roleOwner/roleAdmin/roleMember, reused verbatim for cross-app consistency. */
const ROLE_LABEL: Record<string, string> = {
  OWNER: "Chủ gia đình (Owner)",
  ADMIN: "Quản trị (Admin)",
  MEMBER: "Thành viên (Member)",
};
interface FamilyDetail {
  id: string;
  name: string;
  createdAt: string;
  members: MemberRow[];
}

/**
 * Screen: familyDetail — GET /admin/families/:id. Read-only by design for
 * this release (C16). Phase 7: `Admin Web.dc.html#familyDetail` names
 * `actions_vi:["Nhấp thành viên để mở User Detail"]` — each member row now
 * shows their real name/phone (backend enrichment, `admin.service.ts`) and
 * links to `/users/:userId`.
 */
export default function FamilyDetailPage() {
  const params = useParams<{ id: string }>();
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<FamilyDetail>(`/admin/families/${params.id}`)
      .then(setFamily)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!family && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {family && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{family.name}</h1>
            <p style={{ color: "var(--color-text-tertiary)" }}>Tạo lúc {new Date(family.createdAt).toLocaleDateString()}</p>
            <div style={{ marginTop: "var(--spacing-16)", paddingTop: "var(--spacing-16)", borderTop: "1px solid var(--color-border-default)" }}>
              <div style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-8)" }}>
                THÀNH VIÊN ({family.members.length})
              </div>
              {/* Phase 7 deep-verify: live-caught via a real zero-member
                  family in the dataset — this branch previously rendered
                  nothing (an empty flex div), inconsistent with User
                  Detail's own "Không thuộc gia đình nào." empty state for
                  the symmetric case. Reusing that exact pattern, not
                  inventing new copy/styling. */}
              {family.members.length === 0 ? (
                <p style={{ color: "var(--color-text-tertiary)" }}>Chưa có thành viên.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
                  {family.members.map((m) => (
                    <Link
                      key={m.id}
                      href={`/users/${m.userId}`}
                      /* Phase 7 deep-verify: live-caught — this row's height
                         (37px for a single-line "(name) · phone" member)
                         drops below `--touch-target-min` (44px). The
                         earlier check that judged this link "OK" happened
                         to hit a member whose wrapped 2-line content pushed
                         it to 77px — that was a lucky case, not a general
                         guarantee. Same token fix as User/Task Detail's
                         links, applied here for consistency. */
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        minHeight: "var(--touch-target-min)",
                        padding: "var(--spacing-8) 0",
                        borderBottom: "1px solid var(--color-border-default)",
                      }}
                    >
                      {/* Owner Verification (design+flow conformance, 2026-08-31):
                          live-caught — `??` only falls through on null/undefined,
                          not "". An email-registered member has `phone: ""`, so
                          `displayName ?? phone ?? "(chưa có tên)"` rendered blank
                          instead of "(chưa có tên)". `||` treats "" as falsy too. */}
                      <span>
                        <span style={{ color: "var(--color-action-primary)", fontWeight: 500 }}>{m.displayName || m.phone || "(chưa có tên)"}</span>
                        {m.displayName && <span style={{ color: "var(--color-text-tertiary)", fontSize: "var(--font-size-caption)" }}> · {m.phone}</span>}
                      </span>
                      <span style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-tertiary)" }}>{ROLE_LABEL[m.role] ?? m.role}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

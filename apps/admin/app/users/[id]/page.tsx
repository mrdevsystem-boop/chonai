"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface UserFamily {
  id: string;
  name: string;
}
interface UserDetail {
  id: string;
  phone: string;
  displayName: string | null;
  createdAt: string;
  families: UserFamily[];
}

/**
 * Screen: userDetail — GET /admin/users/:id. Read-only by design for this
 * release (C16). Phase 7: `Admin Web.dc.html#userDetail` names `nav:["→
 * Family Detail"]` — each family the user belongs to now links to its own
 * Family Detail page (backend enrichment, `admin.service.ts`).
 */
export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<UserDetail>(`/admin/users/${params.id}`)
      .then(setUser)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!user && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {user && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{user.displayName ?? "(no name)"}</h1>
            <p>{user.phone}</p>
            <p style={{ color: "var(--color-text-tertiary)" }}>Joined {new Date(user.createdAt).toLocaleDateString()}</p>
            <div style={{ marginTop: "var(--spacing-16)", paddingTop: "var(--spacing-16)", borderTop: "1px solid var(--color-border-default)" }}>
              <div style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-8)" }}>
                GIA ĐÌNH ({user.families.length})
              </div>
              {user.families.length === 0 ? (
                <p style={{ color: "var(--color-text-tertiary)" }}>Không thuộc gia đình nào.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
                  {/* Phase 7 deep-verify: live-caught at 375px — computed
                      height was 40px, under the canonical
                      `--touch-target-min` (44px, tokens/dimensions.json,
                      already used by Button/Input) — reusing that same
                      token, not inventing a new size. */}
                  {user.families.map((f) => (
                    <Link
                      key={f.id}
                      href={`/families/${f.id}`}
                      style={{ display: "flex", alignItems: "center", minHeight: "var(--touch-target-min)", color: "var(--color-action-primary)", fontWeight: 500 }}
                    >
                      {f.name}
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

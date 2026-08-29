"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface UserDetail {
  id: string;
  phone: string;
  displayName: string | null;
  createdAt: string;
}

/** Screen: userDetail — GET /admin/users/:id. Read-only by design for this release (C16). */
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
          </Card>
        )}
      </div>
    </NavShell>
  );
}

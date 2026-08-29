"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface MemberRow {
  id: string;
  userId: string;
  role: string;
}
interface FamilyDetail {
  id: string;
  name: string;
  createdAt: string;
  members: MemberRow[];
}

/** Screen: familyDetail — GET /admin/families/:id. Read-only by design for this release (C16). */
export default function FamilyDetailPage() {
  const params = useParams<{ id: string }>();
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<FamilyDetail>(`/admin/families/${params.id}`)
      .then(setFamily)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!family && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {family && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{family.name}</h1>
            <p style={{ color: "var(--color-text-tertiary)" }}>Created {new Date(family.createdAt).toLocaleDateString()}</p>
            <h3>Members ({family.members.length})</h3>
            <ul>
              {family.members.map((m) => (
                <li key={m.id}>{m.role}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

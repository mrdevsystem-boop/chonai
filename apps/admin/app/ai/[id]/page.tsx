"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";
import { AIActionCard, AIActionCardData } from "../../../components/AIActionCard";

/** Screen: aiActionDetail (route /ai/[id]) — GET /admin/ai/actions/:id. PLATFORM_VIEWER+, read-only. */
export default function AdminAiActionDetailPage() {
  const params = useParams<{ id: string }>();
  const [action, setAction] = useState<AIActionCardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<AIActionCardData>(`/admin/ai/actions/${params.id}`)
      .then(setAction)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!action && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {action && (
          <Card>
            <AIActionCard action={action} />
            <pre style={{ marginTop: "var(--spacing-16)", fontSize: 12, whiteSpace: "pre-wrap" }}>
              {JSON.stringify(action.payload, null, 2)}
            </pre>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

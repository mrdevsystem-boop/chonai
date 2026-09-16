"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface ChecklistItemRow {
  id: string;
  label: string;
  completedAt: string | null;
}
interface ChecklistDetail {
  id: string;
  title: string;
  items: ChecklistItemRow[];
}

/** Screen: checklistDetail — GET /admin/checklists/:id. PLATFORM_VIEWER+, read-only. */
export default function AdminChecklistDetailPage() {
  const params = useParams<{ id: string }>();
  const [checklist, setChecklist] = useState<ChecklistDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<ChecklistDetail>(`/admin/checklists/${params.id}`)
      .then(setChecklist)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!checklist && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {checklist && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{checklist.title}</h1>
            <ul>
              {checklist.items.map((item) => (
                <li key={item.id} style={{ textDecoration: item.completedAt ? "line-through" : "none" }}>
                  {item.label}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

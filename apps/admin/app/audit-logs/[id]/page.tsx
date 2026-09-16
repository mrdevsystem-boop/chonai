"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminApiFetch } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface AuditLogDetail {
  id: string;
  actorUserId: string | null;
  actorType: "USER" | "ADMIN" | "SYSTEM";
  action: string;
  resourceType: string;
  resourceId: string | null;
  familyId: string | null;
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

const FIELD_LABELS: Array<[keyof AuditLogDetail, string]> = [
  ["action", "Hành động"],
  ["resourceType", "Loại đối tượng"],
  ["resourceId", "Mã đối tượng"],
  ["actorType", "Loại người thực hiện"],
  ["actorUserId", "Mã người thực hiện"],
  ["familyId", "Mã gia đình"],
  ["requestId", "Mã yêu cầu"],
  ["ipAddress", "Địa chỉ IP"],
  ["userAgent", "Trình duyệt/thiết bị"],
  ["createdAt", "Thời gian tạo"],
];

/** Screen: auditLogDetail (route /audit-logs/[id]) — GET /admin/audit-logs/:id. PLATFORM_VIEWER+, read-only (C17). */
export default function AdminAuditLogDetailPage() {
  const params = useParams<{ id: string }>();
  const [log, setLog] = useState<AuditLogDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<AuditLogDetail>(`/admin/audit-logs/${params.id}`)
      .then(setLog)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, [params.id]);

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 640 }}>
        {!log && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {log && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-12)" }}>Nhật ký hoạt động</h1>
            <table>
              <tbody>
                {FIELD_LABELS.map(([field, label]) => (
                  <tr key={field}>
                    <td style={{ fontWeight: 600, paddingRight: "var(--spacing-12)", verticalAlign: "top" }}>{label}</td>
                    <td>
                      {field === "createdAt"
                        ? new Date(log.createdAt).toLocaleString()
                        : (log[field] as string | null) ?? "—"}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td style={{ fontWeight: 600, paddingRight: "var(--spacing-12)", verticalAlign: "top" }}>Dữ liệu bổ sung</td>
                  <td>
                    <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                      {log.metadata ? JSON.stringify(log.metadata, null, 2) : "—"}
                    </pre>
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

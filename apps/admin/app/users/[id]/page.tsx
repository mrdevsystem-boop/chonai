"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { adminApiFetch, ApiClientError } from "../../../lib/api";
import { Button, Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface UserFamily {
  id: string;
  name: string;
}
interface UserDetail {
  id: string;
  phone: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
  families: UserFamily[];
}

type ResetState = "idle" | "sending" | "sent" | "error";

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
  const [resetState, setResetState] = useState<ResetState>("idle");
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    adminApiFetch<UserDetail>(`/admin/users/${params.id}`)
      .then(setUser)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }, [params.id]);

  async function onTriggerReset() {
    if (!user) return;
    if (!confirm(`Gửi email đặt lại mật khẩu cho ${user.displayName ?? user.email}?`)) return;
    setResetState("sending");
    setResetError(null);
    try {
      await adminApiFetch<{ sent: true }>(`/admin/users/${user.id}/trigger-password-reset`, { method: "POST" });
      setResetState("sent");
    } catch (err) {
      setResetState("error");
      if (err instanceof ApiClientError) {
        setResetError(err.code === "RATE_LIMITED" ? "Đã gửi quá nhiều lần, vui lòng thử lại sau." : err.message);
      } else {
        setResetError("Có lỗi xảy ra");
      }
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {!user && !error && <Skeleton />}
        {error && <ErrorState message={error} />}
        {user && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{user.displayName ?? "(chưa có tên)"}</h1>
            <p>{user.phone}</p>
            <p style={{ color: "var(--color-text-tertiary)" }}>Tham gia ngày {new Date(user.createdAt).toLocaleDateString()}</p>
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
            <div
              style={{
                marginTop: "var(--spacing-16)",
                background: "var(--color-background-secondary)",
                borderRadius: "var(--radius-md)",
                padding: "var(--spacing-16)",
                border: "1px dashed var(--color-border-default)",
              }}
            >
              <div style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-8)" }}>
                HÀNH ĐỘNG QUẢN TRỊ (ngoại lệ duy nhất trên màn hình chỉ đọc này)
              </div>
              {user.email ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
                  <p style={{ color: "var(--color-text-secondary)", fontSize: "var(--font-size-caption)" }}>
                    Gửi liên kết đặt lại mật khẩu đến email của người dùng. Quản trị viên sẽ không nhìn thấy mật khẩu hay liên kết này.
                  </p>
                  {resetState !== "sent" && (
                    <Button variant="secondary" onClick={onTriggerReset} disabled={resetState === "sending"}>
                      {resetState === "sending" ? "Đang gửi..." : "Đặt lại mật khẩu"}
                    </Button>
                  )}
                  {resetState === "sent" && (
                    <span style={{ color: "var(--color-status-success)" }}>Đã gửi liên kết đặt lại mật khẩu.</span>
                  )}
                  {resetState === "error" && resetError && (
                    <span role="alert" style={{ color: "var(--color-status-error)" }}>{resetError}</span>
                  )}
                </div>
              ) : (
                <p style={{ color: "var(--color-text-tertiary)", fontSize: "var(--font-size-caption)" }}>
                  Người dùng này đăng ký bằng số điện thoại, không có email để gửi liên kết đặt lại mật khẩu.
                </p>
              )}
            </div>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

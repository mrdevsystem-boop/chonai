"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminApiFetch, ApiClientError } from "../../lib/api";
import { Button, Input } from "../../components/ui";

/**
 * Screen: forgot-password (Phase 4, Authentication) — POST
 * /admin/auth/forgot-password. Same no-email-provider situation as the
 * customer equivalent (apps/web/app/auth/forgot-password/page.tsx) — the
 * reset token lives only in Redis (`auth:admin-reset:<email>`), read
 * locally via `redis-cli GET auth:admin-reset:<email>`, same as every
 * other local-dev secret in this project.
 */
export default function AdminForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await adminApiFetch("/admin/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <main style={{ maxWidth: 360, margin: "80px auto", padding: "var(--spacing-24)" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Kiểm tra email của bạn</h1>
        <p style={{ color: "var(--color-text-secondary)" }}>
          Nếu {email} là một tài khoản Admin, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. (LOCAL: chưa cấu hình gửi
          email thật — đọc mã đặt lại từ Redis.)
        </p>
        <Button onClick={() => router.push(`/reset-password?email=${encodeURIComponent(email)}`)} style={{ marginTop: "var(--spacing-16)" }}>
          Tôi có mã đặt lại
        </Button>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 360, margin: "80px auto", padding: "var(--spacing-24)" }}>
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Quên mật khẩu?</h1>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang gửi..." : "Gửi hướng dẫn đặt lại"}
        </Button>
        <Link href="/login" style={{ fontSize: 13 }}>
          Quay lại đăng nhập
        </Link>
      </form>
    </main>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, Input } from "../../../components/ui";

/**
 * Screen: forgot-password (AUTH V1, Owner decision 2026-08-23) — POST
 * /auth/forgot-password. No email provider is configured in this project
 * (same situation as OTP's SMS gateway — see AuthService.forgotPassword's
 * doc comment), so this always shows a generic "check your email" message
 * (never reveals whether the address is registered) and links to
 * /auth/reset-password, where — for LOCAL development only — the reset
 * token is entered by hand (a developer reads it via
 * `redis-cli GET auth:reset:<email>`, exactly like a local OTP code).
 */
export default function ForgotPasswordPage() {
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
      await apiFetch("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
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
          Nếu {email} có tài khoản, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. (LOCAL: chưa cấu hình gửi email thật —
          xem README để lấy mã đặt lại từ Redis.)
        </p>
        <Button onClick={() => router.push(`/auth/reset-password?email=${encodeURIComponent(email)}`)} style={{ marginTop: "var(--spacing-16)" }}>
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
        <Link href="/auth/login" style={{ fontSize: 13 }}>
          Quay lại đăng nhập
        </Link>
      </form>
    </main>
  );
}

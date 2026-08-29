"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError, setTokens } from "../../../lib/api";
import { Button, Input } from "../../../components/ui";

interface RegisterResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

/**
 * Screen: register (AUTH V1, Owner decision 2026-08-23) — POST
 * /auth/register (email + password + confirmPassword + agree-to-terms).
 * Success auto-logs the user in and lands on /home, per the Owner's
 * canonical flow: "Create account → Auto-login → Home".
 */
export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp");
      return;
    }
    if (!agreed) {
      setError("Bạn cần đồng ý với Điều khoản sử dụng");
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<RegisterResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password, confirmPassword }),
      });
      setTokens(res.accessToken, res.refreshToken);
      router.push("/home");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 360, margin: "80px auto", padding: "var(--spacing-24)" }}>
      <h1 style={{ fontSize: "var(--font-size-h1)", fontWeight: "var(--font-weight-h1)", lineHeight: "var(--line-height-h1)" }}>Đăng ký</h1>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input
          type="password"
          placeholder="Mật khẩu"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />
        <Input
          type="password"
          placeholder="Xác nhận mật khẩu"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          minLength={8}
          required
        />
        <label style={{ display: "flex", alignItems: "center", gap: "var(--spacing-8)", fontSize: 13 }}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          Tôi đồng ý với Điều khoản sử dụng
        </label>
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang tạo tài khoản..." : "Đăng ký"}
        </Button>
        <Link href="/auth/login" style={{ fontSize: 13 }}>
          Đã có tài khoản? Đăng nhập
        </Link>
      </form>
    </main>
  );
}

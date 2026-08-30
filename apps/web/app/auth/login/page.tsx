"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, ApiClientError, setTokens } from "../../../lib/api";
import { Button, Input } from "../../../components/ui";

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

/**
 * Screen: login (Mobile/User Web) — AUTH V1 (Owner decision, 2026-08-23):
 * POST /auth/login (email + password), replacing phone/OTP as the primary
 * sign-in path. The phone/OTP endpoints and `/auth/otp` page still exist
 * unchanged (see AuthService) — this screen's own flow just no longer
 * routes through them, per the Owner's canonical flow diagram.
 *
 * Phase 7B: wrapped in <Suspense> because `useSearchParams()` (added for
 * the `returnTo` progressive-auth flow below) requires it for static
 * prerendering — `next build` fails without this boundary
 * ("useSearchParams() should be wrapped in a suspense boundary").
 */
export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      setTokens(res.accessToken, res.refreshToken);
      // Phase 7B (progressive auth, Owner decision 2026-08-30): "quay lại
      // đúng feature ban đầu" — a protected page's 401 redirect now carries
      // ?returnTo=<path>, so login should hand the user back to it instead
      // of always dropping them on /home. Only a same-origin relative path
      // is honored (must start with "/", never "//") — an external
      // ?returnTo value is untrusted input and must not become an
      // open redirect.
      const returnTo = searchParams.get("returnTo");
      const safeReturnTo = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/home";
      router.push(safeReturnTo);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 360, margin: "80px auto", padding: "var(--spacing-24)" }}>
      <h1 style={{ fontSize: "var(--font-size-h1)", fontWeight: "var(--font-weight-h1)", lineHeight: "var(--line-height-h1)" }}>CHỌNAI</h1>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <Input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          type="password"
          placeholder="Mật khẩu"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang đăng nhập..." : "Đăng nhập"}
        </Button>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
          <Link href="/auth/register">Chưa có tài khoản? Đăng ký</Link>
          <Link href="/auth/forgot-password">Quên mật khẩu?</Link>
        </div>
      </form>
    </main>
  );
}

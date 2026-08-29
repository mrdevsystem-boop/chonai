"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminApiFetch, ApiClientError, setAdminToken } from "../../lib/api";
import { Button, Input } from "../../components/ui";

/** Screen: login (Admin Web) — POST /admin/auth/login. Any of PLATFORM_VIEWER/SUPPORT/ADMIN (C15). */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApiFetch<{ accessToken: string }>("/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAdminToken(res.accessToken);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 360, margin: "80px auto", padding: "var(--spacing-24)" }}>
      <h1 style={{ fontSize: "var(--font-size-h1)", fontWeight: "var(--font-weight-h1)", lineHeight: "var(--line-height-h1)" }}>CHỌNAI Admin</h1>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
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
        <Link href="/forgot-password" style={{ fontSize: 13 }}>
          Quên mật khẩu?
        </Link>
      </form>
    </main>
  );
}

"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch, ApiClientError, setTokens } from "../../../lib/api";
import { Button, Input } from "../../../components/ui";

interface VerifyOtpResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

/** Screen: otp (Mobile/User Web) — POST /auth/verify-otp. */
function OtpForm() {
  const router = useRouter();
  const params = useSearchParams();
  const phone = params.get("phone") ?? "";
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<VerifyOtpResponse>("/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ phone, code }),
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
      <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>Nhập mã OTP</h1>
      <p style={{ color: "var(--color-text-secondary)" }}>Đã gửi tới {phone}</p>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
        <Input
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="Mã 6 số"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        {error && <span style={{ color: "var(--color-status-error)" }}>{error}</span>}
        <Button type="submit" disabled={loading}>
          {loading ? "Đang xác thực..." : "Xác thực"}
        </Button>
      </form>
    </main>
  );
}

export default function OtpPage() {
  return (
    <Suspense fallback={null}>
      <OtpForm />
    </Suspense>
  );
}

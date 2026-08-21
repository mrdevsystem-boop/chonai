"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface BusinessSolution {
  id: string;
  name: string;
  vendor: string | null;
  category: string;
  aiFitScore: number | null;
}

/**
 * Screen: business (Mobile.dc.html `is.business` equivalent) —
 * GET /business/solutions?sort=ai_fit_score, POST /ai/business/advisor.
 * Route is /settings/business, not the Owner-approval shorthand
 * "/profile/business" — this codebase's actual Profile page already lives
 * at /settings/profile (Slice 05), not a standalone /profile, so Business
 * is placed alongside it under the same existing /settings/* structure
 * rather than inventing a new top-level /profile route.
 */
export default function BusinessPage() {
  const [solutions, setSolutions] = useState<BusinessSolution[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [needsText, setNeedsText] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: BusinessSolution[] }>("/business/solutions?sort=ai_fit_score")
      .then((res) => setSolutions(res.items))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  async function onAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!needsText.trim()) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await apiFetch<{ recommendations: string; bundlePrice: null }>("/ai/business/advisor", {
        method: "POST",
        body: JSON.stringify({ needs: needsText.trim() }),
      });
      setRecommendations(res.recommendations);
    } catch (err) {
      setAskError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setAsking(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 640 }}>
        <h1 style={{ fontSize: 20, marginBottom: "var(--spacing-8)" }}>AI Doanh nghiệp</h1>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--spacing-16)" }}>
          Tôi có thể giúp gì cho doanh nghiệp của bạn?
        </p>

        {loading && <Skeleton height={120} />}
        {error && <ErrorState message={error} />}
        {!loading && !error && solutions && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)", marginBottom: "var(--spacing-24)" }}>
            {solutions.map((s) => (
              <Card key={s.id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ color: "var(--color-action-primary)", fontWeight: 600, fontSize: 13 }}>{s.name}</div>
                    {s.vendor && <div style={{ color: "var(--color-text-tertiary)", fontSize: 12 }}>{s.vendor}</div>}
                  </div>
                  {s.aiFitScore !== null && (
                    <div style={{ textAlign: "right" }}>
                      <div style={{ width: 80, height: 6, background: "var(--color-background-secondary)", borderRadius: 3 }}>
                        <div style={{ width: `${s.aiFitScore}%`, height: "100%", background: "var(--color-action-primary)", borderRadius: 3 }} />
                      </div>
                      <div style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{s.aiFitScore}/100</div>
                    </div>
                  )}
                </div>
              </Card>
            ))}
            <Link href="/settings/business/lead">
              <button
                style={{
                  width: "100%",
                  height: 44,
                  border: "none",
                  borderRadius: "var(--radius-md)",
                  background: "var(--color-action-primary)",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                Nhận tư vấn miễn phí
              </button>
            </Link>
          </div>
        )}

        <form onSubmit={onAsk} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Bạn cần giải pháp gì?</span>
            <textarea
              value={needsText}
              onChange={(e) => setNeedsText(e.target.value)}
              rows={3}
              style={{
                border: "1px solid var(--color-border-default)",
                borderRadius: "var(--radius-md)",
                padding: "var(--spacing-12)",
                fontSize: 14,
              }}
            />
          </label>
          <button
            type="submit"
            disabled={asking}
            style={{
              alignSelf: "flex-start",
              height: 40,
              padding: "0 var(--spacing-16)",
              border: "none",
              borderRadius: "var(--radius-md)",
              background: "var(--color-action-primary)",
              color: "#FFFFFF",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {asking ? "Đang gửi…" : "Hỏi AI"}
          </button>
        </form>
        {askError && <ErrorState message={askError} />}
        {recommendations && (
          <Card>
            <p style={{ whiteSpace: "pre-wrap" }}>{recommendations}</p>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

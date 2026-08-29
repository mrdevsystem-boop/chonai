"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { AIMessage, AIMessageData } from "../../../components/AIMessage";
import { ComparisonTable, ComparisonSolution } from "../../../components/ComparisonTable";
import { BusinessLeadModal } from "../../../components/BusinessLeadModal";
import { Button, Card, EmptyState, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface BusinessSolution {
  id: string;
  name: string;
  vendor: string | null;
  category: string;
  aiFitScore: number | null;
}

/**
 * Screen: business (`User Web.dc.html#business`) — `components:
 * ["AIMessage","ComparisonTable","Card"]`, states incl. `empty` ("Chưa có
 * nhu cầu")/`loading` ("AI đang tìm"), actions "Nhập nhu cầu / Xem đề xuất
 * / So sánh giải pháp / Nhận tư vấn", nav "→ Business Lead Form".
 * `GET /business/solutions?sort=ai_fit_score`, `POST
 * /business/solutions/compare` (2-3 items, CHONAI_API_DB_CONTRACT.md §3),
 * `POST /ai/business/advisor` (single-shot, no conversation persistence —
 * Owner Decision 7: "read/recommendation only, no mutation" — the chat
 * history below is client-side-only state, matching that already-approved
 * architecture, not a workaround for it).
 *
 * Route is /settings/business, not the Owner-approval shorthand
 * "/profile/business" — this codebase's actual Profile page already lives
 * at /settings/profile (Slice 05), not a standalone /profile, so Business
 * is placed alongside it under the same existing /settings/* structure
 * rather than inventing a new top-level /profile route.
 *
 * Phase 6: added solution comparison (2-3 checkboxes → ComparisonTable),
 * converted the AI advisor from single-shot textarea+result into a real
 * AIMessage chat column (matching canonical's named component and the
 * `/ai` page's own established chat pattern), and moved lead-capture from
 * a separate page into a Modal (canonical `businessLead.chrome:"modal"`).
 */
export default function BusinessPage() {
  const [solutions, setSolutions] = useState<BusinessSolution[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<ComparisonSolution[] | null>(null);

  const [messages, setMessages] = useState<AIMessageData[]>([]);
  const [needsText, setNeedsText] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const [leadModalOpen, setLeadModalOpen] = useState(false);

  useEffect(() => {
    apiFetch<{ items: BusinessSolution[] }>("/business/solutions?sort=ai_fit_score")
      .then((res) => setSolutions(res.items))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 3) return prev; // "Compare 2-3" — CHONAI_API_DB_CONTRACT.md §3
        next.add(id);
      }
      return next;
    });
    setComparison(null);
  }

  async function onCompare() {
    setComparing(true);
    setCompareError(null);
    try {
      const res = await apiFetch<{ items: ComparisonSolution[] }>("/business/solutions/compare", {
        method: "POST",
        body: JSON.stringify({ solutionIds: Array.from(selectedIds) }),
      });
      setComparison(res.items);
    } catch (err) {
      setCompareError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setComparing(false);
    }
  }

  async function onAsk(e: React.FormEvent) {
    e.preventDefault();
    const text = needsText.trim();
    if (!text || asking) return;
    const userMessage: AIMessageData = { id: `local-${Date.now()}-u`, role: "user", content: text, createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, userMessage]);
    setNeedsText("");
    setAsking(true);
    setAskError(null);
    try {
      const res = await apiFetch<{ recommendations: string; bundlePrice: null }>("/ai/business/advisor", {
        method: "POST",
        body: JSON.stringify({ needs: text }),
      });
      const assistantMessage: AIMessageData = {
        id: `local-${Date.now()}-a`,
        role: "assistant",
        content: res.recommendations,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      setAskError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setAsking(false);
    }
  }

  const selectedSolutions = solutions?.filter((s) => selectedIds.has(s.id)) ?? [];

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 640 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-8)" }}>AI Doanh nghiệp</h1>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--spacing-16)" }}>
          Tôi có thể giúp gì cho doanh nghiệp của bạn?
        </p>

        {loading && <Skeleton height={120} />}
        {error && <ErrorState message={error} />}
        {!loading && !error && solutions && (
          <div style={{ marginBottom: "var(--spacing-24)" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)", marginBottom: "var(--spacing-12)" }}>
              {solutions.map((s) => (
                <Card key={s.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--spacing-12)" }}>
                    {/* Owner Review Gate: live-caught at 375px — this <label>
                        is a flex:1 child inside a flex row, but flex items
                        default to min-width:auto, which refuses to shrink
                        below the name/vendor text's natural width, forcing
                        the whole row (and the page) to overflow instead of
                        wrapping. Same root cause, same fix already applied
                        to NavShell's <main> in Design Conformance Round 2
                        (minWidth:0) — not a new pattern. */}
                    <label style={{ display: "flex", alignItems: "center", gap: "var(--spacing-12)", cursor: "pointer", flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(s.id)}
                        onChange={() => toggleSelected(s.id)}
                        disabled={!selectedIds.has(s.id) && selectedIds.size >= 3}
                        aria-label={`Chọn ${s.name} để so sánh`}
                      />
                      <div style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                        <div style={{ color: "var(--color-action-primary)", fontWeight: 600, fontSize: "var(--font-size-body)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
                        {s.vendor && <div style={{ color: "var(--color-text-tertiary)", fontSize: "var(--font-size-caption)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.vendor}</div>}
                      </div>
                    </label>
                    {s.aiFitScore !== null && (
                      <div style={{ textAlign: "right" }}>
                        <div style={{ width: 80, height: 6, background: "var(--color-background-secondary)", borderRadius: 3 }}>
                          <div style={{ width: `${s.aiFitScore}%`, height: "100%", background: "var(--color-action-primary)", borderRadius: 3 }} />
                        </div>
                        <div style={{ fontSize: "var(--font-size-caption)", color: "var(--color-text-secondary)" }}>{s.aiFitScore}/100</div>
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>

            {/* "So sánh giải pháp" — canonical action, POST /business/solutions/compare (2-3 items). */}
            {selectedIds.size >= 2 && (
              <div style={{ marginBottom: "var(--spacing-12)" }}>
                <Button onClick={onCompare} disabled={comparing}>
                  {comparing ? "Đang so sánh…" : `So sánh (${selectedIds.size})`}
                </Button>
              </div>
            )}
            {compareError && <ErrorState message={compareError} />}
            {comparison && (
              <div style={{ marginBottom: "var(--spacing-12)" }}>
                <ComparisonTable items={comparison} />
              </div>
            )}

            <Button style={{ width: "100%", height: 44, fontSize: 14 }} onClick={() => setLeadModalOpen(true)}>
              Nhận tư vấn miễn phí
            </Button>
          </div>
        )}

        {/* AI advisor chat — AIMessage bubbles (canonical component), client-side-only
            history (the API is single-shot per Owner Decision 7, no server persistence). */}
        <div style={{ borderTop: "1px solid var(--color-border-default)", paddingTop: "var(--spacing-16)" }}>
          {messages.length === 0 ? (
            <EmptyState message="Chưa có nhu cầu — nhập nhu cầu của bạn bên dưới để nhận đề xuất từ AI." />
          ) : (
            <div style={{ marginBottom: "var(--spacing-16)" }}>
              {messages.map((m) => (
                <AIMessage key={m.id} role={m.role} text={m.content} timestamp={m.createdAt} />
              ))}
              {asking && <div style={{ color: "var(--color-text-tertiary)", fontSize: "var(--font-size-caption)" }}>AI đang tìm…</div>}
            </div>
          )}
          <form onSubmit={onAsk} style={{ display: "flex", gap: "var(--spacing-8)" }}>
            <div style={{ flex: 1 }}>
              <Input placeholder="Bạn cần giải pháp gì?" value={needsText} onChange={(e) => setNeedsText(e.target.value)} />
            </div>
            <Button type="submit" disabled={asking || !needsText.trim()}>
              {asking ? "Đang gửi…" : "Hỏi AI"}
            </Button>
          </form>
          {askError && <ErrorState message={askError} />}
        </div>
      </div>
      {leadModalOpen && <BusinessLeadModal onClose={() => setLeadModalOpen(false)} />}
    </NavShell>
  );
}

"use client";
import { FormEvent, useEffect, useState } from "react";
import { adminApiFetch, ApiClientError } from "../../lib/api";
import { Button, Card, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: product-keywords (feature: ai-product-keywords, ARCHITECTURE.md
 * §A/§E1). `GET /admin/product-keywords` (PLATFORM_VIEWER+) /
 * `POST`/`PATCH :id/toggle`/`DELETE :id` (PLATFORM_ADMIN only — the backend
 * itself enforces this via method-level `@RequireAdminRole`; a
 * `PLATFORM_VIEWER`/`PLATFORM_SUPPORT` admin can load this screen and see
 * the list, but a mutation attempt gets a real 403 from the API, same as
 * every other role-gated Admin action in this codebase).
 *
 * Shapes mirror `AiSearchKeywordAdminView` in
 * `apps/api/src/product-discovery/product-discovery.service.ts` exactly —
 * `lastResolvedAt: null` = "chưa cập nhật" (never resolved),
 * `lastResolvedProductCount: null` alongside it = never resolved,
 * `0` = "không có sản phẩm phù hợp" (resolved, zero real Accesstrade matches),
 * `>0` = "N sản phẩm". These are three honest, non-error states — none of
 * them fabricate data (USE_CASES.md UC-11).
 *
 * `campaign` (ARCHITECTURE.md §B1/§E1/§I0): the Accesstrade merchant
 * identifier (e.g. "lazada", "30shine_store") this keyword is scoped to —
 * required together with `text`, since Accesstrade's `/v1/datafeeds` has no
 * server-side free-text search. Rendered as a required free-text input, not
 * a `<select>`: Accesstrade's full campaign catalog isn't exposed by any
 * endpoint this feature calls, so the Admin is expected to know the merchant
 * identifier they want, same as they type the keyword text itself.
 */
interface AdminKeywordRow {
  id: string;
  text: string;
  campaign: string;
  order: number;
  isActive: boolean;
  createdByAdminId: string | null;
  lastResolvedAt: string | null;
  lastResolvedProductCount: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Feature: trending-keywords (ARCHITECTURE.md Decision 3). Mirrors
 * `TrendingKeywordCandidateAdminView` in
 * `apps/api/src/product-discovery/product-discovery.service.ts` exactly.
 */
interface TrendingCandidateRow {
  id: string;
  text: string;
  normalizedText: string;
  searchCount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  firstSeenAt: string;
  lastComputedAt: string;
  decidedByAdminId: string | null;
  decidedAt: string | null;
  createdAiSearchKeywordId: string | null;
  createdAt: string;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mo}/${yyyy}`;
}

function formatResolvedAt(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} ${dd}/${mo}`;
}

/** UC-11: three visibly distinct, non-error resolution states. */
function resolutionStatus(k: AdminKeywordRow): string {
  if (k.lastResolvedAt === null || k.lastResolvedProductCount === null) return "Chưa cập nhật — đang chờ làm mới";
  if (k.lastResolvedProductCount === 0) return "Không có sản phẩm phù hợp";
  return `${k.lastResolvedProductCount} sản phẩm, cập nhật lúc ${formatResolvedAt(k.lastResolvedAt)}`;
}

export default function AdminProductKeywordsPage() {
  const [keywords, setKeywords] = useState<AdminKeywordRow[] | null>(null);
  const [accesstradeConfigured, setAccesstradeConfigured] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newText, setNewText] = useState("");
  const [newCampaign, setNewCampaign] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const [candidates, setCandidates] = useState<TrendingCandidateRow[] | null>(null);
  const [candidatesError, setCandidatesError] = useState<string | null>(null);
  const [campaignDrafts, setCampaignDrafts] = useState<Record<string, string>>({});
  const [candidateBusyId, setCandidateBusyId] = useState<string | null>(null);
  const [candidateRowError, setCandidateRowError] = useState<string | null>(null);

  function loadCandidates() {
    adminApiFetch<TrendingCandidateRow[]>("/admin/product-keywords/trending-candidates?status=PENDING")
      .then(setCandidates)
      .catch((err) => setCandidatesError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(loadCandidates, []);

  async function onApproveCandidate(c: TrendingCandidateRow) {
    const campaign = (campaignDrafts[c.id] ?? "").trim();
    if (campaign.length === 0) {
      setCandidateRowError("Chiến dịch không được để trống");
      return;
    }
    setCandidateRowError(null);
    setCandidateBusyId(c.id);
    try {
      await adminApiFetch<TrendingCandidateRow>(`/admin/product-keywords/trending-candidates/${c.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ campaign }),
      });
      setCandidates((prev) => (prev ? prev.filter((row) => row.id !== c.id) : prev));
      load();
    } catch (err) {
      setCandidateRowError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setCandidateBusyId(null);
    }
  }

  async function onRejectCandidate(c: TrendingCandidateRow) {
    if (!confirm(`Từ chối từ khóa "${c.text}"? Từ khóa này sẽ không được đề xuất lại.`)) return;
    setCandidateRowError(null);
    setCandidateBusyId(c.id);
    try {
      await adminApiFetch<TrendingCandidateRow>(`/admin/product-keywords/trending-candidates/${c.id}/reject`, {
        method: "POST",
      });
      setCandidates((prev) => (prev ? prev.filter((row) => row.id !== c.id) : prev));
    } catch (err) {
      setCandidateRowError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setCandidateBusyId(null);
    }
  }

  function load() {
    adminApiFetch<{ items: AdminKeywordRow[]; accesstradeConfigured: boolean }>("/admin/product-keywords")
      .then((res) => {
        setKeywords(res.items);
        setAccesstradeConfigured(res.accesstradeConfigured);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await adminApiFetch<AdminKeywordRow>("/admin/product-keywords", {
        method: "POST",
        body: JSON.stringify({ text: newText, campaign: newCampaign }),
      });
      setNewText("");
      setNewCampaign("");
      load();
    } catch (err) {
      setCreateError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setCreating(false);
    }
  }

  async function onToggle(k: AdminKeywordRow) {
    setRowError(null);
    setBusyId(k.id);
    try {
      await adminApiFetch<AdminKeywordRow>(`/admin/product-keywords/${k.id}/toggle`, { method: "PATCH" });
      load();
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(k: AdminKeywordRow) {
    if (!confirm(`Xóa từ khóa "${k.text}"? Sản phẩm đã lưu (nếu có) cho từ khóa này cũng sẽ bị xóa.`)) return;
    setRowError(null);
    setBusyId(k.id);
    try {
      await adminApiFetch<{ deleted: true }>(`/admin/product-keywords/${k.id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)", maxWidth: 900 }}>
        <h1
          style={{
            fontSize: "var(--font-size-h2)",
            fontWeight: "var(--font-weight-h2)",
            lineHeight: "var(--line-height-h2)",
            marginBottom: "var(--spacing-12)",
          }}
        >
          Từ khóa sản phẩm AI
        </h1>

        {/*
          UC-08: an Admin-facing diagnostic, distinct from what an ordinary
          visitor sees (a visitor has no reason to know the vendor isn't
          configured — Home simply renders nothing). An Admin managing this
          screen specifically needs to know WHY keywords aren't resolving,
          so this honestly surfaces the real backend state rather than
          hiding it.
        */}
        {keywords !== null && !accesstradeConfigured && (
          <div
            style={{
              marginBottom: "var(--spacing-16)",
              padding: "var(--spacing-12)",
              borderRadius: "var(--radius-md)",
              border: "1px dashed var(--color-border-default)",
              background: "var(--color-background-secondary)",
              color: "var(--color-text-secondary)",
              fontSize: "var(--font-size-caption)",
            }}
          >
            Chưa cấu hình nguồn dữ liệu sản phẩm (Accesstrade) — các từ khóa bên dưới sẽ không được làm mới cho đến khi
            có thông tin xác thực Accesstrade thật.
          </div>
        )}

        <Card>
          <form onSubmit={onCreate} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
            <div style={{ display: "flex", gap: "var(--spacing-8)", alignItems: "flex-end", flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <Input
                  label="Từ khóa mới"
                  placeholder="Ví dụ: sữa cho bé"
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div style={{ flex: 1, minWidth: 220 }}>
                <Input
                  label="Mã chiến dịch Accesstrade (ví dụ: lazada, 30shine_store)"
                  helperText="Mã định danh nhà bán trên Accesstrade — Admin cần lấy từ trang quản trị Accesstrade, hệ thống không thể liệt kê sẵn."
                  placeholder="Ví dụ: lazada"
                  value={newCampaign}
                  onChange={(e) => setNewCampaign(e.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <Button type="submit" disabled={creating || newText.trim().length === 0 || newCampaign.trim().length === 0}>
                {creating ? "Đang thêm..." : "Thêm từ khóa"}
              </Button>
            </div>
            {createError && (
              <span role="alert" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-error)" }}>
                {createError}
              </span>
            )}
          </form>
        </Card>

        <h2
          style={{
            fontSize: "var(--font-size-h3)",
            fontWeight: "var(--font-weight-h3)",
            lineHeight: "var(--line-height-h3)",
            marginTop: "var(--spacing-24)",
            marginBottom: "var(--spacing-12)",
          }}
        >
          Từ khóa hot chờ duyệt
        </h2>

        <div>
          {!candidates && !candidatesError && <Skeleton />}
          {candidatesError && <ErrorState message={candidatesError} onRetry={loadCandidates} />}
          {candidates && candidates.length === 0 && <EmptyState message="Không có từ khóa nào đang chờ duyệt." />}
          {candidateRowError && (
            <div style={{ marginBottom: "var(--spacing-12)", color: "var(--color-status-error)" }} role="alert">
              {candidateRowError}
            </div>
          )}

          {candidates && candidates.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 780, borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Từ khóa</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Lượt tìm</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Xuất hiện lần đầu</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Chiến dịch Accesstrade</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {candidates.map((c) => (
                    <tr key={c.id} style={{ borderTop: "1px solid var(--color-border-default)" }}>
                      <td style={{ padding: "var(--spacing-8)" }}>{c.text}</td>
                      <td style={{ padding: "var(--spacing-8)" }}>{c.searchCount} lượt tìm</td>
                      <td style={{ padding: "var(--spacing-8)" }}>{formatDate(c.firstSeenAt)}</td>
                      <td style={{ padding: "var(--spacing-8)" }}>
                        <Input
                          aria-label={`Chiến dịch Accesstrade cho từ khóa ${c.text}`}
                          placeholder="Ví dụ: lazada"
                          value={campaignDrafts[c.id] ?? ""}
                          onChange={(e) => setCampaignDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          maxLength={100}
                        />
                      </td>
                      <td style={{ padding: "var(--spacing-8)" }}>
                        <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                          <Button
                            disabled={candidateBusyId === c.id || (campaignDrafts[c.id] ?? "").trim().length === 0}
                            onClick={() => onApproveCandidate(c)}
                          >
                            Duyệt
                          </Button>
                          <Button variant="destructive" disabled={candidateBusyId === c.id} onClick={() => onRejectCandidate(c)}>
                            Từ chối
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <h2
          style={{
            fontSize: "var(--font-size-h3)",
            fontWeight: "var(--font-weight-h3)",
            lineHeight: "var(--line-height-h3)",
            marginTop: "var(--spacing-24)",
            marginBottom: "var(--spacing-12)",
          }}
        >
          Danh sách từ khóa
        </h2>

        <div style={{ marginTop: "var(--spacing-16)" }}>
          {!keywords && !error && <Skeleton />}
          {error && <ErrorState message={error} onRetry={load} />}
          {keywords && keywords.length === 0 && <EmptyState message="Chưa có từ khóa nào." />}
          {rowError && (
            <div style={{ marginBottom: "var(--spacing-12)", color: "var(--color-status-error)" }} role="alert">
              {rowError}
            </div>
          )}

          {keywords && keywords.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: 860, borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Từ khóa</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Chiến dịch Accesstrade</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Thứ tự</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Trạng thái</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Kết quả</th>
                    <th style={{ textAlign: "left", padding: "var(--spacing-8)" }}>Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {keywords.map((k) => (
                    <tr key={k.id} style={{ borderTop: "1px solid var(--color-border-default)" }}>
                      <td style={{ padding: "var(--spacing-8)" }}>{k.text}</td>
                      <td style={{ padding: "var(--spacing-8)" }}>{k.campaign}</td>
                      <td style={{ padding: "var(--spacing-8)" }}>{k.order}</td>
                      <td style={{ padding: "var(--spacing-8)" }}>
                        <span style={{ color: k.isActive ? "var(--color-status-success)" : "var(--color-text-tertiary)" }}>
                          {k.isActive ? "Đang hoạt động" : "Đã tắt"}
                        </span>
                      </td>
                      <td style={{ padding: "var(--spacing-8)", color: "var(--color-text-tertiary)", fontSize: "var(--font-size-caption)" }}>
                        {resolutionStatus(k)}
                      </td>
                      <td style={{ padding: "var(--spacing-8)" }}>
                        <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                          <Button variant="secondary" disabled={busyId === k.id} onClick={() => onToggle(k)}>
                            {k.isActive ? "Tắt" : "Bật"}
                          </Button>
                          <Button variant="destructive" disabled={busyId === k.id} onClick={() => onDelete(k)}>
                            Xóa
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </NavShell>
  );
}

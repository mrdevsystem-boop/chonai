"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface MemoryEntry {
  id: string;
  category: "shopping" | "family" | "business" | "preferences";
  summary: string;
  createdAt: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  shopping: "Mua sắm",
  family: "Gia đình",
  business: "Doanh nghiệp",
  preferences: "Sở thích",
};

/**
 * Screen: aiMemory (User Web.dc.html `is.aiMemory` + `aiPrivacyRow` in
 * `is.settings`) — GET /ai-memory, DELETE /ai-memory/:id, DELETE
 * /ai-memory, GET /ai-memory/export. Owner Decision 2: Web gets full
 * parity with Mobile (summary/list, privacy/data-rights, delete
 * one/all, export) even though the raw Web mockup only sketches the
 * stat-tile summary view — reusing the existing Settings IA, not a
 * pixel copy of Mobile. The two privacy toggles have no backend field
 * anywhere in the approved scope (same documented deviation as the
 * existing "Thông báo đẩy" toggle) — rendered disabled.
 */
export default function AiMemoryPage() {
  const [items, setItems] = useState<MemoryEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDeleteAll, setConfirmingDeleteAll] = useState(false);

  useEffect(() => {
    load();
  }, []);

  function load() {
    setLoading(true);
    apiFetch<{ items: MemoryEntry[] }>("/ai-memory")
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"))
      .finally(() => setLoading(false));
  }

  async function deleteOne(id: string) {
    try {
      await apiFetch(`/ai-memory/${id}`, { method: "DELETE" });
      setItems((prev) => prev?.filter((i) => i.id !== id) ?? null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không thể xoá dữ liệu");
    }
  }

  async function deleteAll() {
    try {
      await apiFetch("/ai-memory", { method: "DELETE" });
      setItems([]);
      setConfirmingDeleteAll(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không thể xoá dữ liệu");
    }
  }

  async function exportJson() {
    try {
      const res = await apiFetch<{ exportedAt: string; items: MemoryEntry[] }>("/ai-memory/export");
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chonai-ai-memory-export.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Không thể xuất dữ liệu");
    }
  }

  const counts = (items ?? []).reduce<Record<string, number>>((acc, item) => {
    acc[item.category] = (acc[item.category] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 640 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-8)" }}>AI Memory</h1>
        <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--spacing-16)" }}>
          Những gì CHỌNAI ghi nhớ để cá nhân hoá trải nghiệm của bạn.
        </p>

        {loading && <Skeleton height={120} />}
        {error && <ErrorState message={error} />}

        {!loading && items && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "var(--spacing-12)", marginBottom: "var(--spacing-24)" }}>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <Card key={key}>
                  <div style={{ color: "var(--color-text-tertiary)", fontSize: 13 }}>{label}</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{counts[key] ?? 0}</div>
                </Card>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", marginBottom: "var(--spacing-24)" }}>
              {items.length === 0 && <p style={{ color: "var(--color-text-tertiary)" }}>Chưa có dữ liệu nào được ghi nhớ.</p>}
              {items.map((item) => (
                <Card key={item.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div>{item.summary}</div>
                      <div style={{ color: "var(--color-text-tertiary)", fontSize: 12 }}>{CATEGORY_LABELS[item.category] ?? item.category}</div>
                    </div>
                    {/* Final Design Audit: same bug class already fixed
                        elsewhere this session (Admin/Web Settings logout,
                        MemberRow, Family Settings) — raw <button>, no
                        `chonai-btn` class, zero hover/focus/disabled. */}
                    <button
                      onClick={() => deleteOne(item.id)}
                      aria-label="Xoá"
                      className="chonai-btn"
                      style={{ background: "none", border: "none", color: "var(--color-status-error)", cursor: "pointer", fontSize: 13 }}
                    >
                      Xoá
                    </button>
                  </div>
                </Card>
              ))}
            </div>

            <div style={{ borderTop: "1px solid var(--color-border-default)", paddingTop: "var(--spacing-16)" }}>
              <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: "var(--spacing-12)" }}>Quyền dữ liệu của bạn</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)", marginBottom: "var(--spacing-16)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13 }}>Cá nhân hoá</span>
                  <input type="checkbox" checked disabled aria-label="Cá nhân hoá (chưa khả dụng)" />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13 }}>Lịch sử mua hàng</span>
                  <input type="checkbox" checked disabled aria-label="Lịch sử mua hàng (chưa khả dụng)" />
                </div>
              </div>

              <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                <Button onClick={exportJson}>Tải dữ liệu (JSON)</Button>
                {!confirmingDeleteAll ? (
                  <button
                    onClick={() => setConfirmingDeleteAll(true)}
                    disabled={items.length === 0}
                    className="chonai-btn"
                    style={{
                      background: "none",
                      border: "1px solid var(--color-status-error)",
                      color: "var(--color-status-error)",
                      borderRadius: "var(--radius-md)",
                      padding: "0 var(--spacing-16)",
                      cursor: items.length === 0 ? "default" : "pointer",
                      opacity: items.length === 0 ? 0.5 : 1,
                    }}
                  >
                    Xoá tất cả dữ liệu
                  </button>
                ) : (
                  <div style={{ display: "flex", gap: "var(--spacing-8)", alignItems: "center" }}>
                    <span style={{ fontSize: 13 }}>Bạn có chắc chắn?</span>
                    <button onClick={deleteAll} className="chonai-btn chonai-btn--destructive" style={{ borderRadius: "var(--radius-md)", padding: "0 var(--spacing-12)", height: 36, cursor: "pointer" }}>
                      Xoá
                    </button>
                    <button onClick={() => setConfirmingDeleteAll(false)} className="chonai-btn" style={{ background: "none", border: "none", cursor: "pointer" }}>
                      Huỷ
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </NavShell>
  );
}

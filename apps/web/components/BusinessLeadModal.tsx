"use client";
import { useState } from "react";
import { apiFetch, ApiClientError } from "../lib/api";
import { Button, Card, ErrorState, Input } from "./ui";
import { Modal } from "./Modal";

const companySizeOptions = ["1-5 nhân sự", "5-20 nhân sự", "20-50 nhân sự", "50-200 nhân sự", "200+ nhân sự"];
const budgetOptions = ["<5 triệu/tháng", "5-20 triệu/tháng", "20-50 triệu/tháng", "50-100 triệu/tháng", ">100 triệu/tháng"];
const needsOptions: [string, string][] = [
  ["accounting", "Kế toán"],
  ["einvoice", "Hoá đơn điện tử"],
  ["digital_signature", "Chữ ký số"],
  ["hr", "Nhân sự"],
  ["other", "Khác"],
];

/**
 * Screen: businessLead (`User Web.dc.html#businessLead`) —
 * `chrome:"modal"`, `route:"/profile/business"` (same route as the
 * business screen itself — the form is a dialog ON that screen, not a
 * separate page), `responsive:"Centered dialog, fixed max-width at all
 * viewports"`. The prior implementation was a full page at
 * /settings/business/lead — this Modal supersedes it (Phase 6), reusing
 * every field/validation/submit-shape from that page unchanged, since the
 * form logic itself was already correct — only the `chrome` (page vs
 * modal) was wrong. POST /business/leads; field set is the approved 7
 * fields + consent (Owner Decision 2, CHONAI_SOURCE_CONFLICT_DECISIONS.md).
 * companySizeRange/budgetRange option sets are a working, explicitly-
 * illustrative set (Owner Decision 3 — free text, not a constrained enum).
 */
export function BusinessLeadModal({ onClose }: { onClose: () => void }) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companySizeRange, setCompanySizeRange] = useState("");
  const [budgetRange, setBudgetRange] = useState("");
  const [needs, setNeeds] = useState<Set<string>>(new Set());
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function toggleNeed(value: string) {
    setNeeds((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !email.trim()) {
      setError("Vui lòng điền họ tên, số điện thoại và email");
      return;
    }
    if (needs.size === 0) {
      setError("Chọn ít nhất một nhu cầu");
      return;
    }
    if (!consent) {
      setError("Bạn cần đồng ý để CHỌNAI chuyển yêu cầu tư vấn");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/business/leads", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          ...(companyName.trim() ? { companyName: companyName.trim() } : {}),
          ...(companySizeRange ? { companySizeRange } : {}),
          ...(budgetRange ? { budgetRange } : {}),
          needs: Array.from(needs),
          consent: true,
        }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  if (submitted) {
    return (
      <Modal title="Nhận tư vấn miễn phí" onClose={onClose}>
        <Card>
          <p>Đã gửi yêu cầu tư vấn. CHỌNAI sẽ liên hệ với bạn sớm nhất.</p>
          <div style={{ marginTop: "var(--spacing-12)" }}>
            <Button onClick={onClose}>Đóng</Button>
          </div>
        </Card>
      </Modal>
    );
  }

  return (
    <Modal title="Nhận tư vấn miễn phí" onClose={onClose}>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
        <Input label="Họ và tên" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <Input label="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Tên doanh nghiệp" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />

        <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
          <span style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}>Số lượng nhân sự</span>
          <select
            value={companySizeRange}
            onChange={(e) => setCompanySizeRange(e.target.value)}
            className="chonai-input"
            style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)", fontSize: "var(--font-size-body)", width: "100%" }}
          >
            <option value="">Chọn</option>
            {companySizeOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
          <span style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}>Ngân sách dự kiến</span>
          <select
            value={budgetRange}
            onChange={(e) => setBudgetRange(e.target.value)}
            className="chonai-input"
            style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)", fontSize: "var(--font-size-body)", width: "100%" }}
          >
            <option value="">Chọn</option>
            {budgetOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>

        <div>
          <span style={{ fontSize: "var(--font-size-caption)", color: "var(--color-text-tertiary)", fontWeight: 600 }}>NHU CẦU</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-8)", marginTop: "var(--spacing-8)" }}>
            {needsOptions.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => toggleNeed(value)}
                style={{
                  height: 32,
                  padding: "0 var(--spacing-12)",
                  borderRadius: "var(--radius-pill)",
                  border: "none",
                  background: needs.has(value) ? "var(--color-action-secondary)" : "var(--color-background-secondary)",
                  color: needs.has(value) ? "var(--color-action-primary)" : "var(--color-text-secondary)",
                  fontWeight: 500,
                  fontSize: "var(--font-size-caption)",
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label style={{ display: "flex", alignItems: "flex-start", gap: "var(--spacing-8)", fontSize: "var(--font-size-body)" }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2 }} />
          <span>Tôi đồng ý để CHỌNAI chuyển thông tin này tới đơn vị tư vấn phù hợp</span>
        </label>

        {error && <ErrorState message={error} />}
        <div style={{ display: "flex", gap: "var(--spacing-12)" }}>
          <Button type="submit" disabled={saving}>
            {saving ? "Đang gửi…" : "Gửi yêu cầu"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Huỷ
          </Button>
        </div>
      </form>
    </Modal>
  );
}

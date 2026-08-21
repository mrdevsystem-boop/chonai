"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../../lib/api";
import { Button, Card, ErrorState, Input } from "../../../../components/ui";
import { NavShell } from "../../../../components/NavShell";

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
 * Screen: businessLead (Mobile.dc.html `is.businessLead` equivalent) —
 * POST /business/leads. Field set is the approved 7 fields + consent
 * (Owner Decision 2). companySizeRange/budgetRange option sets below are
 * a working, explicitly-illustrative set (Owner Decision 3 — stored as
 * free text, not a constrained enum). The raw mockup shows no consent
 * checkbox — added here because CreateLeadDto requires `consent: true`,
 * the same documented technical necessity as the Mobile equivalent.
 */
export default function BusinessLeadPage() {
  const router = useRouter();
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
      <NavShell>
        <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
          <Card>
            <p>Đã gửi yêu cầu tư vấn. CHỌNAI sẽ liên hệ với bạn sớm nhất.</p>
            <div style={{ marginTop: "var(--spacing-12)" }}>
              <Button onClick={() => router.push("/settings/business")}>Quay lại</Button>
            </div>
          </Card>
        </div>
      </NavShell>
    );
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 420 }}>
        <h1 style={{ fontSize: 20, marginBottom: "var(--spacing-16)" }}>Nhận tư vấn miễn phí</h1>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Họ và tên</span>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Số điện thoại</span>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Email</span>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Tên doanh nghiệp</span>
            <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Số lượng nhân sự</span>
            <select
              value={companySizeRange}
              onChange={(e) => setCompanySizeRange(e.target.value)}
              style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)", fontSize: 14 }}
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
            <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Ngân sách dự kiến</span>
            <select
              value={budgetRange}
              onChange={(e) => setBudgetRange(e.target.value)}
              style={{ border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-md)", padding: "var(--spacing-12)", fontSize: 14 }}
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
            <span style={{ fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600 }}>NHU CẦU</span>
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
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: "flex", alignItems: "flex-start", gap: "var(--spacing-8)", fontSize: 13 }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 2 }} />
            <span>Tôi đồng ý để CHỌNAI chuyển thông tin này tới đơn vị tư vấn phù hợp</span>
          </label>

          {error && <ErrorState message={error} />}
          <Button type="submit" disabled={saving}>
            {saving ? "Đang gửi…" : "Gửi yêu cầu"}
          </Button>
        </form>
      </div>
    </NavShell>
  );
}

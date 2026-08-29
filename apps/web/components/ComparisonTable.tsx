"use client";
import { formatVndPrice } from "./ProductCard";

/**
 * Screen: business (`User Web.dc.html#business`) names `components:
 * ["AIMessage","ComparisonTable","Card"]`. `ComparisonTable` has no entry
 * in COMPONENT_SPEC.md (no props/variants/states/dimensions specified
 * anywhere) — the only canonical guidance is the name itself plus the
 * `business` screen's own action list ("So sánh giải pháp"/"Compare
 * solutions"). Built as a real <table> — rows = solution attributes,
 * columns = the 2-3 compared solutions — matching exactly what
 * `POST /business/solutions/compare` (already-approved API,
 * CHONAI_API_DB_CONTRACT.md §3, "Compare 2-3") returns, and reusing the
 * table/th/td tokens already approved for Admin and just extended to Web's
 * globals.css for this exact purpose. No new color/spacing/component was
 * invented — this is the minimal, literal reading of an unspecified name.
 */
export interface ComparisonSolution {
  id: string;
  name: string;
  vendor: string | null;
  category: string;
  priceFrom: string | null;
  priceUnit: string | null;
  aiFitScore: number | null;
  trustedByCount: number | null;
  rating: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  accounting: "Kế toán",
  einvoice: "Hoá đơn điện tử",
  digital_signature: "Chữ ký số",
  hr: "Nhân sự",
  other: "Khác",
};

/** `price_unit` is already seeded with its leading slash ("/tháng") — reuses
 * the existing ProductCard.formatVndPrice (Deal Radar's own established VND
 * formatter, dot-separated thousands) rather than inventing a new one. */
function formatPrice(priceFrom: string | null, priceUnit: string | null): string {
  if (!priceFrom) return "—";
  const formatted = formatVndPrice(priceFrom);
  return priceUnit ? `${formatted} ${priceUnit}` : formatted;
}

export function ComparisonTable({ items }: { items: ComparisonSolution[] }) {
  const rows: Array<{ label: string; render: (s: ComparisonSolution) => React.ReactNode }> = [
    { label: "Nhà cung cấp", render: (s) => s.vendor ?? "—" },
    { label: "Danh mục", render: (s) => CATEGORY_LABELS[s.category] ?? s.category },
    { label: "Giá từ", render: (s) => formatPrice(s.priceFrom, s.priceUnit) },
    { label: "Điểm phù hợp AI", render: (s) => (s.aiFitScore !== null ? `${s.aiFitScore}/100` : "—") },
    { label: "Đánh giá", render: (s) => (s.rating !== null ? `${s.rating}/5` : "—") },
    { label: "Số DN tin dùng", render: (s) => (s.trustedByCount !== null ? s.trustedByCount.toLocaleString("vi-VN") : "—") },
  ];

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ minWidth: 480 }}>
        <thead>
          <tr>
            <th></th>
            {items.map((s) => (
              <th key={s.id} style={{ color: "var(--color-text-primary)", fontSize: "var(--font-size-body)", fontWeight: 600 }}>
                {s.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {items.map((s) => (
                <td key={s.id}>{row.render(s)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

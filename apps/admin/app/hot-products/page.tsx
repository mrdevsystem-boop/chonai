"use client";
import { CSSProperties, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { adminApiFetch, ApiClientError, getCurrentAdminRole } from "../../lib/api";
import { Button, Card, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: hot-products (feature: hot-products, ARCHITECTURE.md "Admin
 * (`apps/admin`)" + "Admin API"). `GET /admin/hot-products` is
 * PLATFORM_VIEWER+; every mutation (PATCH / POST / DELETE / `refresh` /
 * `preview-url`) is PLATFORM_ADMIN only — enforced by the backend with a real
 * 403. Like `product-keywords`, this screen still loads read-only for a
 * viewer; additionally, the write controls are disabled when the decoded
 * token role (display-only hint, never an authority — see
 * `getCurrentAdminRole()`) is not PLATFORM_ADMIN, so a viewer is not offered
 * buttons that can only 403.
 *
 * Shapes mirror `AdminHotProduct` / `AdminHotProductList` / `UrlPreviewResult`
 * / `HotRefreshSummary` in `apps/api/src/hot-products/` exactly.
 */
interface HotProductRow {
  id: string;
  source: "tiki" | "manual";
  sourceLabel: string;
  externalId: string;
  categorySlug: string;
  categoryLabel: string;
  name: string;
  brand: string | null;
  imageUrl: string;
  price: number;
  listPrice: number | null;
  discountPercent: number | null;
  rating: number | null;
  reviewCount: number;
  soldCount: number | null;
  sellerName: string | null;
  productUrl: string;
  affiliateUrlOverride: string | null;
  isHidden: boolean;
  isPinned: boolean;
  rank: number;
  lastSeenAt: string;
  isStale: boolean;
  url: string;
  linkType: "affiliate" | "direct";
  createdAt: string;
  updatedAt: string;
}

interface AffiliateStatus {
  wrapEnabled: boolean;
  healthy: boolean | null;
  checkedAt: string | null;
}

interface HotListResponse {
  items: HotProductRow[];
  categories: { slug: string; label: string }[];
  affiliate: AffiliateStatus;
}

interface PreviewResult {
  name: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  brand: string | null;
  siteName: string | null;
  finalUrl: string;
  empty: boolean;
}

interface RefreshResult {
  skipped: boolean;
  startedAt: string;
  finishedAt: string;
  categories: { slug: string; status: "ok" | "failed"; fetched: number; removed: number; error?: string }[];
  affiliate: { wrapEnabled: boolean; healthy: boolean | null };
  cleanedUp: number;
}

const GENERIC_ERROR = "Có lỗi xảy ra";
const CAN_WRITE_ROLE = "PLATFORM_ADMIN";

const EMPTY_FORM = {
  name: "",
  imageUrl: "",
  price: "",
  listPrice: "",
  categorySlug: "",
  productUrl: "",
  affiliateUrlOverride: "",
  brand: "",
  sellerName: "",
};

function isHttpUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value);
}

/** Only render links/images whose scheme is http(s) — never `javascript:` etc. */
function isSafeHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

const moneyFormat = new Intl.NumberFormat("vi-VN");
function formatMoney(n: number): string {
  return `${moneyFormat.format(n)} ₫`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} ${dd}/${mo}`;
}

function affiliateStatusText(a: AffiliateStatus): string {
  if (!a.wrapEnabled) {
    return "Chưa cấu hình bọc link Accesstrade — sản phẩm Tiki dùng link trực tiếp (trừ khi bạn nhập link affiliate riêng cho từng sản phẩm).";
  }
  if (a.healthy === true) {
    return `Đã bật bọc link affiliate Accesstrade cho sản phẩm Tiki — đang hoạt động bình thường${a.checkedAt ? ` (kiểm tra lúc ${formatTime(a.checkedAt)})` : ""}.`;
  }
  if (a.healthy === false) {
    return `Đã bật bọc link affiliate Accesstrade nhưng link đang lỗi — tạm dùng link trực tiếp cho tới lần làm mới tiếp theo${a.checkedAt ? ` (kiểm tra lúc ${formatTime(a.checkedAt)})` : ""}.`;
  }
  return "Đã bật bọc link affiliate Accesstrade cho sản phẩm Tiki — chưa kiểm tra tình trạng link. Bấm “Làm mới ngay” để kiểm tra.";
}

const h2Style: CSSProperties = {
  fontSize: "var(--font-size-h3)",
  fontWeight: "var(--font-weight-h3)",
  lineHeight: "var(--line-height-h3)",
};

const tdStyle: CSSProperties = { padding: "var(--spacing-8)", verticalAlign: "top" };
const thStyle: CSSProperties = { textAlign: "left", padding: "var(--spacing-8)" };
const smallBtn: CSSProperties = { padding: "var(--spacing-8) var(--spacing-12)" };
const captionStyle: CSSProperties = { fontSize: "var(--font-size-caption)", color: "var(--color-text-tertiary)" };

const selectStyle: CSSProperties = {
  border: "1px solid var(--color-border-default)",
  borderRadius: "var(--radius-md)",
  padding: "var(--spacing-12)",
  fontSize: "var(--font-size-body)",
  lineHeight: "var(--line-height-body)",
  minHeight: "var(--touch-target-min)",
  background: "var(--color-background-surface)",
  color: "var(--color-text-primary)",
  width: "100%",
};

function Badge({ children, tone }: { children: string; tone: "muted" | "primary" | "warning" }) {
  const color =
    tone === "primary" ? "var(--color-action-primary)" : tone === "warning" ? "var(--color-status-error)" : "var(--color-text-tertiary)";
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: "var(--font-size-caption)",
        fontWeight: 600,
        color,
        border: `1px solid ${color}`,
        borderRadius: "var(--radius-sm)",
        padding: "0 var(--spacing-8)",
        marginRight: "var(--spacing-4)",
        marginTop: "var(--spacing-4)",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

/** One table row; owns the draft of the inline affiliate-link input. */
function HotRow({
  item,
  canWrite,
  busy,
  onPatch,
  onDelete,
}: {
  item: HotProductRow;
  canWrite: boolean;
  busy: boolean;
  onPatch: (item: HotProductRow, body: Record<string, unknown>) => Promise<boolean>;
  onDelete: (item: HotProductRow) => void;
}) {
  const [draft, setDraft] = useState(item.affiliateUrlOverride ?? "");
  const [draftError, setDraftError] = useState<string | null>(null);

  // Re-sync after a refetch (e.g. the override was saved / cleared).
  useEffect(() => {
    setDraft(item.affiliateUrlOverride ?? "");
  }, [item.affiliateUrlOverride]);

  const dirty = draft.trim() !== (item.affiliateUrlOverride ?? "");

  async function onSaveOverride() {
    const value = draft.trim();
    if (value !== "" && !isHttpUrl(value)) {
      setDraftError("Link affiliate phải bắt đầu bằng http:// hoặc https://");
      return;
    }
    setDraftError(null);
    await onPatch(item, { affiliateUrlOverride: value === "" ? null : value });
  }

  // A hidden row is dimmed (content only — the controls stay fully legible).
  const dim: CSSProperties = item.isHidden ? { opacity: 0.55 } : {};

  return (
    <tr style={{ borderTop: "1px solid var(--color-border-default)" }}>
      <td style={{ ...tdStyle, ...dim }}>
        {isSafeHttpUrl(item.imageUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            width={48}
            height={48}
            style={{ width: 48, height: 48, objectFit: "contain", borderRadius: "var(--radius-sm)", background: "var(--color-background-secondary)" }}
          />
        ) : (
          <div style={{ width: 48, height: 48, borderRadius: "var(--radius-sm)", background: "var(--color-background-secondary)" }} />
        )}
      </td>
      <td style={{ ...tdStyle, ...dim, maxWidth: 260 }}>
        {isSafeHttpUrl(item.productUrl) ? (
          <a href={item.productUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, wordBreak: "break-word" }}>
            {item.name}
          </a>
        ) : (
          <span style={{ fontWeight: 600, wordBreak: "break-word" }}>{item.name}</span>
        )}
        <div>
          {item.isHidden && <Badge tone="muted">Đã ẩn</Badge>}
          {item.isPinned && <Badge tone="primary">Đã ghim</Badge>}
          {item.isStale && <Badge tone="warning">Đã quá hạn</Badge>}
          {item.source === "manual" && <Badge tone="muted">Thêm thủ công</Badge>}
        </div>
      </td>
      <td style={{ ...tdStyle, ...dim }}>{item.categoryLabel}</td>
      <td style={{ ...tdStyle, ...dim }}>{item.sourceLabel}</td>
      <td style={{ ...tdStyle, ...dim, whiteSpace: "nowrap" }}>
        <div>{formatMoney(item.price)}</div>
        {item.listPrice !== null && (
          <div style={captionStyle}>
            <s>{formatMoney(item.listPrice)}</s>
            {item.discountPercent !== null ? ` (-${item.discountPercent}%)` : ""}
          </div>
        )}
      </td>
      <td style={tdStyle}>{item.soldCount === null ? "—" : moneyFormat.format(item.soldCount)}</td>
      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
        <span style={{ color: item.linkType === "affiliate" ? "var(--color-status-success)" : "var(--color-text-secondary)", fontWeight: 600 }}>
          {item.linkType === "affiliate" ? "Có link aff" : "Link trực tiếp"}
        </span>
      </td>
      <td style={tdStyle}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
          <Button
            variant="secondary"
            style={smallBtn}
            disabled={!canWrite || busy}
            onClick={() => onPatch(item, { isHidden: !item.isHidden })}
          >
            {item.isHidden ? "Hiện" : "Ẩn"}
          </Button>
          <Button
            variant="secondary"
            style={smallBtn}
            disabled={!canWrite || busy}
            onClick={() => onPatch(item, { isPinned: !item.isPinned })}
          >
            {item.isPinned ? "Bỏ ghim" : "Ghim"}
          </Button>
        </div>
      </td>
      <td style={{ ...tdStyle, minWidth: 260 }}>
        <div style={{ display: "flex", gap: "var(--spacing-8)", alignItems: "flex-start" }}>
          <div style={{ flex: 1 }}>
            <Input
              aria-label={`Link affiliate cho sản phẩm ${item.name}`}
              placeholder="https://… (để trống = xóa)"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setDraftError(null);
              }}
              errorText={draftError ?? undefined}
              disabled={!canWrite || busy}
            />
          </div>
          <Button style={smallBtn} disabled={!canWrite || busy || !dirty} onClick={onSaveOverride}>
            Lưu
          </Button>
        </div>
      </td>
      <td style={tdStyle}>
        {item.source === "manual" && (
          <Button variant="destructive" style={smallBtn} disabled={!canWrite || busy} onClick={() => onDelete(item)}>
            Xóa
          </Button>
        )}
      </td>
    </tr>
  );
}

export default function AdminHotProductsPage() {
  const [items, setItems] = useState<HotProductRow[] | null>(null);
  const [categories, setCategories] = useState<{ slug: string; label: string }[]>([]);
  const [affiliate, setAffiliate] = useState<AffiliateStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState("");
  const [includeHidden, setIncludeHidden] = useState(false);

  // null on server + first client render (localStorage), filled after mount — avoids a hydration mismatch.
  const [role, setRole] = useState<string | null>(null);
  const canWrite = role === CAN_WRITE_ROLE;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshResult, setRefreshResult] = useState<RefreshResult | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdNote, setCreatedNote] = useState<string | null>(null);

  const requestSeq = useRef(0);

  useEffect(() => {
    setRole(getCurrentAdminRole());
  }, []);

  const load = useCallback(() => {
    const seq = ++requestSeq.current;
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (includeHidden) params.set("includeHidden", "true");
    const qs = params.toString();
    return adminApiFetch<HotListResponse>(`/admin/hot-products${qs ? `?${qs}` : ""}`)
      .then((res) => {
        if (seq !== requestSeq.current) return; // a newer request superseded this one
        setItems(res.items);
        setCategories(res.categories);
        setAffiliate(res.affiliate);
        setError(null);
      })
      .catch((err) => {
        if (seq !== requestSeq.current) return;
        setError(err instanceof Error ? err.message : "Không tải được dữ liệu");
      });
  }, [category, includeHidden]);

  useEffect(() => {
    load();
  }, [load]);

  async function onPatch(item: HotProductRow, body: Record<string, unknown>): Promise<boolean> {
    setRowError(null);
    setBusyId(item.id);
    try {
      await adminApiFetch<HotProductRow>(`/admin/hot-products/${item.id}`, { method: "PATCH", body: JSON.stringify(body) });
      await load();
      return true;
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(item: HotProductRow) {
    if (!confirm(`Xóa sản phẩm "${item.name}"? Thao tác này không thể hoàn tác.`)) return;
    setRowError(null);
    setBusyId(item.id);
    try {
      await adminApiFetch<{ deleted: true }>(`/admin/hot-products/${item.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setRowError(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
    } finally {
      setBusyId(null);
    }
  }

  async function onRefresh() {
    setRefreshError(null);
    setRefreshResult(null);
    setRefreshing(true);
    try {
      const res = await adminApiFetch<RefreshResult>("/admin/hot-products/refresh", { method: "POST" });
      setRefreshResult(res);
      await load();
    } catch (err) {
      setRefreshError(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
    } finally {
      setRefreshing(false);
    }
  }

  async function onPreview() {
    const url = previewUrl.trim();
    setPreviewNote(null);
    setPreviewError(null);
    if (!isHttpUrl(url)) {
      setPreviewError("Link sản phẩm phải bắt đầu bằng http:// hoặc https://");
      return;
    }
    setPreviewing(true);
    try {
      const res = await adminApiFetch<PreviewResult>("/admin/hot-products/preview-url", {
        method: "POST",
        body: JSON.stringify({ url }),
      });
      setForm((prev) => ({
        ...prev,
        name: res.name ?? prev.name,
        imageUrl: res.imageUrl ?? prev.imageUrl,
        price: res.price !== null && res.price !== undefined ? String(res.price) : prev.price,
        brand: res.brand ?? prev.brand,
        productUrl: prev.productUrl || res.finalUrl || url,
      }));
      if (res.empty) {
        setPreviewNote(
          "Không lấy được thông tin tự động từ trang này (nhiều sàn như Shopee, Lazada chặn truy cập tự động). Bạn hãy nhập tay các trường bên dưới."
        );
      } else {
        const currencyNote =
          res.currency && res.currency.toUpperCase() !== "VND" ? ` Lưu ý: giá lấy được tính theo ${res.currency}, hãy kiểm tra lại.` : "";
        setPreviewNote(`Đã điền sẵn thông tin tìm thấy — hãy kiểm tra và bổ sung các trường còn thiếu.${currencyNote}`);
      }
    } catch (err) {
      setPreviewError(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
    } finally {
      setPreviewing(false);
    }
  }

  function setField(key: keyof typeof EMPTY_FORM, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreatedNote(null);

    const price = Number(form.price);
    if (!Number.isFinite(price) || price <= 0) return setCreateError("Giá bán phải là số lớn hơn 0");
    let listPrice: number | undefined;
    if (form.listPrice.trim() !== "") {
      listPrice = Number(form.listPrice);
      if (!Number.isFinite(listPrice) || listPrice <= 0) return setCreateError("Giá gốc phải là số lớn hơn 0");
    }
    if (!isHttpUrl(form.imageUrl.trim())) return setCreateError("Link ảnh phải bắt đầu bằng http:// hoặc https://");
    if (!isHttpUrl(form.productUrl.trim())) return setCreateError("Link sản phẩm phải bắt đầu bằng http:// hoặc https://");
    const override = form.affiliateUrlOverride.trim();
    if (override !== "" && !isHttpUrl(override)) return setCreateError("Link affiliate phải bắt đầu bằng http:// hoặc https://");
    if (!form.categorySlug) return setCreateError("Vui lòng chọn danh mục");

    const body: Record<string, unknown> = {
      name: form.name.trim(),
      imageUrl: form.imageUrl.trim(),
      price,
      categorySlug: form.categorySlug,
      productUrl: form.productUrl.trim(),
    };
    if (listPrice !== undefined) body.listPrice = listPrice;
    if (override !== "") body.affiliateUrlOverride = override;
    if (form.brand.trim() !== "") body.brand = form.brand.trim();
    if (form.sellerName.trim() !== "") body.sellerName = form.sellerName.trim();

    setCreating(true);
    try {
      await adminApiFetch<HotProductRow>("/admin/hot-products", { method: "POST", body: JSON.stringify(body) });
      setForm(EMPTY_FORM);
      setPreviewUrl("");
      setPreviewNote(null);
      setPreviewError(null);
      setCreatedNote(`Đã thêm sản phẩm vào danh mục "${categoryLabel(body.categorySlug as string)}".`);
      // Switch the list to the new product's category so it is visible straight away.
      if (category !== body.categorySlug) setCategory(body.categorySlug as string);
      else await load();
    } catch (err) {
      setCreateError(err instanceof ApiClientError ? err.message : GENERIC_ERROR);
    } finally {
      setCreating(false);
    }
  }

  const categoryLabel = (slug: string) => categories.find((c) => c.slug === slug)?.label ?? slug;

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)" }}>
        <h1
          style={{
            fontSize: "var(--font-size-h2)",
            fontWeight: "var(--font-weight-h2)",
            lineHeight: "var(--line-height-h2)",
            marginBottom: "var(--spacing-12)",
          }}
        >
          Sản phẩm hot
        </h1>

        <Card>
          <div style={{ display: "flex", gap: "var(--spacing-12)", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220, fontSize: "var(--font-size-caption)", color: "var(--color-text-secondary)" }}>
              {affiliate ? affiliateStatusText(affiliate) : "Đang tải tình trạng link affiliate…"}
            </div>
            <Button onClick={onRefresh} disabled={!canWrite || refreshing}>
              {refreshing ? "Đang làm mới…" : "Làm mới ngay"}
            </Button>
          </div>
          {refreshing && (
            <div role="status" style={{ marginTop: "var(--spacing-12)", ...captionStyle }}>
              Đang lấy dữ liệu mới từ Tiki, vui lòng chờ vài giây…
            </div>
          )}
          {refreshError && (
            <div role="alert" style={{ marginTop: "var(--spacing-12)", color: "var(--color-status-error)" }}>
              {refreshError}
            </div>
          )}
          {refreshResult && (
            <div role="status" style={{ marginTop: "var(--spacing-12)", fontSize: "var(--font-size-caption)" }}>
              {refreshResult.skipped ? (
                <div>Một lần làm mới khác đang chạy nên lần này được bỏ qua. Hãy thử lại sau ít phút.</div>
              ) : (
                <>
                  <div style={{ fontWeight: 600, marginBottom: "var(--spacing-4)" }}>
                    Kết quả làm mới (xong lúc {formatTime(refreshResult.finishedAt)}):
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "var(--spacing-20)" }}>
                    {refreshResult.categories.map((c) => (
                      <li key={c.slug} style={{ color: c.status === "ok" ? "var(--color-text-secondary)" : "var(--color-status-error)" }}>
                        {categoryLabel(c.slug)}:{" "}
                        {c.status === "ok"
                          ? `thành công, lấy ${c.fetched} sản phẩm, gỡ ${c.removed} sản phẩm không còn trong danh sách`
                          : `thất bại${c.error ? ` (${c.error})` : ""} — giữ nguyên dữ liệu cũ`}
                      </li>
                    ))}
                  </ul>
                  {refreshResult.cleanedUp > 0 && (
                    <div style={{ marginTop: "var(--spacing-4)" }}>Đã dọn {refreshResult.cleanedUp} sản phẩm Tiki quá cũ.</div>
                  )}
                </>
              )}
            </div>
          )}
          {role !== null && !canWrite && (
            <div style={{ marginTop: "var(--spacing-12)", ...captionStyle }}>
              Bạn chỉ có quyền xem — các thao tác chỉnh sửa chỉ dành cho quản trị viên nền tảng.
            </div>
          )}
        </Card>

        <div style={{ marginTop: "var(--spacing-16)" }}>
          <Button variant="secondary" aria-expanded={formOpen} onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? "Đóng form thêm sản phẩm" : "Thêm sản phẩm thủ công"}
          </Button>
        </div>

        {formOpen && (
          <div style={{ marginTop: "var(--spacing-12)" }}>
            <Card>
              <h2 style={{ ...h2Style, marginBottom: "var(--spacing-12)" }}>Thêm sản phẩm thủ công</h2>

              <div style={{ display: "flex", gap: "var(--spacing-8)", alignItems: "flex-end", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <Input
                    label="Dán link sản phẩm để lấy thông tin tự động"
                    helperText="Không bắt buộc. Một số sàn (Shopee, Lazada) chặn truy cập tự động nên có thể phải nhập tay."
                    placeholder="https://…"
                    value={previewUrl}
                    onChange={(e) => setPreviewUrl(e.target.value)}
                    disabled={!canWrite}
                  />
                </div>
                <Button variant="secondary" type="button" onClick={onPreview} disabled={!canWrite || previewing || previewUrl.trim() === ""}>
                  {previewing ? "Đang lấy…" : "Lấy thông tin"}
                </Button>
              </div>
              {previewNote && (
                <div role="status" style={{ marginTop: "var(--spacing-8)", fontSize: "var(--font-size-caption)", color: "var(--color-text-secondary)" }}>
                  {previewNote}
                </div>
              )}
              {previewError && (
                <div role="alert" style={{ marginTop: "var(--spacing-8)", fontSize: "var(--font-size-caption)", color: "var(--color-status-error)" }}>
                  {previewError}
                </div>
              )}

              <form onSubmit={onCreate} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-12)", marginTop: "var(--spacing-16)" }}>
                <Input label="Tên sản phẩm *" value={form.name} onChange={(e) => setField("name", e.target.value)} maxLength={300} required disabled={!canWrite} />
                <Input
                  label="Ảnh sản phẩm (link) *"
                  placeholder="https://…"
                  value={form.imageUrl}
                  onChange={(e) => setField("imageUrl", e.target.value)}
                  required
                  disabled={!canWrite}
                />
                <div style={{ display: "flex", gap: "var(--spacing-12)", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <Input
                      label="Giá bán (₫) *"
                      type="number"
                      min={1}
                      step="any"
                      value={form.price}
                      onChange={(e) => setField("price", e.target.value)}
                      required
                      disabled={!canWrite}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <Input
                      label="Giá gốc (₫)"
                      type="number"
                      min={1}
                      step="any"
                      value={form.listPrice}
                      onChange={(e) => setField("listPrice", e.target.value)}
                      disabled={!canWrite}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 180, display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
                    <label
                      htmlFor="hot-form-category"
                      style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}
                    >
                      Danh mục *
                    </label>
                    <select
                      id="hot-form-category"
                      className="chonai-input"
                      style={selectStyle}
                      value={form.categorySlug}
                      onChange={(e) => setField("categorySlug", e.target.value)}
                      required
                      disabled={!canWrite}
                    >
                      <option value="">Chọn danh mục</option>
                      {categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <Input
                  label="Link sản phẩm *"
                  helperText="Link gốc của sản phẩm (không phải link affiliate)."
                  placeholder="https://…"
                  value={form.productUrl}
                  onChange={(e) => setField("productUrl", e.target.value)}
                  required
                  disabled={!canWrite}
                />
                <Input
                  label="Link affiliate (không bắt buộc)"
                  helperText="Điền sau khi có link affiliate. Khi có, nút mua ở trang Sản phẩm hot sẽ dùng link này."
                  placeholder="https://…"
                  value={form.affiliateUrlOverride}
                  onChange={(e) => setField("affiliateUrlOverride", e.target.value)}
                  disabled={!canWrite}
                />
                <div style={{ display: "flex", gap: "var(--spacing-12)", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <Input label="Thương hiệu" value={form.brand} onChange={(e) => setField("brand", e.target.value)} maxLength={120} disabled={!canWrite} />
                  </div>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <Input label="Người bán" value={form.sellerName} onChange={(e) => setField("sellerName", e.target.value)} maxLength={160} disabled={!canWrite} />
                  </div>
                </div>
                {createError && (
                  <span role="alert" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-error)" }}>
                    {createError}
                  </span>
                )}
                {createdNote && (
                  <span role="status" style={{ fontSize: "var(--font-size-caption)", color: "var(--color-status-success)" }}>
                    {createdNote}
                  </span>
                )}
                <div>
                  <Button type="submit" disabled={!canWrite || creating}>
                    {creating ? "Đang thêm…" : "Thêm sản phẩm"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: "var(--spacing-16)",
            alignItems: "flex-end",
            flexWrap: "wrap",
            marginTop: "var(--spacing-24)",
            marginBottom: "var(--spacing-12)",
          }}
        >
          <div style={{ minWidth: 220, display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
            <label htmlFor="hot-filter-category" style={{ fontSize: "var(--font-size-caption)", fontWeight: 600, color: "var(--color-text-secondary)" }}>
              Danh mục
            </label>
            <select
              id="hot-filter-category"
              className="chonai-input"
              style={selectStyle}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Tất cả danh mục</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "var(--spacing-8)",
              minHeight: "var(--touch-target-min)",
              cursor: "pointer",
            }}
          >
            <input type="checkbox" checked={includeHidden} onChange={(e) => setIncludeHidden(e.target.checked)} style={{ width: 18, height: 18 }} />
            Hiện cả sản phẩm đã ẩn
          </label>
        </div>

        {rowError && (
          <div style={{ marginBottom: "var(--spacing-12)", color: "var(--color-status-error)" }} role="alert">
            {rowError}
          </div>
        )}

        {!items && !error && <Skeleton />}
        {error && <ErrorState message={error} onRetry={load} />}
        {items && items.length === 0 && <EmptyState message="Chưa có sản phẩm hot nào." />}

        {items && items.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", minWidth: 1100, borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={thStyle}>Ảnh</th>
                  <th style={thStyle}>Tên sản phẩm</th>
                  <th style={thStyle}>Danh mục</th>
                  <th style={thStyle}>Nguồn</th>
                  <th style={thStyle}>Giá</th>
                  <th style={thStyle}>Đã bán</th>
                  <th style={thStyle}>Loại liên kết</th>
                  <th style={thStyle}>Hiển thị</th>
                  <th style={thStyle}>Link affiliate</th>
                  <th style={thStyle}>Xóa</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <HotRow key={item.id} item={item} canWrite={canWrite} busy={busyId === item.id} onPatch={onPatch} onDelete={onDelete} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </NavShell>
  );
}

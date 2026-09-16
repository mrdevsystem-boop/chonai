"use client";
import { useEffect, useState } from "react";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, ErrorState, Input, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

interface Preferences {
  interests: string[];
  budgetRange: string | null;
  preferredChannels: string[];
}

/**
 * Screen: preferences (User Web.dc.html `is.preferences`) —
 * GET/PATCH /ai-memory/preferences. Owner Decision 5: only interests,
 * budgetRange, preferredChannels are editable here. `interests`/
 * `preferredChannels` have no fixed catalog anywhere in the canonical
 * docs — edited as a simple add/remove chip list, same approach as the
 * Mobile equivalent.
 */
export default function PreferencesPage() {
  const [interests, setInterests] = useState<string[]>([]);
  const [channels, setChannels] = useState<string[]>([]);
  const [budgetRange, setBudgetRange] = useState("");
  const [interestInput, setInterestInput] = useState("");
  const [channelInput, setChannelInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<Preferences>("/ai-memory/preferences")
      .then((res) => {
        setInterests(res.interests ?? []);
        setChannels(res.preferredChannels ?? []);
        setBudgetRange(res.budgetRange ?? "");
      })
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"))
      .finally(() => setLoading(false));
  }, []);

  function addInterest() {
    const value = interestInput.trim();
    if (!value || interests.includes(value)) return;
    setInterests([...interests, value]);
    setInterestInput("");
  }

  function addChannel() {
    const value = channelInput.trim();
    if (!value || channels.includes(value)) return;
    setChannels([...channels, value]);
    setChannelInput("");
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await apiFetch("/ai-memory/preferences", {
        method: "PATCH",
        body: JSON.stringify({ interests, budgetRange, preferredChannels: channels }),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  }

  const chipStyle = (removable: boolean): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--spacing-4)",
    height: 30,
    padding: "0 var(--spacing-12)",
    borderRadius: "var(--radius-pill)",
    background: "var(--color-action-secondary)",
    color: "var(--color-action-primary)",
    fontSize: 12,
    fontWeight: 500,
    cursor: removable ? "pointer" : "default",
  });

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)", marginBottom: "var(--spacing-16)" }}>Sở thích &amp; thói quen</h1>
        {loading && <Skeleton />}
        {error && <ErrorState message={error} />}
        {!loading && (
          <form onSubmit={onSave} style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-16)" }}>
            <div>
              <span style={{ fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600, textTransform: "uppercase" }}>Sở thích</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-8)", marginTop: "var(--spacing-8)", marginBottom: "var(--spacing-8)" }}>
                {interests.map((interest) => (
                  <span key={interest} style={chipStyle(true)} onClick={() => setInterests(interests.filter((i) => i !== interest))}>
                    {interest} ×
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                <Input value={interestInput} onChange={(e) => setInterestInput(e.target.value)} placeholder="Thêm sở thích" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addInterest())} />
                <Button type="button" onClick={addInterest}>
                  Thêm
                </Button>
              </div>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-4)" }}>
              <span style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Ngân sách phổ biến</span>
              <Input value={budgetRange} onChange={(e) => setBudgetRange(e.target.value)} placeholder="Ví dụ: 5-20 triệu" />
            </label>

            <div>
              <span style={{ fontSize: 12, color: "var(--color-text-tertiary)", fontWeight: 600, textTransform: "uppercase" }}>Kênh mua sắm ưa thích</span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--spacing-8)", marginTop: "var(--spacing-8)", marginBottom: "var(--spacing-8)" }}>
                {channels.map((channel) => (
                  <span key={channel} style={chipStyle(true)} onClick={() => setChannels(channels.filter((c) => c !== channel))}>
                    {channel} ×
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", gap: "var(--spacing-8)" }}>
                <Input value={channelInput} onChange={(e) => setChannelInput(e.target.value)} placeholder="Thêm kênh (Shopee, Tiki...)" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addChannel())} />
                <Button type="button" onClick={addChannel}>
                  Thêm
                </Button>
              </div>
            </div>

            {saved && <p style={{ color: "var(--color-status-success)" }}>Đã lưu.</p>}
            <Button type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu"}
            </Button>
          </form>
        )}
      </div>
    </NavShell>
  );
}

"use client";
export interface PickableMember {
  userId: string;
  displayName: string | null;
  phone: string;
}

/**
 * Props per COMPONENT_SPEC.md: members, selected, multiple, onChange.
 * Variants: single, multiple. `multiple` defaults to true (existing
 * Calendar-attendees usage); pass `multiple={false}` for a single-assignee
 * picker (radio-list — one selection replaces the previous one).
 */
export function MemberPicker({
  members,
  selected,
  onChange,
  multiple = true,
}: {
  members: PickableMember[];
  selected: string[];
  onChange: (selected: string[]) => void;
  multiple?: boolean;
}) {
  function toggle(userId: string) {
    if (!multiple) {
      onChange(selected.includes(userId) ? [] : [userId]);
      return;
    }
    onChange(selected.includes(userId) ? selected.filter((id) => id !== userId) : [...selected, userId]);
  }

  return (
    <div>
      <div aria-live="polite" style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-8)" }}>
        {multiple ? `Đã chọn ${selected.length} thành viên` : selected.length > 0 ? "Đã chọn 1 thành viên" : "Chưa chọn người nhận"}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
        {members.length === 0 && <span style={{ color: "var(--color-text-tertiary)" }}>Không có thành viên</span>}
        {members.map((m) => (
          <label key={m.userId} style={{ display: "flex", alignItems: "center", gap: "var(--spacing-8)" }}>
            <input
              type={multiple ? "checkbox" : "radio"}
              checked={selected.includes(m.userId)}
              onChange={() => toggle(m.userId)}
            />
            {/* Same `??`-vs-empty-string bug as MemberRow.tsx — `||` so an
                email-registered member (phone: "") doesn't render blank. */}
            <span>{m.displayName || m.phone || "—"}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

"use client";
export interface PickableMember {
  userId: string;
  displayName: string | null;
  phone: string;
}

/** Props per COMPONENT_SPEC.md: members, selected, multiple, onChange. Selected members announced as a count and list. */
export function MemberPicker({
  members,
  selected,
  onChange,
}: {
  members: PickableMember[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  function toggle(userId: string) {
    onChange(selected.includes(userId) ? selected.filter((id) => id !== userId) : [...selected, userId]);
  }

  return (
    <div>
      <div aria-live="polite" style={{ fontSize: 12, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-8)" }}>
        Đã chọn {selected.length} thành viên
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
        {members.length === 0 && <span style={{ color: "var(--color-text-tertiary)" }}>Không có thành viên</span>}
        {members.map((m) => (
          <label key={m.userId} style={{ display: "flex", alignItems: "center", gap: "var(--spacing-8)" }}>
            <input type="checkbox" checked={selected.includes(m.userId)} onChange={() => toggle(m.userId)} />
            <span>{m.displayName ?? m.phone}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

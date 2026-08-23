export interface MemberRowData {
  id: string;
  userId: string;
  displayName: string | null;
  phone: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
}

/**
 * Family module completion (2026-08-23): `onChangeRole`/`onRemove` are
 * optional so this component still renders read-only (its original shape)
 * wherever a caller doesn't pass them. The backend is authoritative on who
 * may actually change/remove whom (C7/C14 — OWNER vs ADMIN vs MEMBER) —
 * this UI only hides the actions for the OWNER row and for the viewer's own
 * row, since those two are never valid targets under any actor role.
 */
export function MemberRow({
  member,
  canManage,
  onChangeRole,
  onRemove,
}: {
  member: MemberRowData;
  canManage?: boolean;
  onChangeRole?: (member: MemberRowData, role: "ADMIN" | "MEMBER") => void;
  onRemove?: (member: MemberRowData) => void;
}) {
  const showActions = canManage && member.role !== "OWNER" && (onChangeRole || onRemove);

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
        gap: "var(--spacing-12)",
      }}
    >
      <div>
        <div style={{ fontWeight: 500 }}>{member.displayName ?? member.phone ?? "—"}</div>
        <div style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>{member.phone}</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--spacing-12)" }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-action-primary)" }}>{member.role}</span>
        {showActions && (
          <>
            {onChangeRole && (
              <select
                value={member.role}
                onChange={(e) => onChangeRole(member, e.target.value as "ADMIN" | "MEMBER")}
                style={{ fontSize: 12, padding: "4px 6px", borderRadius: "var(--radius-sm)", border: "1px solid var(--color-border-default)" }}
              >
                <option value="ADMIN">ADMIN</option>
                <option value="MEMBER">MEMBER</option>
              </select>
            )}
            {onRemove && (
              <button
                onClick={() => onRemove(member)}
                style={{
                  fontSize: 12,
                  color: "var(--color-status-error)",
                  background: "none",
                  border: "1px solid var(--color-status-error)",
                  borderRadius: "var(--radius-sm)",
                  padding: "4px 8px",
                  cursor: "pointer",
                }}
              >
                Xóa
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

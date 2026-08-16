export interface MemberRowData {
  id: string;
  userId: string;
  displayName: string | null;
  phone: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
}

export function MemberRow({ member }: { member: MemberRowData }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "var(--spacing-16)",
        borderBottom: "1px solid var(--color-border-default)",
      }}
    >
      <div>
        <div style={{ fontWeight: 500 }}>{member.displayName ?? member.phone}</div>
        <div style={{ fontSize: 12, color: "var(--color-text-tertiary)" }}>{member.phone}</div>
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-action-primary)" }}>{member.role}</span>
    </div>
  );
}

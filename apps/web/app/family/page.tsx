"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, ApiClientError, getCurrentUserId } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { MemberRow, MemberRowData } from "../../components/MemberRow";
import { Button, ErrorState, Input, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * Screen: family — GET /families/:familyId/members, POST invitations.
 * C14: OWNER/ADMIN see the invite form; MEMBER sees the list only. Backend
 * re-checks independently of what this UI shows (§15).
 */
export default function FamilyPage() {
  const { family } = useCurrentFamily();
  const [members, setMembers] = useState<MemberRowData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const userId = getCurrentUserId();

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<MemberRowData[]>(`/families/${family.id}/members`)
      .then(setMembers)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"));
  }

  useEffect(load, [family]);

  const myRole = members?.find((m) => m.userId === userId)?.role;
  const canInvite = myRole === "OWNER" || myRole === "ADMIN";
  const canManageMembers = myRole === "OWNER" || myRole === "ADMIN";

  async function onChangeRole(member: MemberRowData, role: "ADMIN" | "MEMBER") {
    if (!family) return;
    try {
      await apiFetch(`/families/${family.id}/members/${member.id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    }
  }

  async function onRemoveMember(member: MemberRowData) {
    if (!family) return;
    // Same `??`-vs-empty-string bug as MemberRow.tsx — `||` so an
    // email-registered member (phone: "") doesn't confirm-dialog blank.
    if (!confirm(`Xóa ${member.displayName || member.phone || "—"} khỏi gia đình?`)) return;
    try {
      await apiFetch(`/families/${family.id}/members/${member.id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong");
    }
  }

  async function onInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!family) return;
    setInviteStatus(null);
    try {
      await apiFetch(`/families/${family.id}/invitations`, {
        method: "POST",
        body: JSON.stringify({ phone: invitePhone }),
      });
      setInviteStatus("Đã gửi lời mời.");
      setInvitePhone("");
    } catch (err) {
      setInviteStatus(err instanceof ApiClientError ? err.message : "Something went wrong");
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-16)", display: "flex", justifyContent: "space-between" }}>
        <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>{family?.name ?? "Gia đình"}</h1>
        {myRole === "OWNER" && <Link href="/family/settings">Cài đặt gia đình</Link>}
      </div>
      {!members && !error && <Skeleton />}
      {error && <ErrorState message={error} onRetry={load} />}
      {members &&
        members.map((m) => (
          <MemberRow key={m.id} member={m} canManage={canManageMembers} onChangeRole={onChangeRole} onRemove={onRemoveMember} />
        ))}

      {canInvite && (
        <form onSubmit={onInvite} style={{ padding: "var(--spacing-16)", display: "flex", gap: "var(--spacing-12)" }}>
          <Input placeholder="Số điện thoại mời" value={invitePhone} onChange={(e) => setInvitePhone(e.target.value)} required />
          <Button type="submit">Mời</Button>
        </form>
      )}
      {inviteStatus && <p style={{ padding: "0 var(--spacing-16)" }}>{inviteStatus}</p>}
    </NavShell>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, ApiClientError, getCurrentUserId } from "../../lib/api";
import { useCurrentFamily } from "../../lib/useCurrentFamily";
import { MemberRow, MemberRowData } from "../../components/MemberRow";
import { Button, EmptyState, ErrorState, Input, Skeleton } from "../../components/ui";
import { NavShell } from "../../components/NavShell";

/**
 * accept-invitation feature (Wave 3, W3-3): row shape from
 * GET /families/:familyId/invitations (ARCHITECTURE.md Revision 4 §E) —
 * `maskedPhone`/`maskedEmail` are each nullable since P0 made both
 * `family_invitations` identifiers independently nullable.
 */
interface PendingInvitationRowData {
  id: string;
  maskedPhone: string | null;
  maskedEmail: string | null;
  expiresAt: string;
}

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
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitationRowData[] | null>(null);
  const userId = getCurrentUserId();

  function load() {
    if (!family) return;
    setError(null);
    apiFetch<MemberRowData[]>(`/families/${family.id}/members`)
      .then(setMembers)
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(load, [family]);

  const myRole = members?.find((m) => m.userId === userId)?.role;
  const canInvite = myRole === "OWNER" || myRole === "ADMIN";
  const canManageMembers = myRole === "OWNER" || myRole === "ADMIN";

  /**
   * accept-invitation feature (Wave 3, W3-3): "Lời mời đang chờ" list,
   * OWNER/ADMIN only (BA §9) — reuses the same `canInvite` role check this
   * file already computes for the invite form, no new role-check logic.
   */
  function loadPendingInvitations() {
    if (!family) return;
    apiFetch<PendingInvitationRowData[]>(`/families/${family.id}/invitations`)
      .then(setPendingInvitations)
      .catch((err) => setError(err instanceof ApiClientError ? err.message : "Không tải được dữ liệu"));
  }

  useEffect(() => {
    if (!family || !canInvite) return;
    loadPendingInvitations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, canInvite]);

  async function onChangeRole(member: MemberRowData, role: "ADMIN" | "MEMBER") {
    if (!family) return;
    try {
      await apiFetch(`/families/${family.id}/members/${member.id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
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
      setError(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
    }
  }

  async function onInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!family) return;
    setInviteStatus(null);
    try {
      // P0 (ARCHITECTURE.md Revision 4 §D2): InviteMemberDto accepts phone
      // OR email, at-least-one-of — client sends whichever field(s) the
      // sender filled in, no stricter local rule than the server's; the
      // backend surfaces its own validation error via the existing
      // ApiClientError pattern if neither is provided.
      await apiFetch(`/families/${family.id}/invitations`, {
        method: "POST",
        body: JSON.stringify({
          phone: invitePhone || undefined,
          email: inviteEmail || undefined,
        }),
      });
      setInviteStatus("Đã gửi lời mời.");
      setInvitePhone("");
      setInviteEmail("");
      loadPendingInvitations();
    } catch (err) {
      setInviteStatus(err instanceof ApiClientError ? err.message : "Có lỗi xảy ra");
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
        // W3-4: email input added alongside the existing phone input — P0's
        // InviteMemberDto validates at-least-one-of server-side, so neither
        // field is `required` here; the client doesn't invent a stricter
        // local rule than the server's (ARCHITECTURE.md Revision 4 §D2).
        <form onSubmit={onInvite} style={{ padding: "var(--spacing-16)", display: "flex", gap: "var(--spacing-12)", flexWrap: "wrap" }}>
          <Input placeholder="Số điện thoại mời" value={invitePhone} onChange={(e) => setInvitePhone(e.target.value)} />
          <Input type="email" placeholder="Email mời" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
          <Button type="submit">Mời</Button>
        </form>
      )}
      {inviteStatus && <p style={{ padding: "0 var(--spacing-16)" }}>{inviteStatus}</p>}

      {/*
        accept-invitation feature (Wave 3, W3-3): "Lời mời đang chờ" —
        OWNER/ADMIN only (BA §9), read-only, no revoke action (out of
        scope). Masked identifier + expiry per
        GET /families/:familyId/invitations's response shape.
      */}
      {canInvite && (
        <div style={{ padding: "var(--spacing-16)" }}>
          <h2 style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-tertiary)", marginBottom: "var(--spacing-12)" }}>LỜI MỜI ĐANG CHỜ</h2>
          {!pendingInvitations && <Skeleton />}
          {pendingInvitations && pendingInvitations.length === 0 && <EmptyState message="Không có lời mời nào đang chờ." />}
          {pendingInvitations && pendingInvitations.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--spacing-8)" }}>
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "var(--spacing-12)",
                    border: "1px solid var(--color-border-default)",
                    borderRadius: "var(--radius-md)",
                  }}
                >
                  <span>{inv.maskedPhone ?? inv.maskedEmail ?? "—"}</span>
                  <span style={{ fontSize: 13, color: "var(--color-text-tertiary)" }}>
                    Hết hạn: {new Date(inv.expiresAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </NavShell>
  );
}

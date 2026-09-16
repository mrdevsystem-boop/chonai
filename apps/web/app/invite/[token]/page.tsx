"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, ApiClientError } from "../../../lib/api";
import { Button, Card, ErrorState, Skeleton } from "../../../components/ui";
import { NavShell } from "../../../components/NavShell";

/**
 * Screen: /invite/[token] — accept-invitation feature (Wave 3, W3-1).
 * Preview/accept/decline screen wired to the real backend contract in
 * ARCHITECTURE.md Revision 4 §E:
 *   GET  /invitations/:token           -> { familyName, expiresAt }
 *   POST /invitations/:token/accept    -> { familyId, familyName, outcome: "JOINED" | "ALREADY_MEMBER" }
 *   POST /invitations/:token/decline   -> { outcome: "DECLINED" | "ALREADY_DECLINED" }
 * Errors are a structured { code, message } body surfaced by ApiClientError
 * (lib/api.ts) — this screen switches on `err.code`, never on generic
 * "is there an error", so USE_CASES.md §8's four business-error states stay
 * distinguishable (in particular 8.3 INVITATION_DECLINED must never fall
 * through to 8.2 INVITATION_ALREADY_USED's copy).
 *
 * Auth: every route above requires JwtAuthGuard. No separate "please log
 * in" state is built here — apiFetch's existing 401 interceptor
 * (lib/api.ts) already clears tokens and redirects to
 * /auth/login?returnTo=... for any authenticated-only endpoint, which this
 * route's fetches automatically go through like every other page in this
 * app.
 */
interface InvitationPreview {
  familyName: string;
  expiresAt: string;
}

interface AcceptResult {
  familyId: string;
  familyName: string;
  outcome: "JOINED" | "ALREADY_MEMBER";
}

interface DeclineResult {
  outcome: "DECLINED" | "ALREADY_DECLINED";
}

type ViewState =
  | { kind: "loading" }
  | { kind: "preview"; data: InvitationPreview }
  | { kind: "error"; code: string; message: string }
  | { kind: "accepted"; familyName: string; outcome: "JOINED" | "ALREADY_MEMBER" }
  | { kind: "declined" };

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [state, setState] = useState<ViewState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  function load() {
    setState({ kind: "loading" });
    apiFetch<InvitationPreview>(`/invitations/${params.token}`)
      .then((data) => setState({ kind: "preview", data }))
      .catch((err) => {
        if (err instanceof ApiClientError) {
          setState({ kind: "error", code: err.code, message: err.message });
        } else {
          setState({ kind: "error", code: "UNKNOWN", message: "Có lỗi xảy ra" });
        }
      });
  }

  useEffect(load, [params.token]);

  async function onAccept() {
    setBusy(true);
    try {
      const result = await apiFetch<AcceptResult>(`/invitations/${params.token}/accept`, { method: "POST" });
      setState({ kind: "accepted", familyName: result.familyName, outcome: result.outcome });
      setTimeout(() => router.push("/home"), 1500);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setState({ kind: "error", code: err.code, message: err.message });
      } else {
        setState({ kind: "error", code: "UNKNOWN", message: "Có lỗi xảy ra" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function onDecline() {
    setBusy(true);
    try {
      await apiFetch<DeclineResult>(`/invitations/${params.token}/decline`, { method: "POST" });
      setState({ kind: "declined" });
      setTimeout(() => router.push("/home"), 1500);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setState({ kind: "error", code: err.code, message: err.message });
      } else {
        setState({ kind: "error", code: "UNKNOWN", message: "Có lỗi xảy ra" });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <NavShell>
      <div style={{ padding: "var(--spacing-24)", maxWidth: 480 }}>
        {state.kind === "loading" && <Skeleton height={120} />}

        {state.kind === "error" && state.code === "INVITATION_EXPIRED" && (
          <>
            <ErrorState message="Lời mời đã hết hạn." />
            <Link href="/home" style={{ color: "var(--color-action-primary)" }}>
              Quay về Trang chủ →
            </Link>
          </>
        )}

        {state.kind === "error" && state.code === "INVITATION_DECLINED" && (
          <>
            <ErrorState message="Lời mời này đã bị từ chối và không thể chấp nhận." />
            <Link href="/home" style={{ color: "var(--color-action-primary)" }}>
              Quay về Trang chủ →
            </Link>
          </>
        )}

        {state.kind === "error" && state.code === "INVITATION_ALREADY_USED" && (
          <>
            <ErrorState message="Lời mời này đã được sử dụng hoặc không còn hiệu lực." />
            <Link href="/home" style={{ color: "var(--color-action-primary)" }}>
              Quay về Trang chủ →
            </Link>
          </>
        )}

        {state.kind === "error" && state.code === "INVITATION_NOT_FOUND" && (
          <>
            <ErrorState message="Không tìm thấy lời mời này." />
            <Link href="/home" style={{ color: "var(--color-action-primary)" }}>
              Quay về Trang chủ →
            </Link>
          </>
        )}

        {state.kind === "error" &&
          !["INVITATION_EXPIRED", "INVITATION_DECLINED", "INVITATION_ALREADY_USED", "INVITATION_NOT_FOUND"].includes(state.code) && (
            <>
              <ErrorState message={state.message} onRetry={load} />
              <Link href="/home" style={{ color: "var(--color-action-primary)" }}>
                Quay về Trang chủ →
              </Link>
            </>
          )}

        {state.kind === "preview" && (
          <Card>
            <h1 style={{ fontSize: "var(--font-size-h2)", fontWeight: "var(--font-weight-h2)", lineHeight: "var(--line-height-h2)" }}>
              Lời mời tham gia gia đình
            </h1>
            <p style={{ color: "var(--color-text-secondary)", marginTop: "var(--spacing-8)" }}>
              Bạn được mời tham gia gia đình <strong>{state.data.familyName}</strong>.
            </p>
            <div style={{ display: "flex", gap: "var(--spacing-12)", marginTop: "var(--spacing-16)" }}>
              <Button disabled={busy} onClick={onAccept}>
                {busy ? "Đang xử lý..." : "Chấp nhận"}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={onDecline}>
                Từ chối
              </Button>
            </div>
          </Card>
        )}

        {state.kind === "accepted" && state.outcome === "JOINED" && (
          <Card>
            <p style={{ fontWeight: 600 }}>Bạn đã tham gia {state.familyName}.</p>
            <p style={{ color: "var(--color-text-secondary)", marginTop: "var(--spacing-8)" }}>Đang chuyển về Trang chủ...</p>
          </Card>
        )}

        {state.kind === "accepted" && state.outcome === "ALREADY_MEMBER" && (
          <Card>
            <p style={{ fontWeight: 600 }}>Bạn đã là thành viên của {state.familyName}.</p>
            <p style={{ color: "var(--color-text-secondary)", marginTop: "var(--spacing-8)" }}>Đang chuyển về Trang chủ...</p>
          </Card>
        )}

        {state.kind === "declined" && (
          <Card>
            <p style={{ fontWeight: 600 }}>Đã từ chối lời mời.</p>
            <p style={{ color: "var(--color-text-secondary)", marginTop: "var(--spacing-8)" }}>Đang chuyển về Trang chủ...</p>
          </Card>
        )}
      </div>
    </NavShell>
  );
}

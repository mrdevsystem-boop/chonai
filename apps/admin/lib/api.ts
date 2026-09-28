const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000/api/v1";

interface ApiSuccess<T> {
  data: T;
  meta: { requestId: string };
}
interface ApiError {
  error: { code: string; message: string; requestId: string };
}

export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
  }
}

function getAdminToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("chonai_admin_access_token");
}

export function setAdminToken(accessToken: string) {
  window.localStorage.setItem("chonai_admin_access_token", accessToken);
}

export function clearAdminToken() {
  window.localStorage.removeItem("chonai_admin_access_token");
}

/**
 * Decodes (never verifies — the backend is the only authority) the admin
 * access token's `role` claim, purely for display on the Settings screen.
 * There is no GET /admin/auth/me endpoint (Admin Web.dc.html's `is.settings`
 * block shows a static "Admin" label, not a fetched profile — the
 * CHONAI_DESIGN_TO_CODE_PACKAGE.md manifest's "GET /auth/me" reference for
 * this row does not apply to Admin: that route requires a user JWT, not an
 * admin one, and adding a new admin-profile endpoint is outside Slice 05's
 * approved backend scope). Flagged as a manifest/mockup deviation, not
 * silently built around.
 */
export function getCurrentAdminRole(): string | null {
  const token = getAdminToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.role ?? null;
  } catch {
    return null;
  }
}

/**
 * Endpoints that are inherently unauthenticated — a 401 from one of these
 * is always a normal business error ("invalid credentials", "invalid/expired
 * reset token"), never a signal that an existing admin session was
 * invalidated. Same bug/fix as apps/web/lib/api.ts's UNAUTHENTICATED_PATHS
 * (AUTH V1 FINAL UAT, 2026-08-23) — that fix was never mirrored here, so a
 * wrong-password admin login unconditionally cleared the token and
 * force-navigated to /login before the "Invalid credentials" error could
 * ever render (Phase 4, Authentication).
 */
const UNAUTHENTICATED_PATHS = ["/admin/auth/login", "/admin/auth/forgot-password", "/admin/auth/reset-password"];

/** Separate storage key + separate client from User Web's api.ts — C15's dedicated admin auth model. */
export async function adminApiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = (await res.json()) as ApiSuccess<T> | ApiError;
  if (!res.ok || "error" in body) {
    const err = body as ApiError;
    const code = err.error?.code ?? "UNKNOWN";
    const isUnauthenticatedEndpoint = UNAUTHENTICATED_PATHS.some((p) => path.startsWith(p));
    if (code === "UNAUTHORIZED" && !isUnauthenticatedEndpoint && typeof window !== "undefined") {
      clearAdminToken();
      // Bug fix (same class as apps/web/lib/api.ts, Owner-reported 2026-09-29):
      // `window.location.href` pushes a new history entry on top of the
      // already-401'ing page, so Back from /login lands right back on it
      // and 401s again — a loop. `replace()` swaps the protected page's own
      // entry instead of stacking on it.
      window.location.replace("/login");
    }
    throw new ApiClientError(code, err.error?.message ?? "Request failed");
  }
  return (body as ApiSuccess<T>).data;
}

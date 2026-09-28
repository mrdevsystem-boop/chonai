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

function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("chonai_access_token");
}

/**
 * Phase 7B (public-access + progressive-auth audit, Owner decision
 * 2026-08-30): "Web/App mặc định KHÔNG cần đăng nhập. Chỉ yêu cầu đăng
 * nhập khi người dùng đi vào tính năng cần tài khoản." Callers that need
 * to render a public/guest state instead of triggering an authenticated
 * fetch (Home's `useCurrentFamily`, in particular) need this without
 * reaching into localStorage directly from a component.
 */
export function hasAccessToken(): boolean {
  return getAccessToken() !== null;
}

/**
 * Decodes (never verifies — the backend is the only authority, C13/C14) the
 * access token's `sub` claim, purely so the UI can hide actions a role
 * cannot take. The backend independently re-checks every mutating call
 * regardless of what this returns.
 */
export function getCurrentUserId(): string | null {
  const token = getAccessToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export function setTokens(accessToken: string, refreshToken: string) {
  window.localStorage.setItem("chonai_access_token", accessToken);
  window.localStorage.setItem("chonai_refresh_token", refreshToken);
}

export function clearTokens() {
  window.localStorage.removeItem("chonai_access_token");
  window.localStorage.removeItem("chonai_refresh_token");
}

/**
 * Endpoints that are inherently unauthenticated — a 401 from one of these
 * is always a normal business error ("invalid credentials", "invalid/expired
 * reset token"), never a signal that an existing session was invalidated.
 * AUTH V1 FINAL UAT (2026-08-23): the earlier "only redirect if a token was
 * attached" guard was still wrong for a user who is *currently logged in*
 * and opens /auth/login to try a different password — `token` is non-null
 * from their existing session even though this particular call is
 * unauthenticated, so that guard alone still force-reloaded the page and
 * wiped the error before it could render. The correct signal is the
 * endpoint itself, not whether a token happens to exist in storage.
 */
const UNAUTHENTICATED_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/request-otp",
  "/auth/verify-otp",
];

/**
 * Shared response/error handling extracted from apiFetch (pure refactor —
 * apiFetch's own behavior is unchanged) so `apiUploadFile` below can reuse
 * the exact same success/error envelope + 401-redirect handling without
 * duplicating it.
 */
async function parseApiResponse<T>(res: Response, path: string): Promise<T> {
  const body = (await res.json()) as ApiSuccess<T> | ApiError;
  if (!res.ok || "error" in body) {
    const err = body as ApiError;
    const code = err.error?.code ?? "UNKNOWN";
    const isUnauthenticatedEndpoint = UNAUTHENTICATED_PATHS.some((p) => path.startsWith(p));
    if (code === "UNAUTHORIZED" && !isUnauthenticatedEndpoint && typeof window !== "undefined") {
      clearTokens();
      // Phase 7B: preserve where the user was trying to go so login can
      // send them back (progressive auth — "quay lại đúng feature ban
      // đầu"), instead of always dropping them on /home. Only the current
      // path+search is carried, never anything from response data.
      const returnTo = window.location.pathname + window.location.search;
      // Bug fix (Owner-reported, 2026-09-29): `window.location.href = ...`
      // PUSHES a new history entry on top of the already-401'ing protected
      // page — history becomes [..., "/home", "/ai", "/auth/login?..."].
      // Pressing Back from login then lands back on "/ai", which
      // immediately 401s again and redirects to login again: an
      // inescapable loop, reproduced live. `location.replace()` REPLACES
      // the protected page's own entry instead of adding to it — history
      // becomes [..., "/home", "/auth/login?..."], so Back correctly
      // returns to "/home" (a page that doesn't 401), not back into the
      // same redirect.
      window.location.replace(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
    throw new ApiClientError(code, err.error?.message ?? "Request failed");
  }
  return (body as ApiSuccess<T>).data;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  return parseApiResponse<T>(res, path);
}

/**
 * Multipart-upload variant of apiFetch (feature: avatar-upload). apiFetch
 * always forces `Content-Type: application/json`, which breaks the
 * multipart boundary the browser sets on a FormData body — so this is a
 * small, additive helper for the one endpoint that needs a real file
 * upload (`POST /users/me/avatar`), not a change to apiFetch's existing
 * JSON-based behavior used by every other call site.
 */
export async function apiUploadFile<T>(path: string, formData: FormData): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });
  return parseApiResponse<T>(res, path);
}

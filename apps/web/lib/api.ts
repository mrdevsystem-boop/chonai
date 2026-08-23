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
  const body = (await res.json()) as ApiSuccess<T> | ApiError;
  if (!res.ok || "error" in body) {
    const err = body as ApiError;
    const code = err.error?.code ?? "UNKNOWN";
    const isUnauthenticatedEndpoint = UNAUTHENTICATED_PATHS.some((p) => path.startsWith(p));
    if (code === "UNAUTHORIZED" && !isUnauthenticatedEndpoint && typeof window !== "undefined") {
      clearTokens();
      window.location.href = "/auth/login";
    }
    throw new ApiClientError(code, err.error?.message ?? "Request failed");
  }
  return (body as ApiSuccess<T>).data;
}

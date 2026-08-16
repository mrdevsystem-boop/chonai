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
    throw new ApiClientError(err.error?.code ?? "UNKNOWN", err.error?.message ?? "Request failed");
  }
  return (body as ApiSuccess<T>).data;
}

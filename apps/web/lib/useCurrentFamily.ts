"use client";
import { useEffect, useState } from "react";
import { apiFetch, hasAccessToken } from "./api";

export interface FamilySummary {
  id: string;
  name: string;
}

/**
 * Slice 01 simplification: uses the user's first family (multi-family
 * switching is out of scope).
 *
 * Phase 7B (public-access audit, Owner decision 2026-08-30): "Web/App mặc
 * định KHÔNG cần đăng nhập. Chỉ yêu cầu đăng nhập khi người dùng đi vào
 * tính năng cần tài khoản, đặc biệt Family Management." That second
 * sentence is why `allowGuest` defaults to **false**: Family (and Tasks,
 * Calendar, Checklists, Shopping, AI, Deal, Notifications, Settings — every
 * other consumer of this hook) is exactly a "tính năng cần tài khoản" and
 * must keep calling `/families` unconditionally so a guest's 401 still
 * reaches `apiFetch`'s interceptor and redirects to login (now carrying
 * `returnTo`, so they land back here after signing in). Only Home passes
 * `{ allowGuest: true }` — it's the one screen the Owner named as public by
 * default, so its render path skips the call entirely rather than
 * triggering (and immediately bouncing off) that same redirect.
 * `isAuthenticated` lets a caller (Home) tell "guest" apart from "logged
 * in, zero families" — different states, shouldn't share copy.
 */
export function useCurrentFamily(options?: { allowGuest?: boolean }) {
  const allowGuest = options?.allowGuest ?? false;
  const [family, setFamily] = useState<FamilySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (allowGuest && !hasAccessToken()) {
      setIsAuthenticated(false);
      setLoading(false);
      return;
    }
    setIsAuthenticated(true);
    apiFetch<FamilySummary[]>("/families")
      .then((families) => setFamily(families[0] ?? null))
      .catch((err) => setError(err instanceof Error ? err.message : "Không tải được dữ liệu"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { family, loading, error, isAuthenticated };
}

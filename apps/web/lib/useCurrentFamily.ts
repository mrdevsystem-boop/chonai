"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "./api";

export interface FamilySummary {
  id: string;
  name: string;
}

/** Slice 01 simplification: uses the user's first family (multi-family switching is out of scope). */
export function useCurrentFamily() {
  const [family, setFamily] = useState<FamilySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FamilySummary[]>("/families")
      .then((families) => setFamily(families[0] ?? null))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load family"))
      .finally(() => setLoading(false));
  }, []);

  return { family, loading, error };
}

"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Phase 7B (public-access audit, Owner decision 2026-08-30): "Web/App mặc
 * định KHÔNG cần đăng nhập." Previously this sent an unauthenticated
 * visitor straight to `/auth/login` — the app's entry point itself forced
 * a login wall before Home could ever render. Home is the public
 * entry point regardless of session state; Home itself (not this route)
 * is responsible for showing a guest vs. authenticated experience.
 */
export default function RootPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/home");
  }, [router]);
  return null;
}

"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RootPage() {
  const router = useRouter();
  useEffect(() => {
    const hasToken = typeof window !== "undefined" && window.localStorage.getItem("chonai_access_token");
    router.replace(hasToken ? "/home" : "/auth/login");
  }, [router]);
  return null;
}

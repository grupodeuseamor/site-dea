"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";

export function AdminLink() {
  const { user, loading } = useAuth();

  if (loading || user?.role !== "ADMIN") {
    return null;
  }

  return (
    <Link
      href="/admin"
      aria-label="Área administrativa"
      className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-dea-blue/30 bg-dea-cream px-2.5 text-sm font-semibold text-dea-blue outline-none transition-colors hover:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/50"
    >
      <ShieldCheck className="size-5" aria-hidden="true" />
      <span className="hidden sm:inline">Admin</span>
    </Link>
  );
}

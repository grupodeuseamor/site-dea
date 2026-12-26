"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import { buildLoginPageHref, getFirstName } from "@/lib/auth";

export function AccountMenu() {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  if (loading) {
    return (
      <span
        aria-hidden="true"
        className="min-h-11 min-w-16 animate-pulse rounded-lg bg-dea-sand/70"
      />
    );
  }

  if (!user) {
    return (
      <Button asChild variant="secondary">
        <Link href={buildLoginPageHref(pathname)}>Entrar</Link>
      </Button>
    );
  }

  return (
    <Link
      href="/perfil"
      aria-label="Meu perfil"
      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-dea-blue/30 bg-dea-cream px-1.5 outline-none transition-colors hover:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/50"
    >
      <UserAvatar user={user} className="size-8 text-sm" />
      <span className="max-w-20 truncate text-sm font-semibold text-dea-blue sm:max-w-32">
        {getFirstName(user.name)}
      </span>
    </Link>
  );
}

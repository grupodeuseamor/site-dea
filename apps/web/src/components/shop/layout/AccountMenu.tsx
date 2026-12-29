"use client";

import { ChevronDown, ClipboardList, Heart, LogOut, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { UserAvatar } from "@/components/profile/UserAvatar";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildLoginPageHref, getFirstName } from "@/lib/auth";

export function AccountMenu() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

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
      <Button asChild variant="ghost" className="text-primary">
        <Link href={buildLoginPageHref(pathname)}>
          <User aria-hidden="true" />
          Entrar
        </Link>
      </Button>
    );
  }

  const firstName = getFirstName(user.name);

  async function handleLogout() {
    await logout();
    router.push("/");
    router.refresh();
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Minha conta, ${firstName}`}
        className="group flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-1.5 text-dea-blue outline-none transition-colors hover:bg-dea-sand/70 focus-visible:ring-3 focus-visible:ring-dea-blue/50 data-[state=open]:bg-dea-sand"
      >
        <UserAvatar user={user} className="size-8 text-sm" />
        <span className="hidden max-w-32 truncate text-sm font-semibold sm:inline">
          {firstName}
        </span>
        <ChevronDown
          className="size-4 transition-transform group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href="/perfil">
            <User aria-hidden="true" />
            Meus dados
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/perfil?aba=pedidos">
            <ClipboardList aria-hidden="true" />
            Meus pedidos
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/perfil?aba=interesses">
            <Heart aria-hidden="true" />
            Meus interesses
          </Link>
        </DropdownMenuItem>

        {user.role === "ADMIN" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/admin/pedidos">
                <ShieldCheck aria-hidden="true" />
                Painel admin
              </Link>
            </DropdownMenuItem>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onSelect={() => void handleLogout()}>
          <LogOut aria-hidden="true" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

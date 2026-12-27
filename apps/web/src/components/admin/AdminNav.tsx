"use client";

import { ClipboardList, Heart, Package, Star, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  {
    href: "/admin/pedidos",
    label: "Pedidos",
    icon: ClipboardList,
    match: (p: string) => p.startsWith("/admin/pedidos"),
  },
  {
    href: "/admin",
    label: "Produtos",
    icon: Package,
    match: (p: string) => p === "/admin" || p.startsWith("/admin/produtos"),
  },
  {
    href: "/admin/interesses",
    label: "Interesses",
    icon: Heart,
    match: (p: string) => p.startsWith("/admin/interesses"),
  },
  {
    href: "/admin/destaque",
    label: "Destaque",
    icon: Star,
    match: (p: string) => p.startsWith("/admin/destaque"),
  },
  {
    href: "/admin/tags",
    label: "Tags",
    icon: Tags,
    match: (p: string) => p.startsWith("/admin/tags"),
  },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-1">
      <p className="-rotate-1 self-start font-hand text-xl text-dea-heart">Painel admin</p>

      <nav aria-label="Navegação administrativa" className="border-b-2 border-dea-blue">
        <ul className="grid grid-cols-5 items-end gap-1 sm:flex sm:px-3">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-t-xl border-x-2 border-t-2 text-xs font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-dea-blue/50 sm:flex-row sm:gap-2 sm:px-5 sm:text-sm",
                    active
                      ? "min-h-14 border-dea-blue bg-dea-blue text-dea-cream sm:min-h-12"
                      : "min-h-12 border-dea-line bg-dea-sand text-dea-blue hover:border-dea-blue sm:min-h-11",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

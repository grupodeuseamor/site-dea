"use client";

import { ArrowLeft, ClipboardList, Package, Star, Tags } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  {
    href: "/admin",
    label: "Produtos",
    icon: Package,
    match: (p: string) => p === "/admin" || p.startsWith("/admin/produtos"),
  },
  {
    href: "/admin/pedidos",
    label: "Pedidos",
    icon: ClipboardList,
    match: (p: string) => p.startsWith("/admin/pedidos"),
  },
  {
    href: "/admin/tags",
    label: "Tags",
    icon: Tags,
    match: (p: string) => p.startsWith("/admin/tags"),
  },
  {
    href: "/admin/destaque",
    label: "Destaque",
    icon: Star,
    match: (p: string) => p.startsWith("/admin/destaque"),
  },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-3 border-b border-dea-line pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-2xl font-black font-soft text-dea-blue">Admin</span>
      </div>

      <nav aria-label="Navegação administrativa" className="flex flex-wrap items-center gap-2">
        {NAV_ITEMS.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-dea-blue/50",
                active
                  ? "border-dea-blue bg-dea-blue text-dea-cream"
                  : "border-transparent bg-dea-sand text-dea-blue hover:border-dea-blue",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}

        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-dea-muted outline-none hover:text-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Ver loja
        </Link>
      </nav>
    </div>
  );
}

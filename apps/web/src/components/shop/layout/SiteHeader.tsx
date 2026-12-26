import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HandDrawing } from "@/components/decor/HandDrawing";
import { Logo } from "@/components/icons/Logo";
import { AccountMenu } from "@/components/shop/layout/AccountMenu";
import { CartButton } from "@/components/shop/layout/CartButton";
import { SITE_NAME } from "@/config/site";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 bg-dea-paper bg-grain-dark">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
        <Link
          href="/"
          aria-label={`${SITE_NAME}, página inicial`}
          className="group flex min-h-11 min-w-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-dea-blue/50"
        >
          <Logo className="h-12 text-dea-blue" />
          <span className="flex min-w-0 flex-col pb-1 leading-none">
            <span className="relative truncate font-display text-lg font-black font-soft text-dea-blue sm:text-xl">
              {SITE_NAME}
              <HandDrawing
                name="sublinhado"
                className="absolute -bottom-1 left-0 h-2 w-full text-dea-heart"
              />
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          {/* PROVISÓRIO: remover quando o fluxo de login for implementado. */}
          <Link
            href="/admin"
            aria-label="Área administrativa (acesso provisório)"
            className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-dea-line bg-dea-cream px-2.5 text-sm font-semibold text-dea-blue outline-none transition-colors hover:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/50"
          >
            <ShieldCheck className="size-5" aria-hidden="true" />
            <span className="hidden sm:inline">Admin</span>
          </Link>
          <Suspense fallback={<div className="min-h-11 min-w-16" aria-hidden="true" />}>
            <AccountMenu />
          </Suspense>
          <Suspense fallback={<div className="min-h-11 min-w-11" aria-hidden="true" />}>
            <CartButton />
          </Suspense>
        </div>
      </div>
      <HandDrawing name="onda" strokeWidth={1.6} className="block h-2 w-full text-dea-sky" />
    </header>
  );
}

"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/providers/CartProvider";
import { Button } from "@/components/ui/button";

/** Aparece em qualquer página: o login pode voltar para longe do carrinho. */
export function CartNotice() {
  const { notice, dismissNotice } = useCart();
  const pathname = usePathname();

  return (
    <div role="status">
      {notice && (
        <div className="mx-auto flex max-w-5xl items-start gap-2 px-4 pt-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl bg-dea-postit p-4 text-sm text-dea-text shadow-paper">
            <p className="font-semibold">{notice.message}</p>
            {notice.details.length > 0 && (
              <ul className="list-disc pl-5">
                {notice.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
            {pathname !== "/carrinho" && (
              <Button asChild variant="link" className="w-fit px-0">
                <Link href="/carrinho">Revisar carrinho</Link>
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Fechar aviso"
            onClick={dismissNotice}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { Pin } from "@/components/decor/Pin";
import { CheckoutActions } from "@/components/shop/cart/CheckoutActions";
import { Button } from "@/components/ui/button";
import { formatCentsToBRL } from "@/lib/formatters";
import type { CartItem } from "@/types/cart";
import type { Order } from "@/types/order";

interface CartSummaryProps {
  items: CartItem[];
  totalItems: number;
  /** Total em centavos. */
  totalPrice: number;
  onPlaced: (order: Order) => void;
}

/** Post-it com o resumo e a confirmação do pedido. */
export function CartSummary({ items, totalItems, totalPrice, onPlaced }: CartSummaryProps) {
  return (
    <aside aria-labelledby="resumo-titulo" className="relative min-w-0 lg:sticky lg:top-28">
      <div className="relative rotate-1 bg-dea-postit p-5 pt-8 text-dea-text shadow-paper">
        <Pin className="top-2 left-1/2 -translate-x-1/2" />
        <h2 id="resumo-titulo" className="font-hand text-2xl text-dea-blue">
          Resumo do pedido
        </h2>
        <dl className="mt-3 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2 text-dea-text">
            <dt>Itens</dt>
            <dd>{totalItems}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-2 border-t-2 border-dashed border-dea-blue/30 pt-2">
            <dt className="font-semibold text-dea-ink">Total</dt>
            <dd className="font-display text-3xl font-black font-soft text-dea-blue">
              {formatCentsToBRL(totalPrice)}
            </dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-col gap-2">
          <CheckoutActions items={items} onPlaced={onPlaced} />
          <Button asChild variant="outline" size="lg">
            <Link href="/#produtos">Continuar comprando</Link>
          </Button>
        </div>
      </div>
    </aside>
  );
}

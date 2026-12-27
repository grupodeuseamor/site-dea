import Link from "next/link";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { Button } from "@/components/ui/button";
import { buildWhatsAppOrderMessage, buildWhatsAppUrl } from "@/lib/whatsapp";
import type { Order } from "@/types/order";

/** Confirmação exibida depois que o pedido foi criado. */
export function OrderPlaced({ order }: { order: Order }) {
  const lines = order.items.map((item) => ({
    name: item.productName,
    size: item.size,
    quantity: item.quantity,
    priceCents: item.unitPriceCents,
  }));
  const whatsappUrl = buildWhatsAppUrl(
    buildWhatsAppOrderMessage(lines, order.totalCents, order.number),
  );

  return (
    <div role="status" className="flex flex-col items-center gap-4 py-8 text-center">
      <h2 className="font-hand text-3xl text-dea-blue">Pedido #{order.number} registrado!</h2>
      <p className="max-w-md text-base text-dea-text">
        Os itens estão reservados. Envie a mensagem para a equipe validar o pedido e mandar o PIX.
      </p>
      {whatsappUrl && (
        <Button asChild size="lg" className="bg-dea-good text-dea-cream hover:bg-dea-good/90">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            Enviar pelo WhatsApp
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        </Button>
      )}
      <Button asChild variant="outline" size="lg">
        <Link href="/perfil?aba=pedidos">Ver meus pedidos</Link>
      </Button>
    </div>
  );
}

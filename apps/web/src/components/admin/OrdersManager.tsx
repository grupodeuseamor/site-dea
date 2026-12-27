"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { advanceOrderAction, cancelOrderAction } from "@/app/admin/actions";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { OrderTimeline } from "@/components/shop/shared/OrderTimeline";
import { Button } from "@/components/ui/button";
import { formatPhone } from "@/lib/br-format";
import { formatCentsToBRL, formatSizeLabel } from "@/lib/formatters";
import {
  buildOrderStatusMessage,
  canAdminCancel,
  formatDateTime,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABELS,
} from "@/lib/orders";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import type { AdminOrder } from "@/types/order";

const FIELD_CLASS =
  "min-h-11 rounded-lg border border-dea-line bg-dea-paper p-3 text-base font-normal text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30";

interface OrderCardProps {
  order: AdminOrder;
  onChanged: (order: AdminOrder) => void;
}

function OrderCard({ order, onChanged }: OrderCardProps) {
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [refundedAt, setRefundedAt] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = NEXT_ORDER_STATUS[order.status];
  const paid = order.paidAt !== null;

  async function run(action: () => ReturnType<typeof advanceOrderAction>) {
    setError(null);
    setSending(true);
    const result = await action();
    setSending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCancelling(false);
    onChanged(result.data);
  }

  function handleAdvance() {
    if (!next) return;
    if (!window.confirm(`Mudar o pedido #${order.number} para "${ORDER_STATUS_LABELS[next]}"?`)) {
      return;
    }
    void run(() => advanceOrderAction(order.id, order.status));
  }

  function handleCancel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError("Explique o motivo do cancelamento (mínimo de 5 caracteres).");
      return;
    }
    if (paid && !refundedAt) {
      setError("Informe a data e a hora do estorno do pagamento.");
      return;
    }
    void run(() =>
      cancelOrderAction(order.id, {
        expectedStatus: order.status,
        reason: reason.trim(),
        ...(paid ? { refundedAt: new Date(refundedAt).toISOString() } : {}),
      }),
    );
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-dea-sand bg-dea-cream p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-dea-ink">
          Pedido #{order.number} · {order.customerName}
        </h2>
        <span className="rounded-sm bg-dea-sand px-2 py-1 text-sm font-semibold text-dea-blue">
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </div>
      <p className="text-sm text-dea-muted">
        {formatDateTime(order.createdAt)} · {formatPhone(order.customerPhone)} ·{" "}
        {formatCentsToBRL(order.totalCents)}
      </p>
      <OrderTimeline events={order.events} status={order.status} />

      <ul className="text-sm text-dea-text">
        {order.items.map((item) => (
          <li key={item.id}>
            {item.quantity}x {item.productName}
            {item.size !== "UNICO" && ` (${formatSizeLabel(item.size)})`}
          </li>
        ))}
      </ul>

      {order.cancellation && (
        <p className="text-sm text-dea-heart">
          Cancelado {order.cancellation.by === "CUSTOMER" ? "pelo cliente" : "pelo DÉA"} em{" "}
          {formatDateTime(order.cancellation.at)}: {order.cancellation.reason}
          {order.cancellation.refundedAt &&
            ` · estornado em ${formatDateTime(order.cancellation.refundedAt)}`}
        </p>
      )}

      <details className="text-sm text-dea-muted">
        <summary className="min-h-11 cursor-pointer content-center">Histórico</summary>
        <ul>
          {order.events.map((event) => (
            <li key={`${event.toStatus}-${event.createdAt}`}>
              {formatDateTime(event.createdAt)} · {ORDER_STATUS_LABELS[event.toStatus]} ·{" "}
              {event.actorName}
            </li>
          ))}
        </ul>
      </details>

      {error && (
        <p role="alert" className="text-sm text-dea-heart">
          {error}
        </p>
      )}

      {cancelling ? (
        <form onSubmit={handleCancel} noValidate className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
            Motivo (o cliente verá)
            <textarea
              value={reason}
              maxLength={500}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>
          {paid && (
            <label className="flex flex-col gap-1 text-sm font-semibold text-dea-ink">
              Data e hora do estorno
              <input
                type="datetime-local"
                value={refundedAt}
                onChange={(event) => setRefundedAt(event.target.value)}
                className={FIELD_CLASS}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={sending}>
              {sending ? "Cancelando…" : "Confirmar cancelamento"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setCancelling(false)}>
              Voltar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {next && (
            <Button type="button" disabled={sending} onClick={handleAdvance}>
              Avançar para: {ORDER_STATUS_LABELS[next]}
            </Button>
          )}
          {canAdminCancel(order.status) && (
            <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
              Cancelar pedido
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function OrdersManager({ orders }: { orders: AdminOrder[] }) {
  const router = useRouter();
  // Fica acima da lista: o pedido pode sair do filtro atual depois da mudança.
  const [changed, setChanged] = useState<AdminOrder | null>(null);
  const whatsappUrl = changed
    ? buildWhatsAppUrl(buildOrderStatusMessage(changed), `55${changed.customerPhone}`)
    : null;

  function handleChanged(order: AdminOrder) {
    setChanged(order);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {changed && whatsappUrl && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dea-good bg-dea-cream p-4"
        >
          <p className="text-base text-dea-ink">
            Pedido #{changed.number}: {ORDER_STATUS_LABELS[changed.status]}.
          </p>
          <Button asChild className="bg-dea-good text-dea-cream hover:bg-dea-good/90">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon />
              Avisar cliente pelo WhatsApp
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          </Button>
        </div>
      )}

      {orders.length === 0 ? (
        <p className="rounded-xl border border-dea-sand bg-dea-cream p-6 text-center text-dea-muted">
          Nenhum pedido encontrado.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => (
            <OrderCard
              key={`${order.id}-${order.status}`}
              order={order}
              onChanged={handleChanged}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

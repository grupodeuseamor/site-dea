import { formatCentsToBRL } from "@/lib/formatters";
import type { AdminOrder, Order, OrderStatus } from "@/types/order";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  AWAITING_VALIDATION: "Aguardando validação",
  AWAITING_PAYMENT: "Aguardando pagamento",
  PAYMENT_CONFIRMED: "Pagamento confirmado",
  PREPARING: "Preparando pedido",
  AWAITING_PICKUP: "Aguardando retirada",
  DELIVERED: "Entregue e finalizado",
  CANCELLED: "Cancelado",
};

export const PICKUP_INFO = "quinta-feira, às 19h15, no Auditório Dona Guilhermina";

/** Próximo passo do fluxo; `null` quando o pedido já terminou. */
export const NEXT_ORDER_STATUS: Record<OrderStatus, OrderStatus | null> = {
  AWAITING_VALIDATION: "AWAITING_PAYMENT",
  AWAITING_PAYMENT: "PAYMENT_CONFIRMED",
  PAYMENT_CONFIRMED: "PREPARING",
  PREPARING: "AWAITING_PICKUP",
  AWAITING_PICKUP: "DELIVERED",
  DELIVERED: null,
  CANCELLED: null,
};

export function canCustomerCancel(status: OrderStatus): boolean {
  return status === "AWAITING_VALIDATION" || status === "AWAITING_PAYMENT";
}

export function canAdminCancel(status: OrderStatus): boolean {
  return status !== "DELIVERED" && status !== "CANCELLED";
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** Mensagem que o admin envia ao cliente depois de mudar o status. */
export function buildOrderStatusMessage(order: AdminOrder): string {
  const firstName = order.customerName.trim().split(/\s+/)[0] ?? "";
  const total = formatCentsToBRL(order.totalCents).replace(/\u00a0/g, " ");
  const intro = `Oi, ${firstName}! Seu pedido #${order.number} do DÉA`;
  const messages: Record<OrderStatus, string> = {
    AWAITING_VALIDATION: `${intro} está aguardando validação.`,
    AWAITING_PAYMENT: `${intro} foi validado. O total é ${total}. Vou te enviar o PIX para pagamento.`,
    PAYMENT_CONFIRMED: `${intro} teve o pagamento confirmado.`,
    PREPARING: `${intro} está sendo preparado.`,
    AWAITING_PICKUP: `${intro} está pronto para retirada: ${PICKUP_INFO}.`,
    DELIVERED: `${intro} foi entregue. Obrigado!`,
    CANCELLED: cancellationMessage(intro, order),
  };
  return messages[order.status];
}

function cancellationMessage(intro: string, order: Order): string {
  const lines = [`${intro} foi cancelado.`];
  if (order.cancellation) {
    lines.push(`Motivo: ${order.cancellation.reason}`);
    if (order.cancellation.refundedAt) {
      lines.push(`Pagamento estornado em ${formatDateTime(order.cancellation.refundedAt)}.`);
    }
  }
  return lines.join("\n");
}

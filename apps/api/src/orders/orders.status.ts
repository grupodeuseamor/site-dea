import { OrderStatus } from "../generated/prisma/client.js";

/** Cada status avança um passo por vez e não volta. */
const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  AWAITING_VALIDATION: OrderStatus.AWAITING_PAYMENT,
  AWAITING_PAYMENT: OrderStatus.PAYMENT_CONFIRMED,
  PAYMENT_CONFIRMED: OrderStatus.PREPARING,
  PREPARING: OrderStatus.AWAITING_PICKUP,
  AWAITING_PICKUP: OrderStatus.DELIVERED,
  DELIVERED: null,
  CANCELLED: null,
};

export function nextStatus(status: OrderStatus): OrderStatus | null {
  return NEXT_STATUS[status];
}

/** O cliente só cancela enquanto o pagamento não foi confirmado. */
export function canCustomerCancel(status: OrderStatus): boolean {
  return status === OrderStatus.AWAITING_VALIDATION || status === OrderStatus.AWAITING_PAYMENT;
}

/** O admin cancela em qualquer momento antes da entrega. */
export function canAdminCancel(status: OrderStatus): boolean {
  return status !== OrderStatus.DELIVERED && status !== OrderStatus.CANCELLED;
}

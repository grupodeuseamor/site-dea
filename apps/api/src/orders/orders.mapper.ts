import type { Prisma } from "../generated/prisma/client.js";
import type { AdminOrderResponse, OrderResponse } from "./orders.schema.js";

export const ORDER_INCLUDE = {
  items: { orderBy: { id: "asc" } },
  events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

export function toOrderResponse(order: OrderWithRelations): OrderResponse {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    totalCents: order.totalCents,
    items: order.items.map((item) => ({
      id: item.id,
      productSizeId: item.productSizeId,
      productName: item.productName,
      size: item.size,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      imageUrl: item.imageUrl,
      imageAlt: item.imageAlt,
    })),
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt?.toISOString() ?? null,
    events: order.events.map((event) => ({
      toStatus: event.toStatus,
      createdAt: event.createdAt.toISOString(),
    })),
    cancellation:
      order.cancelledAt && order.cancelledBy && order.cancelReason
        ? {
            by: order.cancelledBy,
            reason: order.cancelReason,
            at: order.cancelledAt.toISOString(),
            refundedAt: order.refundedAt?.toISOString() ?? null,
          }
        : null,
  };
}

export function toAdminOrderResponse(order: OrderWithRelations): AdminOrderResponse {
  return {
    ...toOrderResponse(order),
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    events: order.events.map((event) => ({
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorName: event.actor.name,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

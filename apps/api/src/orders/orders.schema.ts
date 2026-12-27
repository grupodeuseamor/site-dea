import { z } from "zod";
import {
  createPaginatedResponseSchema,
  paginationQuerySchema,
} from "../common/pagination/pagination.schema.js";
import { uuidSchema } from "../common/validation/common.schema.js";
import { OrderCanceller, OrderStatus, ProductSizeType } from "../generated/prisma/client.js";

export const MAX_ORDER_LINES = 50;
export const MAX_LINE_QUANTITY = 99;

export const orderStatusSchema = z.enum(OrderStatus);

export const createOrderSchema = z
  .object({
    /** Gerado pelo navegador: repetir o envio devolve o mesmo pedido. */
    clientRequestId: uuidSchema,
    items: z
      .array(
        z
          .object({
            productSizeId: uuidSchema,
            quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
            /** Preço que o cliente viu; a API recusa o pedido se ele mudou. */
            unitPriceCents: z.number().int().min(0),
          })
          .strict(),
      )
      .min(1, "O carrinho está vazio.")
      .max(MAX_ORDER_LINES)
      .refine(
        (items) => new Set(items.map((item) => item.productSizeId)).size === items.length,
        "Há itens repetidos no carrinho.",
      ),
  })
  .strict();

const reasonSchema = z
  .string()
  .trim()
  .min(5, "Explique o motivo do cancelamento (mínimo de 5 caracteres).")
  .max(500, "O motivo deve ter no máximo 500 caracteres.");

export const cancelOrderSchema = z.object({ reason: reasonSchema }).strict();

export const adminAdvanceOrderSchema = z.object({ expectedStatus: orderStatusSchema }).strict();

export const adminCancelOrderSchema = z
  .object({
    expectedStatus: orderStatusSchema,
    reason: reasonSchema,
    refundedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();

export const listOrdersQuerySchema = paginationQuerySchema;

export const listAdminOrdersQuerySchema = paginationQuerySchema.extend({
  status: orderStatusSchema.optional(),
  /** Parte do nome ou do telefone do cliente. */
  search: z.string().trim().min(1).max(120).optional(),
  number: z.coerce.number().int().min(1).max(2_147_483_647).optional(),
});

export const orderItemResponseSchema = z.object({
  id: uuidSchema,
  productSizeId: uuidSchema,
  productName: z.string(),
  size: z.enum(ProductSizeType),
  unitPriceCents: z.number().int(),
  quantity: z.number().int(),
  imageUrl: z.string().nullable(),
  imageAlt: z.string().nullable(),
});

const orderEventSchema = z.object({
  toStatus: orderStatusSchema,
  createdAt: z.string(),
});

export const orderResponseSchema = z.object({
  id: uuidSchema,
  number: z.number().int(),
  status: orderStatusSchema,
  totalCents: z.number().int(),
  items: z.array(orderItemResponseSchema),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
  /** Quando o pedido chegou a cada status. */
  events: z.array(orderEventSchema),
  cancellation: z
    .object({
      by: z.enum(OrderCanceller),
      reason: z.string(),
      at: z.string(),
      refundedAt: z.string().nullable(),
    })
    .nullable(),
});

export const adminOrderResponseSchema = orderResponseSchema.extend({
  customerName: z.string(),
  customerPhone: z.string(),
  events: z.array(
    orderEventSchema.extend({
      fromStatus: orderStatusSchema.nullable(),
      actorName: z.string(),
    }),
  ),
});

export const paginatedOrdersResponseSchema = createPaginatedResponseSchema(orderResponseSchema);
export const paginatedAdminOrdersResponseSchema =
  createPaginatedResponseSchema(adminOrderResponseSchema);

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type AdminAdvanceOrderInput = z.infer<typeof adminAdvanceOrderSchema>;
export type AdminCancelOrderInput = z.infer<typeof adminCancelOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type ListAdminOrdersQuery = z.infer<typeof listAdminOrdersQuerySchema>;
export type OrderResponse = z.infer<typeof orderResponseSchema>;
export type AdminOrderResponse = z.infer<typeof adminOrderResponseSchema>;

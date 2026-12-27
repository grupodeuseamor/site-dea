import { z } from "zod";
import { uuidSchema } from "../common/validation/common.schema.js";
import { ProductSizeType } from "../generated/prisma/client.js";

export const MAX_CART_LINES = 50;
export const MAX_CART_QUANTITY = 99;

const quantitySchema = z.number().int().min(1).max(MAX_CART_QUANTITY);

export const setCartItemSchema = z.object({ quantity: quantitySchema }).strict();

export const mergeCartSchema = z
  .object({
    items: z
      .array(z.object({ productSizeId: uuidSchema, quantity: quantitySchema }).strict())
      .min(1)
      .max(MAX_CART_LINES),
  })
  .strict();

export const cartItemResponseSchema = z.object({
  productId: uuidSchema,
  productSizeId: uuidSchema,
  slug: z.string(),
  name: z.string(),
  size: z.enum(ProductSizeType),
  priceCents: z.number().int(),
  stockQuantity: z.number().int(),
  image: z.string(),
  imageAlt: z.string(),
  quantity: z.number().int(),
});

export const cartResponseSchema = z.object({
  items: z.array(cartItemResponseSchema),
  /** Ajustes feitos pela API que o cliente precisa saber. */
  notices: z.array(z.string()),
});

export const mergedCartResponseSchema = cartResponseSchema.extend({
  /** `true` quando a conta já tinha itens antes da mesclagem. */
  hadItems: z.boolean(),
});

export type SetCartItemInput = z.infer<typeof setCartItemSchema>;
export type MergeCartInput = z.infer<typeof mergeCartSchema>;
export type CartItemResponse = z.infer<typeof cartItemResponseSchema>;
export type CartResponse = z.infer<typeof cartResponseSchema>;
export type MergedCartResponse = z.infer<typeof mergedCartResponseSchema>;

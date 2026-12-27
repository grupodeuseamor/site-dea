import { z } from "zod";
import { uuidSchema } from "../common/validation/common.schema.js";
import { ProductSizeType } from "../generated/prisma/client.js";

export const MAX_WISHLIST_LINES = 50;
export const MAX_WISHLIST_QUANTITY = 99;

export const setWishlistItemSchema = z
  .object({ quantity: z.number().int().min(1).max(MAX_WISHLIST_QUANTITY) })
  .strict();

export const wishlistItemResponseSchema = z.object({
  productSizeId: uuidSchema,
  slug: z.string(),
  name: z.string(),
  size: z.enum(ProductSizeType),
  priceCents: z.number().int(),
  image: z.string(),
  imageAlt: z.string(),
  quantity: z.number().int(),
  /** `true` quando o tamanho voltou ao estoque. */
  available: z.boolean(),
  createdAt: z.string(),
});

export const wishlistResponseSchema = z.object({
  items: z.array(wishlistItemResponseSchema),
});

export const wishlistPersonSchema = z.object({
  userId: uuidSchema,
  name: z.string(),
  phone: z.string().nullable(),
  emails: z.array(z.string()),
  quantity: z.number().int(),
  createdAt: z.string(),
});

export const wishlistDemandResponseSchema = z.object({
  products: z.array(
    z.object({
      productId: uuidSchema,
      name: z.string(),
      image: z.string(),
      imageAlt: z.string(),
      /** `false` quando o produto está oculto na loja. */
      active: z.boolean(),
      totalQuantity: z.number().int(),
      totalPeople: z.number().int(),
      sizes: z.array(
        z.object({
          productSizeId: uuidSchema,
          size: z.enum(ProductSizeType),
          quantity: z.number().int(),
          people: z.array(wishlistPersonSchema),
        }),
      ),
    }),
  ),
});

export type SetWishlistItemInput = z.infer<typeof setWishlistItemSchema>;
export type WishlistItemResponse = z.infer<typeof wishlistItemResponseSchema>;
export type WishlistResponse = z.infer<typeof wishlistResponseSchema>;
export type WishlistDemandResponse = z.infer<typeof wishlistDemandResponseSchema>;

import { z } from "zod";
import { imageUrlSchema, uuidSchema } from "../common/validation/common.schema.js";
import { publicProductResponseSchema } from "../products/products.schema.js";

export const updateStoreSettingsSchema = z
  .object({
    featuredProductId: uuidSchema.nullable(),
    featuredImageUrl: imageUrlSchema.nullable().default(null),
    featuredImageAlt: z.string().trim().min(2).max(240).nullable().default(null),
  })
  .strict()
  .refine((data) => !(data.featuredImageUrl === null && data.featuredImageAlt !== null), {
    message: "featuredImageAlt só deve ser informado quando featuredImageUrl estiver preenchido.",
    path: ["featuredImageAlt"],
  });

export type UpdateStoreSettingsInput = z.infer<typeof updateStoreSettingsSchema>;

export const featuredImageResponseSchema = z.object({
  url: z.string(),
  alt: z.string(),
});

export const publicStoreSettingsResponseSchema = z.object({
  featuredProduct: publicProductResponseSchema.nullable(),
  featuredImage: featuredImageResponseSchema.nullable(),
});

export type PublicStoreSettingsResponse = z.infer<typeof publicStoreSettingsResponseSchema>;

export const adminStoreSettingsResponseSchema = z.object({
  featuredProductId: uuidSchema.nullable(),
  featuredImageUrl: z.string().nullable(),
  featuredImageAlt: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable(),
});

export type AdminStoreSettingsResponse = z.infer<typeof adminStoreSettingsResponseSchema>;

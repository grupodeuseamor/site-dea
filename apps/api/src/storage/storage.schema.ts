import { z } from "zod";
import { imageUrlSchema } from "../common/validation/common.schema.js";

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const uploadFolderSchema = z.enum(["products", "store-settings"]).default("products");
export type UploadFolder = z.infer<typeof uploadFolderSchema>;

export const mediaFilenameSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i,
    "Nome de arquivo inválido.",
  );

export const mediaParamsSchema = z.object({
  folder: uploadFolderSchema,
  filename: mediaFilenameSchema,
});

export type MediaParams = z.infer<typeof mediaParamsSchema>;

export const uploadImageBodySchema = z
  .object({
    folder: uploadFolderSchema.optional(),
  })
  .strict();

export const uploadImageResponseSchema = z.object({
  key: z.string(),
  url: z.string(),
  contentType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive(),
});

export type UploadImageResponse = z.infer<typeof uploadImageResponseSchema>;

export const cleanupUploadedImagesSchema = z
  .object({
    urls: z.array(imageUrlSchema).min(1).max(10),
  })
  .strict();

export type CleanupUploadedImagesInput = z.infer<typeof cleanupUploadedImagesSchema>;

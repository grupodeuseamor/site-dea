import { z } from "zod";
import {
  createPaginatedResponseSchema,
  paginationQuerySchema,
} from "../common/pagination/pagination.schema.js";
import { booleanQuerySchema, slugSchema, uuidSchema } from "../common/validation/common.schema.js";

export const createTagSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    slug: slugSchema.optional(),
    active: z.boolean().default(true),
  })
  .strict();

export type CreateTagInput = z.infer<typeof createTagSchema>;

export const updateTagSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: slugSchema.optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para atualização.",
  });

export type UpdateTagInput = z.infer<typeof updateTagSchema>;

export const listTagsQuerySchema = paginationQuerySchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListTagsQuery = z.infer<typeof listTagsQuerySchema>;

export const listAdminTagsQuerySchema = listTagsQuerySchema
  .extend({
    active: booleanQuerySchema.optional(),
    includeDeleted: booleanQuerySchema.default(false),
  })
  .strict();

export type ListAdminTagsQuery = z.infer<typeof listAdminTagsQuerySchema>;

export const publicTagResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
});

export type PublicTagResponse = z.infer<typeof publicTagResponseSchema>;

export const adminTagResponseSchema = publicTagResponseSchema.extend({
  active: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});

export type AdminTagResponse = z.infer<typeof adminTagResponseSchema>;

export const paginatedPublicTagsResponseSchema =
  createPaginatedResponseSchema(publicTagResponseSchema);

export const paginatedAdminTagsResponseSchema =
  createPaginatedResponseSchema(adminTagResponseSchema);

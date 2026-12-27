import { z } from "zod";
import {
  createPaginatedResponseSchema,
  paginationQuerySchema,
} from "../common/pagination/pagination.schema.js";
import {
  booleanQuerySchema,
  imageUrlSchema,
  slugSchema,
  uuidSchema,
} from "../common/validation/common.schema.js";
import { ProductSizeType } from "../generated/prisma/client.js";
import { adminTagResponseSchema, publicTagResponseSchema } from "../tags/tags.schema.js";

export const productSizeTypeSchema = z.enum(ProductSizeType);

export const MAX_PRODUCT_IMAGES = 5;

export const createProductSizeSchema = z
  .object({
    size: productSizeTypeSchema,
    stockQuantity: z.number().int().min(0).default(0),
    active: z.boolean().default(true),
  })
  .strict();

export type CreateProductSizeInput = z.infer<typeof createProductSizeSchema>;

const productNameSchema = z.string().trim().min(2).max(160);
const productDescriptionSchema = z.string().trim().min(2).max(4000);
const priceCentsSchema = z.number().int().min(0);
const internalNoteSchema = z.string().trim().max(4000).nullable().optional();
const imageAltSchema = z.string().trim().min(2).max(240);

/**
 * No salvamento, `previousStockQuantity` é o disponível que o formulário carregou:
 * a API aplica só a diferença, preservando reservas feitas enquanto a tela estava aberta.
 */
export const saveProductSizeSchema = createProductSizeSchema
  .extend({ previousStockQuantity: z.number().int().min(0).optional() })
  .strict();

function sizeListSchema<T extends z.ZodType<{ size: string }>>(itemSchema: T) {
  return z
    .array(itemSchema)
    .min(1, "Todo produto deve ter ao menos um tamanho (use UNICO quando não houver grade).")
    .refine(
      (sizes) => new Set(sizes.map((item) => item.size)).size === sizes.length,
      "Lista de tamanhos não pode conter valores duplicados.",
    );
}

const productSizesSchema = sizeListSchema(createProductSizeSchema);

const tagIdsSchema = z.array(uuidSchema).refine((ids) => new Set(ids).size === ids.length, {
  message: "Lista de tags não pode conter IDs duplicados.",
});

export const createProductSchema = z
  .object({
    name: productNameSchema,
    slug: slugSchema.optional(),
    description: productDescriptionSchema,
    priceCents: priceCentsSchema,
    active: z.boolean().default(true),
    internalNote: internalNoteSchema,
    sizes: productSizesSchema,
    images: z
      .array(
        z
          .object({
            url: imageUrlSchema,
            alt: imageAltSchema,
          })
          .strict(),
      )
      .max(MAX_PRODUCT_IMAGES, `Um produto pode ter no máximo ${MAX_PRODUCT_IMAGES} imagens.`)
      .optional(),
    tagIds: tagIdsSchema.optional(),
  })
  .strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;

const saveExistingProductImageSchema = z
  .object({
    kind: z.literal("existing"),
    id: uuidSchema,
    alt: imageAltSchema,
  })
  .strict();

const saveNewProductImageSchema = z
  .object({
    kind: z.literal("new"),
    url: imageUrlSchema,
    alt: imageAltSchema,
  })
  .strict();

export const saveProductImageSchema = z.discriminatedUnion("kind", [
  saveExistingProductImageSchema,
  saveNewProductImageSchema,
]);

export type SaveProductImageInput = z.infer<typeof saveProductImageSchema>;

export const saveProductSchema = z
  .object({
    name: productNameSchema,
    slug: slugSchema.optional(),
    description: productDescriptionSchema,
    priceCents: priceCentsSchema,
    active: z.boolean(),
    internalNote: internalNoteSchema,
    sizes: sizeListSchema(saveProductSizeSchema),
    images: z
      .array(saveProductImageSchema)
      .max(MAX_PRODUCT_IMAGES, `Um produto pode ter no máximo ${MAX_PRODUCT_IMAGES} imagens.`)
      .refine(
        (images) => {
          const ids = images.flatMap((image) => (image.kind === "existing" ? [image.id] : []));
          return new Set(ids).size === ids.length;
        },
        { message: "Lista de imagens não pode conter IDs duplicados." },
      ),
    tagIds: tagIdsSchema,
  })
  .strict();

export type SaveProductInput = z.infer<typeof saveProductSchema>;

export const productSortBySchema = z.enum(["name", "priceCents", "createdAt"]).default("name");
export const sortDirSchema = z.enum(["asc", "desc"]).default("asc");

function parseListQuery(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  const entries = Array.isArray(value) ? value : [value];
  const items = entries
    .flatMap((entry) =>
      typeof entry === "string" ? entry.split(",").map((item) => item.trim()) : [],
    )
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

function parseOptionalNonNegativeIntQuery(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const first = Array.isArray(value) ? value[0] : value;
  if (first === undefined || first === null) return undefined;
  if (typeof first === "string") {
    const trimmed = first.trim();
    return trimmed ? Number(trimmed) : undefined;
  }
  return typeof first === "number" ? first : undefined;
}

function uniqueItems<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export const tagListQuerySchema = z.preprocess(
  parseListQuery,
  z.array(slugSchema).max(30).transform(uniqueItems).optional(),
);

export const sizeListQuerySchema = z.preprocess(
  parseListQuery,
  z.array(productSizeTypeSchema).max(10).transform(uniqueItems).optional(),
);

const optionalPriceCentsQuerySchema = z.preprocess(
  parseOptionalNonNegativeIntQuery,
  // Limite do tipo `Int` (32 bits) usado em `price_cents` no PostgreSQL.
  z.number().int().min(0).max(2_147_483_647).optional(),
);

const priceRangeRefinement = {
  message: "O preço mínimo não pode ser maior que o preço máximo.",
  path: ["minPriceCents"],
};

function hasValidPriceRange(query: { minPriceCents?: number; maxPriceCents?: number }): boolean {
  return (
    query.minPriceCents === undefined ||
    query.maxPriceCents === undefined ||
    query.minPriceCents <= query.maxPriceCents
  );
}

const listProductsQueryBaseSchema = paginationQuerySchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    tag: slugSchema.optional(),
    tags: tagListQuerySchema,
    size: productSizeTypeSchema.optional(),
    sizes: sizeListQuerySchema,
    inStock: booleanQuerySchema.optional(),
    minPriceCents: optionalPriceCentsQuerySchema,
    maxPriceCents: optionalPriceCentsQuerySchema,
    sortBy: productSortBySchema,
    sortDir: sortDirSchema,
  })
  .strict();

export const listProductsQuerySchema = listProductsQueryBaseSchema.refine(
  hasValidPriceRange,
  priceRangeRefinement,
);

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

export const listAdminProductsQuerySchema = listProductsQueryBaseSchema
  .extend({
    active: booleanQuerySchema.optional(),
    includeDeleted: booleanQuerySchema.default(false),
  })
  .strict()
  .refine(hasValidPriceRange, priceRangeRefinement);

export type ListAdminProductsQuery = z.infer<typeof listAdminProductsQuerySchema>;

export const publicProductSizeResponseSchema = z.object({
  id: uuidSchema,
  size: productSizeTypeSchema,
  stockQuantity: z.number().int().min(0),
  available: z.boolean(),
});

export const adminProductSizeResponseSchema = publicProductSizeResponseSchema.extend({
  active: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});

export type PublicProductSizeResponse = z.infer<typeof publicProductSizeResponseSchema>;
export type AdminProductSizeResponse = z.infer<typeof adminProductSizeResponseSchema>;

export const publicProductImageResponseSchema = z.object({
  id: uuidSchema,
  url: z.string(),
  alt: z.string(),
  position: z.number().int().min(1),
});

export const adminProductImageResponseSchema = publicProductImageResponseSchema.extend({
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type PublicProductImageResponse = z.infer<typeof publicProductImageResponseSchema>;
export type AdminProductImageResponse = z.infer<typeof adminProductImageResponseSchema>;

export const publicProductResponseSchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  priceCents: z.number().int().min(0),
  sizes: z.array(publicProductSizeResponseSchema),
  images: z.array(publicProductImageResponseSchema),
  tags: z.array(publicTagResponseSchema),
});

export type PublicProductResponse = z.infer<typeof publicProductResponseSchema>;

export const adminProductResponseSchema = z.object({
  id: uuidSchema,
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  priceCents: z.number().int().min(0),
  active: z.boolean(),
  internalNote: z.string().nullable(),
  sizes: z.array(adminProductSizeResponseSchema),
  images: z.array(adminProductImageResponseSchema),
  tags: z.array(adminTagResponseSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});

export type AdminProductResponse = z.infer<typeof adminProductResponseSchema>;

export const paginatedPublicProductsResponseSchema = createPaginatedResponseSchema(
  publicProductResponseSchema,
);

export const paginatedAdminProductsResponseSchema = createPaginatedResponseSchema(
  adminProductResponseSchema,
);

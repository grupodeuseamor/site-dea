import type {
  Prisma,
  ProductImage,
  ProductSize,
  ProductSizeType,
} from "../generated/prisma/client.js";
import { toAdminTagResponse, toPublicTagResponse } from "../tags/tags.mapper.js";
import type {
  AdminProductImageResponse,
  AdminProductResponse,
  AdminProductSizeResponse,
  PublicProductImageResponse,
  PublicProductResponse,
  PublicProductSizeResponse,
} from "./products.schema.js";

const SIZE_ORDER: Record<ProductSizeType, number> = {
  PP: 1,
  P: 2,
  M: 3,
  G: 4,
  GG: 5,
  UNICO: 6,
};

export const PRODUCT_RELATIONS_INCLUDE = {
  sizes: true,
  images: {
    orderBy: { position: "asc" as const },
  },
  tags: {
    include: {
      tag: true,
    },
  },
} satisfies Prisma.ProductInclude;

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_RELATIONS_INCLUDE;
}>;

export function sortSizes<T extends { size: ProductSizeType }>(sizes: readonly T[]): T[] {
  return [...sizes].sort((a, b) => SIZE_ORDER[a.size] - SIZE_ORDER[b.size]);
}

export function isSizeAvailable(
  size: Pick<ProductSize, "active" | "stockQuantity" | "deletedAt">,
): boolean {
  return size.deletedAt === null && size.active && size.stockQuantity > 0;
}

export function toPublicProductSizeResponse(size: ProductSize): PublicProductSizeResponse {
  return {
    id: size.id,
    size: size.size,
    stockQuantity: size.stockQuantity,
    available: isSizeAvailable(size),
  };
}

export function toAdminProductSizeResponse(size: ProductSize): AdminProductSizeResponse {
  return {
    id: size.id,
    size: size.size,
    stockQuantity: size.stockQuantity,
    available: isSizeAvailable(size),
    active: size.active,
    createdAt: size.createdAt.toISOString(),
    updatedAt: size.updatedAt.toISOString(),
    deletedAt: size.deletedAt ? size.deletedAt.toISOString() : null,
  };
}

export function toPublicProductImageResponse(image: ProductImage): PublicProductImageResponse {
  return {
    id: image.id,
    url: image.url,
    alt: image.alt,
    position: image.position,
  };
}

export function toAdminProductImageResponse(image: ProductImage): AdminProductImageResponse {
  return {
    id: image.id,
    url: image.url,
    alt: image.alt,
    position: image.position,
    createdAt: image.createdAt.toISOString(),
    updatedAt: image.updatedAt.toISOString(),
  };
}

export function toPublicProductResponse(product: ProductWithRelations): PublicProductResponse {
  const sizes = sortSizes(product.sizes.filter((size) => size.deletedAt === null)).map(
    toPublicProductSizeResponse,
  );
  const images = [...product.images]
    .sort((a, b) => a.position - b.position)
    .map(toPublicProductImageResponse);
  const tags = product.tags
    .map((relation) => relation.tag)
    .filter((tag) => tag.deletedAt === null && tag.active)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map(toPublicTagResponse);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    priceCents: product.priceCents,
    sizes,
    images,
    tags,
  };
}

export function toAdminProductResponse(product: ProductWithRelations): AdminProductResponse {
  const sizes = sortSizes(product.sizes).map(toAdminProductSizeResponse);
  const images = [...product.images]
    .sort((a, b) => a.position - b.position)
    .map(toAdminProductImageResponse);
  const tags = product.tags
    .map((relation) => relation.tag)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map(toAdminTagResponse);

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    priceCents: product.priceCents,
    active: product.active,
    internalNote: product.internalNote,
    sizes,
    images,
    tags,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    deletedAt: product.deletedAt ? product.deletedAt.toISOString() : null,
  };
}

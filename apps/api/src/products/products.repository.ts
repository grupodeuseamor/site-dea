import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { rethrowPrismaAsHttpException } from "../common/prisma/prisma-error.js";
import type { Prisma, ProductSizeType } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";
import { PRODUCT_RELATIONS_INCLUDE, type ProductWithRelations } from "./products.mapper.js";

export interface FindProductsParams {
  page: number;
  pageSize: number;
  search?: string;
  tagSlugs?: string[];
  sizes?: ProductSizeType[];
  inStock?: boolean;
  minPriceCents?: number;
  maxPriceCents?: number;
  active?: boolean;
  includeDeleted: boolean;
  sortBy: "name" | "priceCents" | "createdAt";
  sortDir: "asc" | "desc";
}

export interface CreateProductRepoInput {
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  active: boolean;
  internalNote?: string | null;
  sizes: Array<{ size: ProductSizeType; stockQuantity: number; active: boolean }>;
  images: Array<{ url: string; alt: string; position: number }>;
  tagIds: string[];
}

const REORDER_POSITION_OFFSET = 1000;

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findManyPaginated(
    params: FindProductsParams,
  ): Promise<{ items: ProductWithRelations[]; total: number }> {
    const sizeConditions: Prisma.ProductSizeWhereInput = {
      deletedAt: null,
      ...(params.sizes?.length ? { size: { in: params.sizes } } : {}),
      ...(params.inStock === true ? { active: true, stockQuantity: { gt: 0 } } : {}),
    };

    const sizeFilter: {
      some?: Prisma.ProductSizeWhereInput;
      none?: Prisma.ProductSizeWhereInput;
    } = {};
    if (params.sizes?.length || params.inStock === true) {
      sizeFilter.some = sizeConditions;
    }
    if (params.inStock === false) {
      sizeFilter.none = {
        deletedAt: null,
        active: true,
        stockQuantity: { gt: 0 },
      };
    }

    const where: Prisma.ProductWhereInput = {
      ...(params.includeDeleted ? {} : { deletedAt: null }),
      ...(params.active !== undefined ? { active: params.active } : {}),
      ...(params.search
        ? {
            OR: [
              { name: { contains: params.search, mode: "insensitive" } },
              { description: { contains: params.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(params.tagSlugs?.length
        ? {
            tags: {
              some: {
                tag: {
                  slug: { in: params.tagSlugs },
                  deletedAt: null,
                  active: true,
                },
              },
            },
          }
        : {}),
      ...(sizeFilter.some || sizeFilter.none ? { sizes: sizeFilter } : {}),
      ...(params.minPriceCents !== undefined || params.maxPriceCents !== undefined
        ? {
            priceCents: {
              ...(params.minPriceCents !== undefined ? { gte: params.minPriceCents } : {}),
              ...(params.maxPriceCents !== undefined ? { lte: params.maxPriceCents } : {}),
            },
          }
        : {}),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [params.sortBy]: params.sortDir,
    };

    const skip = (params.page - 1) * params.pageSize;

    return withSpan(
      "products.repository.findManyPaginated",
      {
        "db.system": "postgresql",
        "pagination.page": params.page,
        "pagination.page_size": params.pageSize,
      },
      async () => {
        const [items, total] = await Promise.all([
          this.prisma.product.findMany({
            where,
            include: PRODUCT_RELATIONS_INCLUDE,
            orderBy,
            skip,
            take: params.pageSize,
          }),
          this.prisma.product.count({ where }),
        ]);

        return { items, total };
      },
    );
  }

  async findActiveBySlug(slug: string): Promise<ProductWithRelations | null> {
    return withSpan(
      "products.repository.findActiveBySlug",
      { "db.system": "postgresql" },
      async () =>
        this.prisma.product.findFirst({
          where: { slug, active: true, deletedAt: null },
          include: PRODUCT_RELATIONS_INCLUDE,
        }),
    );
  }

  async findBySlug(slug: string, excludeId?: string): Promise<{ id: string } | null> {
    return withSpan("products.repository.findBySlug", { "db.system": "postgresql" }, async () =>
      this.prisma.product.findFirst({
        where: {
          slug,
          deletedAt: null,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true },
      }),
    );
  }

  async findById(id: string, includeDeleted = false): Promise<ProductWithRelations | null> {
    return withSpan("products.repository.findById", { "db.system": "postgresql" }, async () =>
      this.prisma.product.findFirst({
        where: {
          id,
          ...(includeDeleted ? {} : { deletedAt: null }),
        },
        include: PRODUCT_RELATIONS_INCLUDE,
      }),
    );
  }

  async create(input: CreateProductRepoInput): Promise<ProductWithRelations> {
    return withSpan("products.repository.create", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.product.create({
          data: {
            name: input.name,
            slug: input.slug,
            description: input.description,
            priceCents: input.priceCents,
            active: input.active,
            ...(input.internalNote !== undefined ? { internalNote: input.internalNote } : {}),
            sizes: {
              create: input.sizes,
            },
            ...(input.images.length > 0
              ? {
                  images: {
                    create: input.images,
                  },
                }
              : {}),
            ...(input.tagIds.length > 0
              ? {
                  tags: {
                    create: input.tagIds.map((tagId) => ({ tagId })),
                  },
                }
              : {}),
          },
          include: PRODUCT_RELATIONS_INCLUDE,
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "produto");
      }
    });
  }

  async softDelete(id: string): Promise<ProductWithRelations> {
    return withSpan("products.repository.softDelete", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.product.update({
          where: { id },
          data: {
            active: false,
            deletedAt: new Date(),
          },
          include: PRODUCT_RELATIONS_INCLUDE,
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "produto");
      }
    });
  }

  async saveFull(
    id: string,
    input: {
      name: string;
      slug: string;
      description: string;
      priceCents: number;
      active: boolean;
      internalNote?: string | null;
      sizes: Array<{
        size: ProductSizeType;
        stockQuantity: number;
        previousStockQuantity?: number;
        active: boolean;
      }>;
      images: Array<
        { kind: "existing"; id: string; alt: string } | { kind: "new"; url: string; alt: string }
      >;
      tagIds: string[];
    },
  ): Promise<ProductWithRelations> {
    return withSpan("products.repository.saveFull", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await tx.product.update({
            where: { id },
            data: {
              name: input.name,
              slug: input.slug,
              description: input.description,
              priceCents: input.priceCents,
              active: input.active,
              internalNote: input.internalNote ?? null,
            },
          });

          await tx.productTag.deleteMany({ where: { productId: id } });
          if (input.tagIds.length > 0) {
            await tx.productTag.createMany({
              data: input.tagIds.map((tagId) => ({ productId: id, tagId })),
            });
          }

          // Ordem por id: a mesma usada na criação de pedidos, para evitar deadlock.
          const existingSizes = await tx.productSize.findMany({
            where: { productId: id },
            orderBy: { id: "asc" },
          });
          const desiredSizes = new Map(input.sizes.map((item) => [item.size, item]));
          const existingSizesByType = new Map(existingSizes.map((item) => [item.size, item]));

          for (const existing of existingSizes) {
            const desired = desiredSizes.get(existing.size);
            if (desired) {
              const { stockQuantity, previousStockQuantity } = desired;
              const delta =
                previousStockQuantity === undefined
                  ? undefined
                  : stockQuantity - previousStockQuantity;
              // A condição impede que a diferença deixe o disponível negativo.
              const updated = await tx.productSize.updateMany({
                where: {
                  id: existing.id,
                  ...(delta !== undefined && delta < 0 ? { stockQuantity: { gte: -delta } } : {}),
                },
                data: {
                  stockQuantity: delta === undefined ? stockQuantity : { increment: delta },
                  active: desired.active,
                  deletedAt: null,
                },
              });
              if (updated.count === 0) {
                throw new ConflictException(
                  "O estoque mudou enquanto você editava. Recarregue a página e tente novamente.",
                );
              }
            } else if (existing.deletedAt === null) {
              await tx.productSize.update({
                where: { id: existing.id },
                data: { active: false, deletedAt: new Date() },
              });
            }
          }

          for (const desired of input.sizes) {
            if (!existingSizesByType.has(desired.size)) {
              const { size, stockQuantity, active } = desired;
              await tx.productSize.create({
                data: { productId: id, size, stockQuantity, active },
              });
            }
          }

          const existingImages = await tx.productImage.findMany({
            where: { productId: id },
            orderBy: { position: "asc" },
          });
          const existingImageIds = new Set(existingImages.map((image) => image.id));
          const desiredExistingIds = new Set(
            input.images.flatMap((image) => (image.kind === "existing" ? [image.id] : [])),
          );

          for (const imageId of desiredExistingIds) {
            if (!existingImageIds.has(imageId)) {
              throw new BadRequestException(
                "Uma ou mais imagens informadas não pertencem a este produto.",
              );
            }
          }

          // Fase 1: libera as posições atuais antes de reatribuir 1..N.
          for (const image of existingImages) {
            await tx.productImage.update({
              where: { id: image.id },
              data: { position: REORDER_POSITION_OFFSET + image.position },
            });
          }

          const removedImageIds = existingImages
            .filter((image) => !desiredExistingIds.has(image.id))
            .map((image) => image.id);
          if (removedImageIds.length > 0) {
            await tx.productImage.deleteMany({ where: { id: { in: removedImageIds } } });
          }

          for (const [index, desired] of input.images.entries()) {
            const position = index + 1;
            if (desired.kind === "existing") {
              await tx.productImage.update({
                where: { id: desired.id },
                data: { position, alt: desired.alt },
              });
            } else {
              await tx.productImage.create({
                data: {
                  productId: id,
                  url: desired.url,
                  alt: desired.alt,
                  position,
                },
              });
            }
          }

          return tx.product.findUniqueOrThrow({
            where: { id },
            include: PRODUCT_RELATIONS_INCLUDE,
          });
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "produto");
      }
    });
  }
}

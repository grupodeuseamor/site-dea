import { BadRequestException, Injectable } from "@nestjs/common";
import { rethrowPrismaAsHttpException } from "../common/prisma/prisma-error.js";
import type {
  Prisma,
  ProductImage,
  ProductSize,
  ProductSizeType,
} from "../generated/prisma/client.js";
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

  async update(
    id: string,
    data: Prisma.ProductUpdateInput,
    tagIds?: string[],
  ): Promise<ProductWithRelations> {
    return withSpan("products.repository.update", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.$transaction(async (tx) => {
          if (tagIds !== undefined) {
            await tx.productTag.deleteMany({ where: { productId: id } });
            if (tagIds.length > 0) {
              await tx.productTag.createMany({
                data: tagIds.map((tagId) => ({ productId: id, tagId })),
              });
            }
          }

          return tx.product.update({
            where: { id },
            data,
            include: PRODUCT_RELATIONS_INCLUDE,
          });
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
      sizes: Array<{ size: ProductSizeType; stockQuantity: number; active: boolean }>;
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

          const existingSizes = await tx.productSize.findMany({ where: { productId: id } });
          const desiredSizes = new Map(input.sizes.map((item) => [item.size, item]));
          const existingSizesByType = new Map(existingSizes.map((item) => [item.size, item]));

          for (const existing of existingSizes) {
            const desired = desiredSizes.get(existing.size);
            if (desired) {
              await tx.productSize.update({
                where: { id: existing.id },
                data: {
                  stockQuantity: desired.stockQuantity,
                  active: desired.active,
                  deletedAt: null,
                },
              });
            } else if (existing.deletedAt === null) {
              await tx.productSize.update({
                where: { id: existing.id },
                data: { active: false, deletedAt: new Date() },
              });
            }
          }

          for (const desired of input.sizes) {
            if (!existingSizesByType.has(desired.size)) {
              await tx.productSize.create({
                data: { productId: id, ...desired },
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

  async findSizeByProductAndType(
    productId: string,
    size: ProductSizeType,
  ): Promise<ProductSize | null> {
    return withSpan(
      "products.repository.findSizeByProductAndType",
      { "db.system": "postgresql" },
      async () =>
        this.prisma.productSize.findUnique({
          where: { productId_size: { productId, size } },
        }),
    );
  }

  async findSizeById(productId: string, sizeId: string): Promise<ProductSize | null> {
    return withSpan("products.repository.findSizeById", { "db.system": "postgresql" }, async () =>
      this.prisma.productSize.findFirst({
        where: { id: sizeId, productId, deletedAt: null },
      }),
    );
  }

  async countNonDeletedSizes(productId: string): Promise<number> {
    return withSpan(
      "products.repository.countNonDeletedSizes",
      { "db.system": "postgresql" },
      async () =>
        this.prisma.productSize.count({
          where: { productId, deletedAt: null },
        }),
    );
  }

  async createSize(
    productId: string,
    data: { size: ProductSizeType; stockQuantity: number; active: boolean },
  ): Promise<ProductSize> {
    return withSpan("products.repository.createSize", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.productSize.create({
          data: {
            productId,
            ...data,
          },
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tamanho do produto");
      }
    });
  }

  async restoreSize(
    sizeId: string,
    data: { stockQuantity: number; active: boolean },
  ): Promise<ProductSize> {
    return withSpan("products.repository.restoreSize", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.productSize.update({
          where: { id: sizeId },
          data: {
            ...data,
            deletedAt: null,
          },
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tamanho do produto");
      }
    });
  }

  async updateSize(sizeId: string, data: Prisma.ProductSizeUpdateInput): Promise<ProductSize> {
    return withSpan("products.repository.updateSize", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.productSize.update({
          where: { id: sizeId },
          data,
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tamanho do produto");
      }
    });
  }

  async softDeleteSize(sizeId: string): Promise<ProductSize> {
    return withSpan(
      "products.repository.softDeleteSize",
      { "db.system": "postgresql" },
      async () => {
        try {
          return await this.prisma.productSize.update({
            where: { id: sizeId },
            data: {
              active: false,
              deletedAt: new Date(),
            },
          });
        } catch (error) {
          rethrowPrismaAsHttpException(error, "tamanho do produto");
        }
      },
    );
  }

  async findImages(productId: string): Promise<ProductImage[]> {
    return withSpan("products.repository.findImages", { "db.system": "postgresql" }, async () =>
      this.prisma.productImage.findMany({
        where: { productId },
        orderBy: { position: "asc" },
      }),
    );
  }

  async findImageById(productId: string, imageId: string): Promise<ProductImage | null> {
    return withSpan("products.repository.findImageById", { "db.system": "postgresql" }, async () =>
      this.prisma.productImage.findFirst({
        where: { id: imageId, productId },
      }),
    );
  }

  async createImageAtPosition(
    productId: string,
    data: { url: string; alt: string; position?: number },
  ): Promise<ProductImage> {
    return withSpan(
      "products.repository.createImageAtPosition",
      { "db.system": "postgresql" },
      async () => {
        try {
          return await this.prisma.$transaction(async (tx) => {
            const existing = await tx.productImage.findMany({
              where: { productId },
              orderBy: { position: "asc" },
            });

            const maxPosition = existing.length;
            const targetPosition =
              data.position === undefined
                ? maxPosition + 1
                : Math.min(Math.max(1, data.position), maxPosition + 1);

            const toShift = existing.filter((img) => img.position >= targetPosition);
            if (toShift.length > 0) {
              // Duas fases para evitar conflito temporário com UNIQUE(product_id, position).
              for (const img of toShift) {
                await tx.productImage.update({
                  where: { id: img.id },
                  data: { position: img.position + REORDER_POSITION_OFFSET },
                });
              }
              for (const img of toShift) {
                await tx.productImage.update({
                  where: { id: img.id },
                  data: { position: img.position + 1 },
                });
              }
            }

            return tx.productImage.create({
              data: {
                productId,
                url: data.url,
                alt: data.alt,
                position: targetPosition,
              },
            });
          });
        } catch (error) {
          rethrowPrismaAsHttpException(error, "imagem do produto");
        }
      },
    );
  }

  async updateImage(imageId: string, data: Prisma.ProductImageUpdateInput): Promise<ProductImage> {
    return withSpan("products.repository.updateImage", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.productImage.update({
          where: { id: imageId },
          data,
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "imagem do produto");
      }
    });
  }

  async reorderImages(orderedImageIds: string[]): Promise<ProductImage[]> {
    return withSpan(
      "products.repository.reorderImages",
      { "db.system": "postgresql" },
      async () => {
        try {
          return await this.prisma.$transaction(async (tx) => {
            // Fase 1: desloca posições para evitar conflito temporário com UNIQUE(product_id, position).
            for (const [index, imageId] of orderedImageIds.entries()) {
              await tx.productImage.update({
                where: { id: imageId },
                data: { position: REORDER_POSITION_OFFSET + index + 1 },
              });
            }

            // Fase 2: grava posições finais sequenciais 1..N.
            const updated: ProductImage[] = [];
            for (const [index, imageId] of orderedImageIds.entries()) {
              const image = await tx.productImage.update({
                where: { id: imageId },
                data: { position: index + 1 },
              });
              updated.push(image);
            }

            return updated;
          });
        } catch (error) {
          rethrowPrismaAsHttpException(error, "imagem do produto");
        }
      },
    );
  }

  async deleteImageAndRecompact(productId: string, imageId: string): Promise<ProductImage> {
    return withSpan(
      "products.repository.deleteImageAndRecompact",
      { "db.system": "postgresql" },
      async () => {
        try {
          return await this.prisma.$transaction(async (tx) => {
            const deleted = await tx.productImage.delete({ where: { id: imageId } });

            const remaining = await tx.productImage.findMany({
              where: { productId },
              orderBy: { position: "asc" },
            });

            // Duas fases para recompactar 1..N sem colidir com UNIQUE(product_id, position).
            for (const [index, image] of remaining.entries()) {
              if (image.position !== index + 1) {
                await tx.productImage.update({
                  where: { id: image.id },
                  data: { position: REORDER_POSITION_OFFSET + index + 1 },
                });
              }
            }
            for (const [index, image] of remaining.entries()) {
              if (image.position !== index + 1) {
                await tx.productImage.update({
                  where: { id: image.id },
                  data: { position: index + 1 },
                });
              }
            }

            return deleted;
          });
        } catch (error) {
          rethrowPrismaAsHttpException(error, "imagem do produto");
        }
      },
    );
  }

  async isImageUrlReferencedElsewhere(url: string, excludeImageId: string): Promise<boolean> {
    return withSpan(
      "products.repository.isImageUrlReferencedElsewhere",
      { "db.system": "postgresql" },
      async () => {
        const [otherImageCount, storeSettingsCount] = await Promise.all([
          this.prisma.productImage.count({
            where: {
              url,
              id: { not: excludeImageId },
            },
          }),
          this.prisma.storeSettings.count({
            where: {
              featuredImageUrl: url,
            },
          }),
        ]);
        return otherImageCount > 0 || storeSettingsCount > 0;
      },
    );
  }

  async replaceTags(productId: string, tagIds: string[]): Promise<ProductWithRelations> {
    return withSpan("products.repository.replaceTags", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.$transaction(async (tx) => {
          await tx.productTag.deleteMany({ where: { productId } });
          if (tagIds.length > 0) {
            await tx.productTag.createMany({
              data: tagIds.map((tagId) => ({ productId, tagId })),
            });
          }

          return tx.product.findUniqueOrThrow({
            where: { id: productId },
            include: PRODUCT_RELATIONS_INCLUDE,
          });
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tags do produto");
      }
    });
  }
}

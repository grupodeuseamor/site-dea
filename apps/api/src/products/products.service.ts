import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  buildPaginatedResponse,
  type PaginatedResponse,
} from "../common/pagination/pagination.schema.js";
import { slugify } from "../common/validation/common.schema.js";
import { MediaCleanupService } from "../storage/media-cleanup.service.js";
import { StorageService } from "../storage/storage.service.js";
import { TagsRepository } from "../tags/tags.repository.js";
import { observeCatalogOperation } from "../telemetry/catalog-metrics.js";
import { withSpan } from "../telemetry/telemetry.js";
import {
  toAdminProductImageResponse,
  toAdminProductResponse,
  toAdminProductSizeResponse,
  toPublicProductResponse,
} from "./products.mapper.js";
import { ProductsRepository } from "./products.repository.js";
import type {
  AdminProductImageResponse,
  AdminProductResponse,
  AdminProductSizeResponse,
  CreateProductImageInput,
  CreateProductInput,
  CreateProductSizeInput,
  ListAdminProductsQuery,
  ListProductsQuery,
  PublicProductResponse,
  ReorderProductImagesInput,
  ReplaceProductTagsInput,
  SaveProductInput,
  UpdateProductImageInput,
  UpdateProductInput,
  UpdateProductSizeInput,
} from "./products.schema.js";
import { MAX_PRODUCT_IMAGES } from "./products.schema.js";

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly tagsRepository: TagsRepository,
    private readonly storageService: StorageService,
    private readonly mediaCleanupService: MediaCleanupService,
  ) {}

  private buildListFilters(query: ListProductsQuery | ListAdminProductsQuery) {
    const tagSlugs = [...new Set([...(query.tags ?? []), ...(query.tag ? [query.tag] : [])])];
    const sizes = [...new Set([...(query.sizes ?? []), ...(query.size ? [query.size] : [])])];

    return {
      search: query.search,
      tagSlugs: tagSlugs.length > 0 ? tagSlugs : undefined,
      sizes: sizes.length > 0 ? sizes : undefined,
      inStock: query.inStock,
      minPriceCents: query.minPriceCents,
      maxPriceCents: query.maxPriceCents,
      sortBy: query.sortBy,
      sortDir: query.sortDir,
    };
  }

  async listPublic(query: ListProductsQuery): Promise<PaginatedResponse<PublicProductResponse>> {
    return observeCatalogOperation("product", "list", () =>
      withSpan(
        "products.service.listPublic",
        {
          "catalog.entity": "product",
          "catalog.operation": "list",
          "pagination.page": query.page,
          "pagination.page_size": query.pageSize,
        },
        async () => {
          const { items, total } = await this.productsRepository.findManyPaginated({
            page: query.page,
            pageSize: query.pageSize,
            ...this.buildListFilters(query),
            active: true,
            includeDeleted: false,
          });

          return buildPaginatedResponse(
            items.map(toPublicProductResponse),
            query.page,
            query.pageSize,
            total,
          );
        },
      ),
    );
  }

  async getBySlugPublic(slug: string): Promise<PublicProductResponse> {
    return observeCatalogOperation("product", "get", () =>
      withSpan(
        "products.service.getBySlugPublic",
        { "catalog.entity": "product", "catalog.operation": "get" },
        async () => {
          const product = await this.productsRepository.findActiveBySlug(slug);
          if (!product) {
            throw new NotFoundException("Produto não encontrado.");
          }
          return toPublicProductResponse(product);
        },
      ),
    );
  }

  async listAdmin(query: ListAdminProductsQuery): Promise<PaginatedResponse<AdminProductResponse>> {
    return observeCatalogOperation("product", "list", () =>
      withSpan(
        "products.service.listAdmin",
        {
          "catalog.entity": "product",
          "catalog.operation": "list",
          "pagination.page": query.page,
          "pagination.page_size": query.pageSize,
        },
        async () => {
          const { items, total } = await this.productsRepository.findManyPaginated({
            page: query.page,
            pageSize: query.pageSize,
            ...this.buildListFilters(query),
            active: query.active,
            includeDeleted: query.includeDeleted,
          });

          return buildPaginatedResponse(
            items.map(toAdminProductResponse),
            query.page,
            query.pageSize,
            total,
          );
        },
      ),
    );
  }

  async getByIdAdmin(id: string): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "get", () =>
      withSpan(
        "products.service.getByIdAdmin",
        { "catalog.entity": "product", "catalog.operation": "get" },
        async () => {
          const product = await this.productsRepository.findById(id, true);
          if (!product) {
            throw new NotFoundException("Produto não encontrado.");
          }
          return toAdminProductResponse(product);
        },
      ),
    );
  }

  async create(input: CreateProductInput): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "create", () =>
      withSpan(
        "products.service.create",
        { "catalog.entity": "product", "catalog.operation": "create" },
        async () => {
          const slug = input.slug ?? slugify(input.name);
          const duplicate = await this.productsRepository.findBySlug(slug);
          if (duplicate) {
            throw new ConflictException(
              `Já existe um produto ativo com o endereço na URL "${slug}".`,
            );
          }

          const tagIds = input.tagIds ?? [];
          await this.assertTagsExist(tagIds);

          const images = (input.images ?? []).map((image, index) => ({
            url: image.url,
            alt: image.alt,
            position: index + 1,
          }));

          const created = await this.productsRepository.create({
            name: input.name,
            slug,
            description: input.description,
            priceCents: input.priceCents,
            active: input.active,
            internalNote: input.internalNote,
            sizes: input.sizes,
            images,
            tagIds,
          });

          this.logger.log(
            {
              productId: created.id,
              slug: created.slug,
              sizesCount: created.sizes.length,
              imagesCount: created.images.length,
              tagsCount: created.tags.length,
            },
            "Produto criado",
          );
          return toAdminProductResponse(created);
        },
      ),
    );
  }

  async update(id: string, input: UpdateProductInput): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "update", () =>
      withSpan(
        "products.service.update",
        { "catalog.entity": "product", "catalog.operation": "update" },
        async () => {
          const existing = await this.productsRepository.findById(id, false);
          if (!existing) {
            throw new NotFoundException("Produto não encontrado.");
          }

          const nextSlug = input.slug ?? (input.name ? slugify(input.name) : undefined);
          if (nextSlug && nextSlug !== existing.slug) {
            const duplicate = await this.productsRepository.findBySlug(nextSlug, id);
            if (duplicate) {
              throw new ConflictException(
                `Já existe um produto ativo com o endereço na URL "${nextSlug}".`,
              );
            }
          }

          if (input.tagIds !== undefined) {
            await this.assertTagsExist(input.tagIds);
          }

          const updated = await this.productsRepository.update(
            id,
            {
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
              ...(input.description !== undefined ? { description: input.description } : {}),
              ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
              ...(input.active !== undefined ? { active: input.active } : {}),
              ...(input.internalNote !== undefined ? { internalNote: input.internalNote } : {}),
            },
            input.tagIds,
          );

          this.logger.log({ productId: updated.id, slug: updated.slug }, "Produto atualizado");
          return toAdminProductResponse(updated);
        },
      ),
    );
  }

  async saveFull(id: string, input: SaveProductInput): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "update", () =>
      withSpan(
        "products.service.saveFull",
        { "catalog.entity": "product", "catalog.operation": "update" },
        async () => {
          const existing = await this.productsRepository.findById(id, false);
          if (!existing) {
            throw new NotFoundException("Produto não encontrado.");
          }

          const nextSlug = input.slug ?? slugify(input.name);
          if (nextSlug !== existing.slug) {
            const duplicate = await this.productsRepository.findBySlug(nextSlug, id);
            if (duplicate) {
              throw new ConflictException(
                `Já existe um produto ativo com o endereço na URL "${nextSlug}".`,
              );
            }
          }

          await this.assertTagsExist(input.tagIds);

          const existingImageIds = new Set(existing.images.map((image) => image.id));
          for (const image of input.images) {
            if (image.kind === "existing" && !existingImageIds.has(image.id)) {
              throw new BadRequestException(
                "Uma ou mais imagens informadas não pertencem a este produto.",
              );
            }
          }

          const keptImageIds = new Set(
            input.images.flatMap((image) => (image.kind === "existing" ? [image.id] : [])),
          );
          const removedUrls = existing.images
            .filter((image) => !keptImageIds.has(image.id))
            .map((image) => image.url);

          const updated = await this.productsRepository.saveFull(id, {
            name: input.name,
            slug: nextSlug,
            description: input.description,
            priceCents: input.priceCents,
            active: input.active,
            internalNote: input.internalNote,
            sizes: input.sizes,
            images: input.images,
            tagIds: input.tagIds,
          });

          if (removedUrls.length > 0) {
            await this.mediaCleanupService.discardIfUnused(removedUrls);
          }

          this.logger.log(
            {
              productId: updated.id,
              slug: updated.slug,
              sizesCount: updated.sizes.length,
              imagesCount: updated.images.length,
              tagsCount: updated.tags.length,
            },
            "Produto salvo (dados, tamanhos, imagens e tags)",
          );
          return toAdminProductResponse(updated);
        },
      ),
    );
  }

  async softDelete(id: string): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "delete", () =>
      withSpan(
        "products.service.softDelete",
        { "catalog.entity": "product", "catalog.operation": "delete" },
        async () => {
          const existing = await this.productsRepository.findById(id, false);
          if (!existing) {
            throw new NotFoundException("Produto não encontrado.");
          }

          const deleted = await this.productsRepository.softDelete(id);
          this.logger.log(
            { productId: deleted.id, slug: deleted.slug },
            "Produto removido (soft delete)",
          );
          return toAdminProductResponse(deleted);
        },
      ),
    );
  }

  async addSize(
    productId: string,
    input: CreateProductSizeInput,
  ): Promise<AdminProductSizeResponse> {
    return observeCatalogOperation("product_size", "create", () =>
      withSpan(
        "products.service.addSize",
        { "catalog.entity": "product_size", "catalog.operation": "create" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findSizeByProductAndType(
            productId,
            input.size,
          );

          if (existing) {
            if (existing.deletedAt === null) {
              throw new ConflictException(`O tamanho "${input.size}" já existe neste produto.`);
            }

            const restored = await this.productsRepository.restoreSize(existing.id, {
              stockQuantity: input.stockQuantity,
              active: input.active,
            });
            this.logger.log(
              { productId, sizeId: restored.id, size: restored.size },
              "Tamanho do produto restaurado",
            );
            return toAdminProductSizeResponse(restored);
          }

          const created = await this.productsRepository.createSize(productId, input);
          this.logger.log(
            { productId, sizeId: created.id, size: created.size },
            "Tamanho adicionado ao produto",
          );
          return toAdminProductSizeResponse(created);
        },
      ),
    );
  }

  async updateSize(
    productId: string,
    sizeId: string,
    input: UpdateProductSizeInput,
  ): Promise<AdminProductSizeResponse> {
    return observeCatalogOperation("product_size", "update", () =>
      withSpan(
        "products.service.updateSize",
        { "catalog.entity": "product_size", "catalog.operation": "update" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findSizeById(productId, sizeId);
          if (!existing) {
            throw new NotFoundException("Tamanho não encontrado para este produto.");
          }

          const updated = await this.productsRepository.updateSize(sizeId, {
            ...(input.stockQuantity !== undefined ? { stockQuantity: input.stockQuantity } : {}),
            ...(input.active !== undefined ? { active: input.active } : {}),
          });

          this.logger.log(
            { productId, sizeId: updated.id, size: updated.size },
            "Tamanho do produto atualizado",
          );
          return toAdminProductSizeResponse(updated);
        },
      ),
    );
  }

  async softDeleteSize(productId: string, sizeId: string): Promise<AdminProductSizeResponse> {
    return observeCatalogOperation("product_size", "delete", () =>
      withSpan(
        "products.service.softDeleteSize",
        { "catalog.entity": "product_size", "catalog.operation": "delete" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findSizeById(productId, sizeId);
          if (!existing) {
            throw new NotFoundException("Tamanho não encontrado para este produto.");
          }

          const remainingCount = await this.productsRepository.countNonDeletedSizes(productId);
          if (remainingCount <= 1) {
            throw new BadRequestException(
              "Não é possível remover o único tamanho do produto. Desative-o ou adicione outro tamanho antes.",
            );
          }

          const deleted = await this.productsRepository.softDeleteSize(sizeId);
          this.logger.log(
            { productId, sizeId: deleted.id, size: deleted.size },
            "Tamanho do produto removido (soft delete)",
          );
          return toAdminProductSizeResponse(deleted);
        },
      ),
    );
  }

  async addImage(
    productId: string,
    input: CreateProductImageInput,
  ): Promise<AdminProductImageResponse> {
    return observeCatalogOperation("product_image", "create", () =>
      withSpan(
        "products.service.addImage",
        { "catalog.entity": "product_image", "catalog.operation": "create" },
        async () => {
          await this.assertProductExists(productId);

          const currentImages = await this.productsRepository.findImages(productId);
          if (currentImages.length >= MAX_PRODUCT_IMAGES) {
            throw new BadRequestException(
              `Um produto pode ter no máximo ${MAX_PRODUCT_IMAGES} imagens.`,
            );
          }

          const created = await this.productsRepository.createImageAtPosition(productId, input);
          this.logger.log(
            { productId, imageId: created.id, position: created.position },
            "Imagem adicionada ao produto",
          );
          return toAdminProductImageResponse(created);
        },
      ),
    );
  }

  async updateImage(
    productId: string,
    imageId: string,
    input: UpdateProductImageInput,
  ): Promise<AdminProductImageResponse> {
    return observeCatalogOperation("product_image", "update", () =>
      withSpan(
        "products.service.updateImage",
        { "catalog.entity": "product_image", "catalog.operation": "update" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findImageById(productId, imageId);
          if (!existing) {
            throw new NotFoundException("Imagem não encontrada para este produto.");
          }

          const updated = await this.productsRepository.updateImage(imageId, {
            ...(input.url !== undefined ? { url: input.url } : {}),
            ...(input.alt !== undefined ? { alt: input.alt } : {}),
          });

          this.logger.log({ productId, imageId: updated.id }, "Imagem do produto atualizada");
          return toAdminProductImageResponse(updated);
        },
      ),
    );
  }

  async reorderImages(
    productId: string,
    input: ReorderProductImagesInput,
  ): Promise<AdminProductImageResponse[]> {
    return observeCatalogOperation("product_image", "reorder", () =>
      withSpan(
        "products.service.reorderImages",
        { "catalog.entity": "product_image", "catalog.operation": "reorder" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findImages(productId);
          if (existing.length !== input.imageIds.length) {
            throw new BadRequestException(
              "A lista de imageIds deve conter todas as imagens do produto.",
            );
          }

          const existingIds = new Set(existing.map((image) => image.id));
          const hasInvalidId = input.imageIds.some((imageId) => !existingIds.has(imageId));
          if (hasInvalidId) {
            throw new BadRequestException(
              "Uma ou mais imagens informadas não pertencem a este produto.",
            );
          }

          const reordered = await this.productsRepository.reorderImages(input.imageIds);
          this.logger.log(
            { productId, imagesCount: reordered.length },
            "Imagens do produto reordenadas",
          );
          return reordered.map(toAdminProductImageResponse);
        },
      ),
    );
  }

  async deleteImage(productId: string, imageId: string): Promise<AdminProductImageResponse> {
    return observeCatalogOperation("product_image", "delete", () =>
      withSpan(
        "products.service.deleteImage",
        { "catalog.entity": "product_image", "catalog.operation": "delete" },
        async () => {
          await this.assertProductExists(productId);

          const existing = await this.productsRepository.findImageById(productId, imageId);
          if (!existing) {
            throw new NotFoundException("Imagem não encontrada para este produto.");
          }

          const deleted = await this.productsRepository.deleteImageAndRecompact(productId, imageId);
          const stillReferenced = await this.productsRepository.isImageUrlReferencedElsewhere(
            deleted.url,
            deleted.id,
          );
          if (!stillReferenced) {
            await this.storageService.deleteObjectByUrlIfManaged(deleted.url);
          }

          this.logger.log(
            { productId, imageId: deleted.id, previousPosition: deleted.position },
            "Imagem do produto removida",
          );
          return toAdminProductImageResponse(deleted);
        },
      ),
    );
  }

  async replaceTags(
    productId: string,
    input: ReplaceProductTagsInput,
  ): Promise<AdminProductResponse> {
    return observeCatalogOperation("product", "replace_tags", () =>
      withSpan(
        "products.service.replaceTags",
        { "catalog.entity": "product", "catalog.operation": "replace_tags" },
        async () => {
          await this.assertProductExists(productId);
          await this.assertTagsExist(input.tagIds);

          const updated = await this.productsRepository.replaceTags(productId, input.tagIds);
          this.logger.log(
            { productId, tagsCount: input.tagIds.length },
            "Tags do produto atualizadas",
          );
          return toAdminProductResponse(updated);
        },
      ),
    );
  }

  private async assertProductExists(productId: string): Promise<void> {
    const product = await this.productsRepository.findById(productId, false);
    if (!product) {
      throw new NotFoundException("Produto não encontrado.");
    }
  }

  private async assertTagsExist(tagIds: string[]): Promise<void> {
    if (tagIds.length === 0) return;

    const found = await this.tagsRepository.findByIds(tagIds);
    if (found.length !== tagIds.length) {
      const foundIds = new Set(found.map((tag) => tag.id));
      const missing = tagIds.filter((id) => !foundIds.has(id));
      throw new BadRequestException(`Tags inválidas ou removidas: ${missing.join(", ")}.`);
    }
  }
}

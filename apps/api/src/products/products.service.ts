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
import { TagsRepository } from "../tags/tags.repository.js";
import { traceCatalogOperation } from "../telemetry/catalog-metrics.js";
import { toAdminProductResponse, toPublicProductResponse } from "./products.mapper.js";
import { ProductsRepository } from "./products.repository.js";
import type {
  AdminProductResponse,
  CreateProductInput,
  ListAdminProductsQuery,
  ListProductsQuery,
  PublicProductResponse,
  SaveProductInput,
} from "./products.schema.js";

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly tagsRepository: TagsRepository,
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
    return traceCatalogOperation(
      "product",
      "list",
      "products.service.listPublic",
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
      { "pagination.page": query.page, "pagination.page_size": query.pageSize },
    );
  }

  async getBySlugPublic(slug: string): Promise<PublicProductResponse> {
    return traceCatalogOperation("product", "get", "products.service.getBySlugPublic", async () => {
      const product = await this.productsRepository.findActiveBySlug(slug);
      if (!product) {
        throw new NotFoundException("Produto não encontrado.");
      }
      return toPublicProductResponse(product);
    });
  }

  async listAdmin(query: ListAdminProductsQuery): Promise<PaginatedResponse<AdminProductResponse>> {
    return traceCatalogOperation(
      "product",
      "list",
      "products.service.listAdmin",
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
      { "pagination.page": query.page, "pagination.page_size": query.pageSize },
    );
  }

  async getByIdAdmin(id: string): Promise<AdminProductResponse> {
    return traceCatalogOperation("product", "get", "products.service.getByIdAdmin", async () => {
      const product = await this.productsRepository.findById(id, true);
      if (!product) {
        throw new NotFoundException("Produto não encontrado.");
      }
      return toAdminProductResponse(product);
    });
  }

  async create(input: CreateProductInput): Promise<AdminProductResponse> {
    return traceCatalogOperation("product", "create", "products.service.create", async () => {
      const slug = input.slug ?? slugify(input.name);
      await this.assertSlugAvailable(slug);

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
    });
  }

  async saveFull(id: string, input: SaveProductInput): Promise<AdminProductResponse> {
    return traceCatalogOperation("product", "update", "products.service.saveFull", async () => {
      const existing = await this.productsRepository.findById(id, false);
      if (!existing) {
        throw new NotFoundException("Produto não encontrado.");
      }

      const nextSlug = input.slug ?? slugify(input.name);
      if (nextSlug !== existing.slug) {
        await this.assertSlugAvailable(nextSlug, id);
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
    });
  }

  async softDelete(id: string): Promise<AdminProductResponse> {
    return traceCatalogOperation("product", "delete", "products.service.softDelete", async () => {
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
    });
  }

  private async assertSlugAvailable(slug: string, excludeId?: string): Promise<void> {
    const duplicate = await this.productsRepository.findBySlug(slug, excludeId);
    if (duplicate) {
      throw new ConflictException(`Já existe um produto ativo com o endereço na URL "${slug}".`);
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

import { ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  buildPaginatedResponse,
  type PaginatedResponse,
} from "../common/pagination/pagination.schema.js";
import { slugify } from "../common/validation/common.schema.js";
import { traceCatalogOperation } from "../telemetry/catalog-metrics.js";
import { toAdminTagResponse, toPublicTagResponse } from "./tags.mapper.js";
import { TagsRepository } from "./tags.repository.js";
import type {
  AdminTagResponse,
  CreateTagInput,
  ListAdminTagsQuery,
  ListTagsQuery,
  PublicTagResponse,
  UpdateTagInput,
} from "./tags.schema.js";

@Injectable()
export class TagsService {
  private readonly logger = new Logger(TagsService.name);

  constructor(private readonly tagsRepository: TagsRepository) {}

  async listPublic(query: ListTagsQuery): Promise<PaginatedResponse<PublicTagResponse>> {
    return traceCatalogOperation(
      "tag",
      "list",
      "tags.service.listPublic",
      async () => {
        const { items, total } = await this.tagsRepository.findManyPaginated({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          active: true,
          includeDeleted: false,
        });
        return buildPaginatedResponse(
          items.map(toPublicTagResponse),
          query.page,
          query.pageSize,
          total,
        );
      },
      { "pagination.page": query.page, "pagination.page_size": query.pageSize },
    );
  }

  async listAdmin(query: ListAdminTagsQuery): Promise<PaginatedResponse<AdminTagResponse>> {
    return traceCatalogOperation(
      "tag",
      "list",
      "tags.service.listAdmin",
      async () => {
        const { items, total } = await this.tagsRepository.findManyPaginated({
          page: query.page,
          pageSize: query.pageSize,
          search: query.search,
          active: query.active,
          includeDeleted: query.includeDeleted,
        });
        return buildPaginatedResponse(
          items.map(toAdminTagResponse),
          query.page,
          query.pageSize,
          total,
        );
      },
      { "pagination.page": query.page, "pagination.page_size": query.pageSize },
    );
  }

  async getByIdAdmin(id: string): Promise<AdminTagResponse> {
    return traceCatalogOperation("tag", "get", "tags.service.getByIdAdmin", async () => {
      const tag = await this.tagsRepository.findById(id, true);
      if (!tag) {
        throw new NotFoundException("Tag não encontrada.");
      }
      return toAdminTagResponse(tag);
    });
  }

  async create(input: CreateTagInput): Promise<AdminTagResponse> {
    return traceCatalogOperation("tag", "create", "tags.service.create", async () => {
      const slug = input.slug ?? slugify(input.name);
      const duplicate = await this.tagsRepository.findActiveBySlug(slug);
      if (duplicate) {
        throw new ConflictException(`Já existe uma tag ativa com o endereço na URL "${slug}".`);
      }

      const created = await this.tagsRepository.create({
        name: input.name,
        slug,
        active: input.active,
      });

      this.logger.log({ tagId: created.id, slug: created.slug }, "Tag criada");
      return toAdminTagResponse(created);
    });
  }

  async update(id: string, input: UpdateTagInput): Promise<AdminTagResponse> {
    return traceCatalogOperation("tag", "update", "tags.service.update", async () => {
      const existing = await this.tagsRepository.findById(id, false);
      if (!existing) {
        throw new NotFoundException("Tag não encontrada.");
      }

      const nextSlug = input.slug ?? (input.name ? slugify(input.name) : undefined);
      if (nextSlug && nextSlug !== existing.slug) {
        const duplicate = await this.tagsRepository.findActiveBySlug(nextSlug, id);
        if (duplicate) {
          throw new ConflictException(
            `Já existe uma tag ativa com o endereço na URL "${nextSlug}".`,
          );
        }
      }

      const updated = await this.tagsRepository.update(id, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
      });

      this.logger.log({ tagId: updated.id, slug: updated.slug }, "Tag atualizada");
      return toAdminTagResponse(updated);
    });
  }

  async softDelete(id: string): Promise<AdminTagResponse> {
    return traceCatalogOperation("tag", "delete", "tags.service.softDelete", async () => {
      const existing = await this.tagsRepository.findById(id, false);
      if (!existing) {
        throw new NotFoundException("Tag não encontrada.");
      }

      const deleted = await this.tagsRepository.softDelete(id);
      this.logger.log({ tagId: deleted.id, slug: deleted.slug }, "Tag removida (soft delete)");
      return toAdminTagResponse(deleted);
    });
  }
}

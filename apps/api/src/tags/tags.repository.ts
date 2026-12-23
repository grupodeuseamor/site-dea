import { Injectable } from "@nestjs/common";
import { rethrowPrismaAsHttpException } from "../common/prisma/prisma-error.js";
import type { Prisma, Tag } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { withSpan } from "../telemetry/telemetry.js";

export interface FindTagsParams {
  page: number;
  pageSize: number;
  search?: string;
  active?: boolean;
  includeDeleted: boolean;
}

@Injectable()
export class TagsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findManyPaginated(params: FindTagsParams): Promise<{ items: Tag[]; total: number }> {
    const where: Prisma.TagWhereInput = {
      ...(params.includeDeleted ? {} : { deletedAt: null }),
      ...(params.active !== undefined ? { active: params.active } : {}),
      ...(params.search
        ? {
            name: { contains: params.search, mode: "insensitive" },
          }
        : {}),
    };

    const skip = (params.page - 1) * params.pageSize;

    return withSpan(
      "tags.repository.findManyPaginated",
      {
        "db.system": "postgresql",
        "pagination.page": params.page,
        "pagination.page_size": params.pageSize,
      },
      async () => {
        const [items, total] = await Promise.all([
          this.prisma.tag.findMany({
            where,
            orderBy: { name: "asc" },
            skip,
            take: params.pageSize,
          }),
          this.prisma.tag.count({ where }),
        ]);

        return { items, total };
      },
    );
  }

  async findById(id: string, includeDeleted = false): Promise<Tag | null> {
    return withSpan("tags.repository.findById", { "db.system": "postgresql" }, async () =>
      this.prisma.tag.findFirst({
        where: {
          id,
          ...(includeDeleted ? {} : { deletedAt: null }),
        },
      }),
    );
  }

  async findByIds(ids: string[]): Promise<Tag[]> {
    if (ids.length === 0) return [];
    return withSpan("tags.repository.findByIds", { "db.system": "postgresql" }, async () =>
      this.prisma.tag.findMany({
        where: {
          id: { in: ids },
          deletedAt: null,
        },
      }),
    );
  }

  async findActiveBySlug(slug: string, excludeId?: string): Promise<Tag | null> {
    return withSpan("tags.repository.findActiveBySlug", { "db.system": "postgresql" }, async () =>
      this.prisma.tag.findFirst({
        where: {
          slug,
          deletedAt: null,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      }),
    );
  }

  async create(data: { name: string; slug: string; active: boolean }): Promise<Tag> {
    return withSpan("tags.repository.create", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.tag.create({ data });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tag");
      }
    });
  }

  async update(id: string, data: Prisma.TagUpdateInput): Promise<Tag> {
    return withSpan("tags.repository.update", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.tag.update({ where: { id }, data });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tag");
      }
    });
  }

  async softDelete(id: string): Promise<Tag> {
    return withSpan("tags.repository.softDelete", { "db.system": "postgresql" }, async () => {
      try {
        return await this.prisma.tag.update({
          where: { id },
          data: {
            active: false,
            deletedAt: new Date(),
          },
        });
      } catch (error) {
        rethrowPrismaAsHttpException(error, "tag");
      }
    });
  }
}

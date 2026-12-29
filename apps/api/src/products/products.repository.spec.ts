import { describe, expect, it, vi } from "vitest";
import { ProductSizeType } from "../generated/prisma/client.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ProductsRepository } from "./products.repository.js";

function createRepository() {
  const findMany = vi.fn().mockResolvedValue([]);
  const count = vi.fn().mockResolvedValue(0);
  const prisma = {
    product: { findMany, count },
  } as unknown as PrismaService;
  return { repository: new ProductsRepository(prisma), findMany, count };
}

function baseParams(
  overrides: Partial<Parameters<ProductsRepository["findManyPaginated"]>[0]> = {},
) {
  return {
    page: 1,
    pageSize: 12,
    includeDeleted: false,
    sortBy: "name" as const,
    sortDir: "asc" as const,
    ...overrides,
  };
}

describe("ProductsRepository.findManyPaginated", () => {
  it("combina múltiplas tags, tamanhos, estoque e faixa de preço no where", async () => {
    const { repository, findMany, count } = createRepository();

    await repository.findManyPaginated(
      baseParams({
        active: true,
        tagSlugs: ["camisetas", "devocao"],
        sizes: [ProductSizeType.P, ProductSizeType.M],
        inStock: true,
        minPriceCents: 1000,
        maxPriceCents: 8000,
      }),
    );

    const where = findMany.mock.calls[0]?.[0]?.where;
    expect(where).toEqual({
      deletedAt: null,
      active: true,
      AND: [
        { tags: { some: { tag: { slug: "camisetas", deletedAt: null, active: true } } } },
        { tags: { some: { tag: { slug: "devocao", deletedAt: null, active: true } } } },
      ],
      sizes: {
        some: {
          deletedAt: null,
          size: { in: [ProductSizeType.P, ProductSizeType.M] },
          active: true,
          stockQuantity: { gt: 0 },
        },
      },
      priceCents: { gte: 1000, lte: 8000 },
    });
    expect(count).toHaveBeenCalledWith({ where });
  });

  it("mantém o filtro por tamanho junto com inStock=false (sem sobrescrever a condição)", async () => {
    const { repository, findMany } = createRepository();

    await repository.findManyPaginated(
      baseParams({ sizes: [ProductSizeType.P], inStock: false, active: true }),
    );

    const where = findMany.mock.calls[0]?.[0]?.where;
    expect(where.sizes).toEqual({
      some: { deletedAt: null, size: { in: [ProductSizeType.P] } },
      none: { deletedAt: null, active: true, stockQuantity: { gt: 0 } },
    });
  });

  it("aplica busca textual e respeita includeDeleted", async () => {
    const { repository, findMany } = createRepository();

    await repository.findManyPaginated(baseParams({ search: "terço", includeDeleted: true }));

    const where = findMany.mock.calls[0]?.[0]?.where;
    expect(where).toEqual({
      OR: [
        { name: { contains: "terço", mode: "insensitive" } },
        { description: { contains: "terço", mode: "insensitive" } },
      ],
    });
  });
});

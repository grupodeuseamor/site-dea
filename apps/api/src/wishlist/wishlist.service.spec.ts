import { ConflictException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WishlistRepository } from "./wishlist.repository.js";
import { WishlistService } from "./wishlist.service.js";

function productSize(overrides: Record<string, unknown> = {}) {
  return {
    id: "size-m",
    size: "M",
    stockQuantity: 0,
    active: true,
    deletedAt: null,
    product: {
      id: "product-1",
      slug: "camiseta",
      name: "Camiseta",
      priceCents: 6500,
      active: true,
      deletedAt: null,
      images: [],
    },
    ...overrides,
  };
}

describe("WishlistService", () => {
  const repository = {
    findByUser: vi.fn(),
    findProductSize: vi.fn(),
    findDemand: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
  };
  const service = new WishlistService(repository as unknown as WishlistRepository);

  beforeEach(() => {
    vi.resetAllMocks();
    repository.findByUser.mockResolvedValue([]);
  });

  it("salva o interesse em um tamanho esgotado", async () => {
    repository.findProductSize.mockResolvedValue(productSize());
    await service.setItem("user-1", "size-m", 2);
    expect(repository.save).toHaveBeenCalledWith("user-1", "size-m", 2);
  });

  it.each([
    ["em estoque", { stockQuantity: 1 }],
    ["inativo", { active: false }],
    ["excluído", { deletedAt: new Date() }],
  ])("recusa tamanho %s", async (_, overrides) => {
    repository.findProductSize.mockResolvedValue(productSize(overrides));
    await expect(service.setItem("user-1", "size-m", 1)).rejects.toThrow(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("agrupa a procura por produto e ordena pelos mais pedidos", async () => {
    const row = (userId: string, size: object, quantity: number) => ({
      productSize: size,
      quantity,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      user: {
        id: userId,
        name: userId,
        phone: null,
        oauthAccounts: [{ email: `${userId}@example.com` }],
      },
    });
    const m = productSize();
    const p = productSize({ id: "size-p", size: "P" });
    const mug = productSize({
      id: "size-u",
      size: "UNICO",
      product: { ...m.product, id: "product-2", name: "Caneca" },
    });
    repository.findDemand.mockResolvedValue([
      row("ana", mug, 1),
      row("ana", m, 2),
      row("bia", m, 1),
      row("ana", p, 1),
    ]);

    const { products } = await service.demand();

    expect(products.map((item) => [item.name, item.totalQuantity, item.totalPeople])).toEqual([
      ["Camiseta", 4, 2],
      ["Caneca", 1, 1],
    ]);
    expect(products[0]?.sizes.map((item) => [item.size, item.quantity])).toEqual([
      ["P", 1],
      ["M", 3],
    ]);
    expect(products[0]?.sizes[0]?.people[0]?.emails).toEqual(["ana@example.com"]);
  });
});

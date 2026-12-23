import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { ProductSizeType } from "../generated/prisma/client.js";
import type { TagsRepository } from "../tags/tags.repository.js";
import type { ProductWithRelations } from "./products.mapper.js";
import type { ProductsRepository } from "./products.repository.js";
import { ProductsService } from "./products.service.js";

function makeProduct(overrides: Partial<ProductWithRelations> = {}): ProductWithRelations {
  const now = new Date("2026-12-23T00:00:00.000Z");
  return {
    id: "01940000-0000-7000-8000-000000000010",
    name: "Camiseta Sagrado Coração",
    slug: "camiseta-sagrado-coracao",
    description: "Camiseta 100% algodão",
    priceCents: 6500,
    active: true,
    internalNote: "Nota confidencial admin",
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    sizes: [
      {
        id: "01940000-0000-7000-8000-000000000101",
        productId: "01940000-0000-7000-8000-000000000010",
        size: ProductSizeType.GG,
        stockQuantity: 0,
        active: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: "01940000-0000-7000-8000-000000000102",
        productId: "01940000-0000-7000-8000-000000000010",
        size: ProductSizeType.P,
        stockQuantity: 5,
        active: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
      {
        id: "01940000-0000-7000-8000-000000000103",
        productId: "01940000-0000-7000-8000-000000000010",
        size: ProductSizeType.M,
        stockQuantity: 8,
        active: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ],
    images: [
      {
        id: "01940000-0000-7000-8000-000000000202",
        productId: "01940000-0000-7000-8000-000000000010",
        url: "https://example.com/2.jpg",
        alt: "Detalhe",
        position: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "01940000-0000-7000-8000-000000000201",
        productId: "01940000-0000-7000-8000-000000000010",
        url: "https://example.com/1.jpg",
        alt: "Capa",
        position: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    tags: [],
    ...overrides,
  };
}

function createMocks() {
  const productsRepo = {
    findManyPaginated: vi.fn(),
    findActiveBySlug: vi.fn(),
    findBySlug: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    findSizeByProductAndType: vi.fn(),
    findSizeById: vi.fn(),
    countNonDeletedSizes: vi.fn(),
    createSize: vi.fn(),
    restoreSize: vi.fn(),
    updateSize: vi.fn(),
    softDeleteSize: vi.fn(),
    findImages: vi.fn(),
    findImageById: vi.fn(),
    createImageAtPosition: vi.fn(),
    updateImage: vi.fn(),
    reorderImages: vi.fn(),
    deleteImageAndRecompact: vi.fn(),
    replaceTags: vi.fn(),
  } as unknown as ProductsRepository;

  const tagsRepo = {
    findByIds: vi.fn().mockResolvedValue([]),
  } as unknown as TagsRepository;

  return { productsRepo, tagsRepo, service: new ProductsService(productsRepo, tagsRepo) };
}

describe("ProductsService", () => {
  it("omite internalNote, ordena tamanhos pelo enum e imagens por position no retorno público", async () => {
    const { productsRepo, service } = createMocks();
    vi.mocked(productsRepo.findActiveBySlug).mockResolvedValue(makeProduct());

    const result = await service.getBySlugPublic("camiseta-sagrado-coracao");

    expect("internalNote" in result).toBe(false);
    expect(result.sizes.map((s) => s.size)).toEqual(["P", "M", "GG"]);
    expect(result.sizes.map((s) => s.available)).toEqual([true, false, false]);
    expect(result.sizes.map((s) => s.stockQuantity)).toEqual([5, 8, 0]);
    expect(result.images.map((img) => img.position)).toEqual([1, 2]);
  });

  it("bloqueia criação com slug duplicado", async () => {
    const { productsRepo, service } = createMocks();
    vi.mocked(productsRepo.findBySlug).mockResolvedValue({ id: "existing" });

    await expect(
      service.create({
        name: "Camiseta Sagrado Coração",
        description: "Descrição",
        priceCents: 6500,
        active: true,
        sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 5, active: true }],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("restaura tamanho previamente removido (soft delete) ao adicioná-lo novamente", async () => {
    const { productsRepo, service } = createMocks();
    const product = makeProduct();
    const [firstSize] = product.sizes;
    if (!firstSize) throw new Error("Fixture sem tamanho");
    const deletedSize = {
      ...firstSize,
      size: ProductSizeType.PP,
      deletedAt: new Date("2026-12-20T00:00:00.000Z"),
    };

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.findSizeByProductAndType).mockResolvedValue(deletedSize);
    vi.mocked(productsRepo.restoreSize).mockResolvedValue({
      ...deletedSize,
      stockQuantity: 12,
      active: true,
      deletedAt: null,
    });

    const result = await service.addSize(product.id, {
      size: ProductSizeType.PP,
      stockQuantity: 12,
      active: true,
    });

    expect(productsRepo.restoreSize).toHaveBeenCalledWith(deletedSize.id, {
      stockQuantity: 12,
      active: true,
    });
    expect(result.available).toBe(true);
    expect(result.deletedAt).toBeNull();
  });

  it("impede remover o único tamanho restante do produto", async () => {
    const { productsRepo, service } = createMocks();
    const product = makeProduct();
    const [firstSize] = product.sizes;
    if (!firstSize) throw new Error("Fixture sem tamanho");

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.findSizeById).mockResolvedValue(firstSize);
    vi.mocked(productsRepo.countNonDeletedSizes).mockResolvedValue(1);

    await expect(service.softDeleteSize(product.id, firstSize.id)).rejects.toThrow(
      BadRequestException,
    );
  });

  it("valida lista completa ao reordenar imagens", async () => {
    const { productsRepo, service } = createMocks();
    const product = makeProduct();
    const [firstImage, secondImage] = product.images;
    if (!firstImage || !secondImage) throw new Error("Fixture sem imagens");

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.findImages).mockResolvedValue(product.images);

    await expect(
      service.reorderImages(product.id, {
        imageIds: [firstImage.id],
      }),
    ).rejects.toThrow(BadRequestException);

    vi.mocked(productsRepo.reorderImages).mockResolvedValue([
      { ...firstImage, position: 1 },
      { ...secondImage, position: 2 },
    ]);

    const result = await service.reorderImages(product.id, {
      imageIds: [firstImage.id, secondImage.id],
    });
    expect(result.map((img) => img.position)).toEqual([1, 2]);
  });
});

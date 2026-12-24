import { BadRequestException, ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { ProductSizeType } from "../generated/prisma/client.js";
import type { MediaCleanupService } from "../storage/media-cleanup.service.js";
import type { StorageService } from "../storage/storage.service.js";
import type { TagsRepository } from "../tags/tags.repository.js";
import type { ProductWithRelations } from "./products.mapper.js";
import type { ProductsRepository } from "./products.repository.js";
import {
  createProductSchema,
  listAdminProductsQuerySchema,
  listProductsQuerySchema,
} from "./products.schema.js";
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
    isImageUrlReferencedElsewhere: vi.fn().mockResolvedValue(false),
    replaceTags: vi.fn(),
    saveFull: vi.fn(),
  } as unknown as ProductsRepository;

  const tagsRepo = {
    findByIds: vi.fn().mockResolvedValue([]),
  } as unknown as TagsRepository;

  const storageService = {
    deleteObjectByUrlIfManaged: vi.fn().mockResolvedValue(true),
  } as unknown as StorageService;

  const mediaCleanupService = {
    discardIfUnused: vi.fn().mockResolvedValue({ deleted: [], skipped: [] }),
  } as unknown as MediaCleanupService;

  return {
    productsRepo,
    tagsRepo,
    storageService,
    mediaCleanupService,
    service: new ProductsService(productsRepo, tagsRepo, storageService, mediaCleanupService),
  };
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

  it("só remove objeto do bucket ao excluir imagem quando não há outra referência", async () => {
    const { productsRepo, storageService, service } = createMocks();
    const product = makeProduct();
    const [firstImage] = product.images;
    if (!firstImage) throw new Error("Fixture sem imagem");

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.findImageById).mockResolvedValue(firstImage);
    vi.mocked(productsRepo.deleteImageAndRecompact).mockResolvedValue(firstImage);

    vi.mocked(productsRepo.isImageUrlReferencedElsewhere).mockResolvedValueOnce(true);
    await service.deleteImage(product.id, firstImage.id);
    expect(storageService.deleteObjectByUrlIfManaged).not.toHaveBeenCalled();

    vi.mocked(productsRepo.isImageUrlReferencedElsewhere).mockResolvedValueOnce(false);
    await service.deleteImage(product.id, firstImage.id);
    expect(storageService.deleteObjectByUrlIfManaged).toHaveBeenCalledWith(firstImage.url);
  });

  it("impede adicionar imagem quando o produto já tem 5 imagens", async () => {
    const { productsRepo, service } = createMocks();
    const product = makeProduct();
    const baseImage = product.images[0];
    if (!baseImage) throw new Error("Fixture sem imagem");
    const repeated = Array.from({ length: 5 }, (_, index) => ({
      ...baseImage,
      id: `01940000-0000-7000-8000-00000000030${index}`,
      position: index + 1,
    }));

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.findImages).mockResolvedValue(repeated);

    await expect(
      service.addImage(product.id, { url: "https://example.com/nova.jpg", alt: "Nova imagem" }),
    ).rejects.toThrow(BadRequestException);
    expect(productsRepo.createImageAtPosition).not.toHaveBeenCalled();
  });

  it("salva produto completo e descarta URLs das imagens removidas", async () => {
    const { productsRepo, mediaCleanupService, service } = createMocks();
    const product = makeProduct();
    const [firstImage, removedImage] = product.images;
    if (!firstImage || !removedImage) throw new Error("Fixture sem imagens");
    const updatedProduct = {
      ...product,
      images: [{ ...firstImage, alt: "Novo alt", position: 1 }],
    };

    vi.mocked(productsRepo.findById).mockResolvedValue(product);
    vi.mocked(productsRepo.saveFull).mockResolvedValue(updatedProduct);

    const result = await service.saveFull(product.id, {
      name: product.name,
      slug: product.slug,
      description: product.description,
      priceCents: product.priceCents,
      active: product.active,
      internalNote: product.internalNote,
      sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 3, active: true }],
      images: [{ kind: "existing", id: firstImage.id, alt: "Novo alt" }],
      tagIds: [],
    });

    expect(productsRepo.saveFull).toHaveBeenCalledWith(
      product.id,
      expect.objectContaining({
        images: [{ kind: "existing", id: firstImage.id, alt: "Novo alt" }],
        sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 3, active: true }],
      }),
    );
    expect(mediaCleanupService.discardIfUnused).toHaveBeenCalledWith([removedImage.url]);
    expect(result.images).toHaveLength(1);
    expect(result.images[0]?.alt).toBe("Novo alt");
  });

  it("rejeita criação de produto com mais de 5 imagens", () => {
    const sixImages = Array.from({ length: 6 }, (_, index) => ({
      url: `https://example.com/${index + 1}.jpg`,
      alt: `Imagem ${index + 1}`,
    }));

    const parsed = createProductSchema.safeParse({
      name: "Produto com muitas imagens",
      description: "Descrição válida",
      priceCents: 1000,
      active: true,
      sizes: [{ size: ProductSizeType.UNICO, stockQuantity: 1, active: true }],
      images: sixImages,
    });

    expect(parsed.success).toBe(false);
  });

  it("repassa filtros múltiplos de tags, tamanhos e faixa de preço ao repositório", async () => {
    const { productsRepo, service } = createMocks();
    vi.mocked(productsRepo.findManyPaginated).mockResolvedValue({ items: [], total: 0 });

    await service.listPublic({
      page: 2,
      pageSize: 12,
      search: "camiseta",
      tag: "camisetas",
      tags: ["devocao", "camisetas"],
      size: ProductSizeType.P,
      sizes: [ProductSizeType.P, ProductSizeType.M],
      minPriceCents: 1000,
      maxPriceCents: 8000,
      inStock: true,
      sortBy: "priceCents",
      sortDir: "desc",
    });

    expect(productsRepo.findManyPaginated).toHaveBeenCalledWith({
      page: 2,
      pageSize: 12,
      search: "camiseta",
      tagSlugs: ["devocao", "camisetas"],
      sizes: [ProductSizeType.P, ProductSizeType.M],
      inStock: true,
      minPriceCents: 1000,
      maxPriceCents: 8000,
      sortBy: "priceCents",
      sortDir: "desc",
      active: true,
      includeDeleted: false,
    });
  });

  it("mantém filtros administrativos no listAdmin e converte os aliases singulares", async () => {
    const { productsRepo, service } = createMocks();
    vi.mocked(productsRepo.findManyPaginated).mockResolvedValue({ items: [], total: 0 });

    await service.listAdmin({
      page: 1,
      pageSize: 20,
      tag: "camisetas",
      size: ProductSizeType.G,
      active: false,
      includeDeleted: true,
      sortBy: "name",
      sortDir: "asc",
    });

    expect(productsRepo.findManyPaginated).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: undefined,
      tagSlugs: ["camisetas"],
      sizes: [ProductSizeType.G],
      inStock: undefined,
      minPriceCents: undefined,
      maxPriceCents: undefined,
      sortBy: "name",
      sortDir: "asc",
      active: false,
      includeDeleted: true,
    });
  });
});

describe("listProductsQuerySchema", () => {
  it("normaliza listas separadas por vírgula ou repetidas, deduplica e aplica defaults", () => {
    const parsed = listProductsQuerySchema.parse({
      page: "2",
      tags: "camisetas, devocao,camisetas",
      sizes: ["P,M", "P"],
      minPriceCents: "1000",
      maxPriceCents: "6500",
    });

    expect(parsed).toMatchObject({
      page: 2,
      pageSize: 20,
      tags: ["camisetas", "devocao"],
      sizes: ["P", "M"],
      minPriceCents: 1000,
      maxPriceCents: 6500,
      sortBy: "name",
      sortDir: "asc",
    });
  });

  it("mantém compatibilidade com tag e size singulares", () => {
    const parsed = listProductsQuerySchema.parse({ tag: "camisetas", size: "UNICO" });
    expect(parsed.tag).toBe("camisetas");
    expect(parsed.size).toBe("UNICO");
  });

  it("rejeita faixa de preço invertida, listas inválidas e preços negativos", () => {
    expect(
      listProductsQuerySchema.safeParse({ minPriceCents: "7000", maxPriceCents: "6500" }).success,
    ).toBe(false);
    expect(listProductsQuerySchema.safeParse({ tags: "Tag Inválida" }).success).toBe(false);
    expect(listProductsQuerySchema.safeParse({ sizes: "P,XXXL" }).success).toBe(false);
    expect(listProductsQuerySchema.safeParse({ minPriceCents: "-1" }).success).toBe(false);
    expect(listProductsQuerySchema.safeParse({ maxPriceCents: "10.5" }).success).toBe(false);
  });

  it("mantém active e includeDeleted no schema administrativo", () => {
    const parsed = listAdminProductsQuerySchema.parse({
      active: "false",
      includeDeleted: "true",
      tags: "devocao",
    });

    expect(parsed.active).toBe(false);
    expect(parsed.includeDeleted).toBe(true);
    expect(parsed.tags).toEqual(["devocao"]);
  });
});

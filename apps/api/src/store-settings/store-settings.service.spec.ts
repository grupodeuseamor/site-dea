import { NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { ProductSizeType } from "../generated/prisma/client.js";
import type { ProductsRepository } from "../products/products.repository.js";
import type { MediaCleanupService } from "../storage/media-cleanup.service.js";
import type { StoreSettingsWithProduct } from "./store-settings.mapper.js";
import type { StoreSettingsRepository } from "./store-settings.repository.js";
import { StoreSettingsService } from "./store-settings.service.js";

function makeSettings(overrides: Partial<StoreSettingsWithProduct> = {}): StoreSettingsWithProduct {
  const now = new Date("2026-12-23T00:00:00.000Z");
  const productId = "01940000-0000-7000-8000-000000000010";
  return {
    id: 1,
    featuredProductId: productId,
    featuredImageUrl: null,
    featuredImageAlt: null,
    updatedAt: now,
    featuredProduct: {
      id: productId,
      name: "Camiseta Sagrado Coração",
      slug: "camiseta-sagrado-coracao",
      description: "Descrição",
      priceCents: 6500,
      active: true,
      internalNote: "Interno",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      sizes: [
        {
          id: "01940000-0000-7000-8000-000000000101",
          productId,
          size: ProductSizeType.M,
          stockQuantity: 10,
          active: true,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      ],
      images: [
        {
          id: "01940000-0000-7000-8000-000000000201",
          productId,
          url: "https://example.com/cover.jpg",
          alt: "Capa do produto",
          position: 1,
          createdAt: now,
          updatedAt: now,
        },
      ],
      tags: [],
    },
    ...overrides,
  };
}

const mediaCleanupService = {
  discardIfUnused: vi.fn().mockResolvedValue({ deleted: [], skipped: [] }),
} as unknown as MediaCleanupService;

describe("StoreSettingsService", () => {
  it("faz fallback para a imagem position=1 quando featuredImageUrl é null", async () => {
    const repo = { find: vi.fn().mockResolvedValue(makeSettings()), upsert: vi.fn() };
    const productsRepo = { findById: vi.fn() };
    const service = new StoreSettingsService(
      repo as unknown as StoreSettingsRepository,
      productsRepo as unknown as ProductsRepository,
      mediaCleanupService,
    );

    const result = await service.getPublic();

    expect(result.featuredProduct?.slug).toBe("camiseta-sagrado-coracao");
    expect(result.featuredImage).toEqual({
      url: "https://example.com/cover.jpg",
      alt: "Capa do produto",
    });
  });

  it("usa a imagem customizada do banner quando featuredImageUrl está preenchido", async () => {
    const repo = {
      find: vi.fn().mockResolvedValue(
        makeSettings({
          featuredImageUrl: "https://example.com/banner.jpg",
          featuredImageAlt: "Banner especial",
        }),
      ),
      upsert: vi.fn(),
    };
    const productsRepo = { findById: vi.fn() };
    const service = new StoreSettingsService(
      repo as unknown as StoreSettingsRepository,
      productsRepo as unknown as ProductsRepository,
      mediaCleanupService,
    );

    const result = await service.getPublic();

    expect(result.featuredImage).toEqual({
      url: "https://example.com/banner.jpg",
      alt: "Banner especial",
    });
  });

  it("oculta destaque quando produto está inativo ou sem estoque", async () => {
    const settings = makeSettings();
    const firstSize = settings.featuredProduct?.sizes[0];
    if (!firstSize) throw new Error("Fixture sem tamanho");
    firstSize.stockQuantity = 0;

    const repo = { find: vi.fn().mockResolvedValue(settings), upsert: vi.fn() };
    const productsRepo = { findById: vi.fn() };
    const service = new StoreSettingsService(
      repo as unknown as StoreSettingsRepository,
      productsRepo as unknown as ProductsRepository,
      mediaCleanupService,
    );

    const result = await service.getPublic();

    expect(result).toEqual({ featuredProduct: null, featuredImage: null });
  });

  it("lança NotFoundException ao configurar produto destaque inexistente", async () => {
    const repo = { find: vi.fn(), upsert: vi.fn() };
    const productsRepo = { findById: vi.fn().mockResolvedValue(null) };
    const service = new StoreSettingsService(
      repo as unknown as StoreSettingsRepository,
      productsRepo as unknown as ProductsRepository,
      mediaCleanupService,
    );

    await expect(
      service.update({
        featuredProductId: "01940000-0000-7000-8000-000000000099",
        featuredImageUrl: null,
        featuredImageAlt: null,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it("descarta a imagem antiga do destaque ao trocar a URL", async () => {
    const oldUrl = "https://api.example.com/api/v1/media/store-settings/old.jpg";
    const newUrl = "https://api.example.com/api/v1/media/store-settings/new.jpg";
    const repo = {
      find: vi.fn().mockResolvedValue(makeSettings({ featuredImageUrl: oldUrl })),
      upsert: vi.fn().mockResolvedValue(makeSettings({ featuredImageUrl: newUrl })),
    };
    const productsRepo = { findById: vi.fn() };
    const cleanup = {
      discardIfUnused: vi.fn().mockResolvedValue({ deleted: [oldUrl], skipped: [] }),
    };
    const service = new StoreSettingsService(
      repo as unknown as StoreSettingsRepository,
      productsRepo as unknown as ProductsRepository,
      cleanup as unknown as MediaCleanupService,
    );

    await service.update({
      featuredProductId: null,
      featuredImageUrl: newUrl,
      featuredImageAlt: "Novo banner",
    });

    expect(cleanup.discardIfUnused).toHaveBeenCalledWith([oldUrl]);
  });
});

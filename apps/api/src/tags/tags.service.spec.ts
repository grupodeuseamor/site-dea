import { ConflictException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { Tag } from "../generated/prisma/client.js";
import type { TagsRepository } from "./tags.repository.js";
import { TagsService } from "./tags.service.js";

function makeTag(overrides: Partial<Tag> = {}): Tag {
  const now = new Date("2026-12-23T00:00:00.000Z");
  return {
    id: "01940000-0000-7000-8000-000000000001",
    name: "Camisetas",
    slug: "camisetas",
    active: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    ...overrides,
  };
}

function createRepoMock(): TagsRepository {
  return {
    findManyPaginated: vi.fn(),
    findById: vi.fn(),
    findByIds: vi.fn(),
    findActiveBySlug: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
  } as unknown as TagsRepository;
}

describe("TagsService", () => {
  it("lista tags públicas omitindo campos administrativos", async () => {
    const repo = createRepoMock();
    vi.mocked(repo.findManyPaginated).mockResolvedValue({
      items: [makeTag()],
      total: 1,
    });
    const service = new TagsService(repo);

    const result = await service.listPublic({ page: 1, pageSize: 20 });

    expect(result).toEqual({
      items: [{ id: "01940000-0000-7000-8000-000000000001", name: "Camisetas", slug: "camisetas" }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    expect(repo.findManyPaginated).toHaveBeenCalledWith({
      page: 1,
      pageSize: 20,
      search: undefined,
      active: true,
      includeDeleted: false,
    });
  });

  it("gera slug automaticamente ao criar tag", async () => {
    const repo = createRepoMock();
    vi.mocked(repo.findActiveBySlug).mockResolvedValue(null);
    vi.mocked(repo.create).mockResolvedValue(makeTag({ name: "Devoção", slug: "devocao" }));
    const service = new TagsService(repo);

    const result = await service.create({ name: "Devoção", active: true });

    expect(repo.findActiveBySlug).toHaveBeenCalledWith("devocao");
    expect(repo.create).toHaveBeenCalledWith({ name: "Devoção", slug: "devocao", active: true });
    expect(result.slug).toBe("devocao");
  });

  it("rejeita criação com slug duplicado entre tags ativas", async () => {
    const repo = createRepoMock();
    vi.mocked(repo.findActiveBySlug).mockResolvedValue(makeTag());
    const service = new TagsService(repo);

    await expect(service.create({ name: "Camisetas", active: true })).rejects.toThrow(
      ConflictException,
    );
  });

  it("lança NotFoundException ao atualizar ou remover tag inexistente", async () => {
    const repo = createRepoMock();
    vi.mocked(repo.findById).mockResolvedValue(null);
    const service = new TagsService(repo);

    await expect(
      service.update("01940000-0000-7000-8000-000000000099", { name: "Nova" }),
    ).rejects.toThrow(NotFoundException);
    await expect(service.softDelete("01940000-0000-7000-8000-000000000099")).rejects.toThrow(
      NotFoundException,
    );
  });
});

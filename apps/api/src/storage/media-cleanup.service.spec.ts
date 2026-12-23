import { describe, expect, it, vi } from "vitest";
import { MediaCleanupService } from "./media-cleanup.service.js";
import type { StorageService } from "./storage.service.js";
import type { StorageReferencesRepository } from "./storage-references.repository.js";

const MANAGED_URL =
  "https://api.example.com/api/v1/media/products/01940000-0000-7000-8000-000000000201.jpg";
const EXTERNAL_URL = "https://cdn.example.com/imagem.jpg";

function createService() {
  const storageService = {
    deleteObjectByUrlIfManaged: vi.fn().mockResolvedValue(true),
  } as unknown as StorageService;
  const referencesRepository = {
    isUrlReferenced: vi.fn().mockResolvedValue(false),
  } as unknown as StorageReferencesRepository;

  return {
    storageService,
    referencesRepository,
    service: new MediaCleanupService(storageService, referencesRepository),
  };
}

describe("MediaCleanupService", () => {
  it("apaga URL gerenciada não referenciada no banco", async () => {
    const { storageService, service } = createService();

    const result = await service.discardIfUnused([MANAGED_URL]);

    expect(result.deleted).toEqual([MANAGED_URL]);
    expect(storageService.deleteObjectByUrlIfManaged).toHaveBeenCalledWith(MANAGED_URL);
  });

  it("não apaga URL ainda referenciada por produto ou destaque", async () => {
    const { storageService, referencesRepository, service } = createService();
    vi.mocked(referencesRepository.isUrlReferenced).mockResolvedValue(true);

    const result = await service.discardIfUnused([MANAGED_URL]);

    expect(result.deleted).toEqual([]);
    expect(result.skipped).toEqual([MANAGED_URL]);
    expect(storageService.deleteObjectByUrlIfManaged).not.toHaveBeenCalled();
  });

  it("ignora URL externa ao bucket gerenciado", async () => {
    const { storageService, referencesRepository, service } = createService();

    const result = await service.discardIfUnused([EXTERNAL_URL, EXTERNAL_URL]);

    expect(result.deleted).toEqual([]);
    expect(result.skipped).toEqual([EXTERNAL_URL]);
    expect(referencesRepository.isUrlReferenced).not.toHaveBeenCalled();
    expect(storageService.deleteObjectByUrlIfManaged).not.toHaveBeenCalled();
  });
});

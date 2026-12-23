import { Injectable, Logger } from "@nestjs/common";
import { getMeter, withSpan } from "../telemetry/telemetry.js";
import { extractManagedStorageKey, StorageService } from "./storage.service.js";
import { StorageReferencesRepository } from "./storage-references.repository.js";

export interface DiscardMediaResult {
  deleted: string[];
  skipped: string[];
}

const mediaCleanupCount = getMeter().createCounter("media.cleanup.count", {
  description: "Total de URLs avaliadas no descarte de mídia",
});

type MediaCleanupOutcome =
  | "deleted"
  | "skipped_unmanaged"
  | "skipped_referenced"
  | "skipped_not_deleted"
  | "error";

@Injectable()
export class MediaCleanupService {
  private readonly logger = new Logger(MediaCleanupService.name);

  constructor(
    private readonly storageService: StorageService,
    private readonly referencesRepository: StorageReferencesRepository,
  ) {}

  /**
   * Remove do bucket apenas URLs gerenciadas que não estão mais referenciadas
   * no banco. Operação idempotente e segura para rollback de uploads.
   */
  async discardIfUnused(urls: string[]): Promise<DiscardMediaResult> {
    return withSpan("media.service.discardIfUnused", { "media.operation": "discard" }, async () => {
      const deleted: string[] = [];
      const skipped: string[] = [];
      const uniqueUrls = [...new Set(urls)];

      const recordOutcome = (outcome: MediaCleanupOutcome) => {
        mediaCleanupCount.add(1, { operation: "discard", outcome });
      };

      for (const url of uniqueUrls) {
        if (!extractManagedStorageKey(url)) {
          skipped.push(url);
          recordOutcome("skipped_unmanaged");
          continue;
        }

        try {
          const referenced = await this.referencesRepository.isUrlReferenced(url);
          if (referenced) {
            skipped.push(url);
            recordOutcome("skipped_referenced");
            continue;
          }

          const removed = await this.storageService.deleteObjectByUrlIfManaged(url);
          if (removed) {
            deleted.push(url);
            recordOutcome("deleted");
          } else {
            skipped.push(url);
            recordOutcome("skipped_not_deleted");
          }
        } catch (error) {
          recordOutcome("error");
          this.logger.warn({ err: error }, "Falha ao descartar mídia não referenciada");
          skipped.push(url);
        }
      }

      this.logger.log(
        {
          evaluatedCount: uniqueUrls.length,
          deletedCount: deleted.length,
          skippedCount: skipped.length,
        },
        "Descarte de mídias avaliado",
      );

      return { deleted, skipped };
    });
  }
}

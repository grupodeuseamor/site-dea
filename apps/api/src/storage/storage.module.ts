import { Module } from "@nestjs/common";
import { MediaController } from "./media.controller.js";
import { MediaCleanupService } from "./media-cleanup.service.js";
import { StorageService } from "./storage.service.js";
import { StorageAdminController } from "./storage-admin.controller.js";
import { StorageReferencesRepository } from "./storage-references.repository.js";

@Module({
  controllers: [StorageAdminController, MediaController],
  providers: [StorageService, StorageReferencesRepository, MediaCleanupService],
  exports: [StorageService, MediaCleanupService],
})
export class StorageModule {}

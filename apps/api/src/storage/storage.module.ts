import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { MediaController } from "./media.controller.js";
import { MediaCleanupService } from "./media-cleanup.service.js";
import { StorageService } from "./storage.service.js";
import { StorageAdminController } from "./storage-admin.controller.js";
import { StorageReferencesRepository } from "./storage-references.repository.js";

@Module({
  imports: [AuthModule],
  controllers: [StorageAdminController, MediaController],
  providers: [StorageService, StorageReferencesRepository, MediaCleanupService],
  exports: [StorageService, MediaCleanupService],
})
export class StorageModule {}

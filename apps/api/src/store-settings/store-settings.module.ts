import { Module } from "@nestjs/common";
import { ProductsModule } from "../products/products.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { StoreSettingsController } from "./store-settings.controller.js";
import { StoreSettingsRepository } from "./store-settings.repository.js";
import { StoreSettingsService } from "./store-settings.service.js";
import { StoreSettingsAdminController } from "./store-settings-admin.controller.js";

@Module({
  imports: [ProductsModule, StorageModule],
  controllers: [StoreSettingsController, StoreSettingsAdminController],
  providers: [StoreSettingsRepository, StoreSettingsService],
})
export class StoreSettingsModule {}

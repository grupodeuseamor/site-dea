import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { ProductsModule } from "../products/products.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { StoreSettingsController } from "./store-settings.controller.js";
import { StoreSettingsRepository } from "./store-settings.repository.js";
import { StoreSettingsService } from "./store-settings.service.js";
import { StoreSettingsAdminController } from "./store-settings-admin.controller.js";

@Module({
  imports: [AuthModule, ProductsModule, StorageModule],
  controllers: [StoreSettingsController, StoreSettingsAdminController],
  providers: [StoreSettingsRepository, StoreSettingsService],
})
export class StoreSettingsModule {}

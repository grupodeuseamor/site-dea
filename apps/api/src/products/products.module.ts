import { Module } from "@nestjs/common";
import { StorageModule } from "../storage/storage.module.js";
import { TagsModule } from "../tags/tags.module.js";
import { ProductsController } from "./products.controller.js";
import { ProductsRepository } from "./products.repository.js";
import { ProductsService } from "./products.service.js";
import { ProductsAdminController } from "./products-admin.controller.js";

@Module({
  imports: [TagsModule, StorageModule],
  controllers: [ProductsController, ProductsAdminController],
  providers: [ProductsRepository, ProductsService],
  exports: [ProductsRepository, ProductsService],
})
export class ProductsModule {}

import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { TagsModule } from "../tags/tags.module.js";
import { ProductsController } from "./products.controller.js";
import { ProductsRepository } from "./products.repository.js";
import { ProductsService } from "./products.service.js";
import { ProductsAdminController } from "./products-admin.controller.js";

@Module({
  imports: [AuthModule, TagsModule, StorageModule],
  controllers: [ProductsController, ProductsAdminController],
  providers: [ProductsRepository, ProductsService],
  exports: [ProductsRepository, ProductsService],
})
export class ProductsModule {}

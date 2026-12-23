import { Module } from "@nestjs/common";
import { TagsController } from "./tags.controller.js";
import { TagsRepository } from "./tags.repository.js";
import { TagsService } from "./tags.service.js";
import { TagsAdminController } from "./tags-admin.controller.js";

@Module({
  controllers: [TagsController, TagsAdminController],
  providers: [TagsRepository, TagsService],
  exports: [TagsRepository, TagsService],
})
export class TagsModule {}

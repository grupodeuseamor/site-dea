import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { TagsController } from "./tags.controller.js";
import { TagsRepository } from "./tags.repository.js";
import { TagsService } from "./tags.service.js";
import { TagsAdminController } from "./tags-admin.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [TagsController, TagsAdminController],
  providers: [TagsRepository, TagsService],
  exports: [TagsRepository, TagsService],
})
export class TagsModule {}

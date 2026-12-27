import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { WishlistController } from "./wishlist.controller.js";
import { WishlistRepository } from "./wishlist.repository.js";
import { WishlistService } from "./wishlist.service.js";
import { WishlistAdminController } from "./wishlist-admin.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [WishlistController, WishlistAdminController],
  providers: [WishlistRepository, WishlistService],
})
export class WishlistModule {}

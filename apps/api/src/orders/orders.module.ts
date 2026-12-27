import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersRepository } from "./orders.repository.js";
import { OrdersService } from "./orders.service.js";
import { OrdersAdminController } from "./orders-admin.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [OrdersController, OrdersAdminController],
  providers: [OrdersRepository, OrdersService],
})
export class OrdersModule {}

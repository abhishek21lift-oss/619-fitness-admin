import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";
import { StoreService } from "./store.service.js";
import { StoresController } from "./stores.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [StoresController, OrdersController],
  providers: [StoreService, OrdersService]
})
export class StoreModule {}

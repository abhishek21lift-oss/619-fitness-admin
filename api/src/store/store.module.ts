import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { StoreService } from "./store.service.js";
import { StoresController } from "./stores.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [StoresController],
  providers: [StoreService]
})
export class StoreModule {}

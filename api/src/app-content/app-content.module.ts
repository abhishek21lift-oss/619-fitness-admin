import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AppContentController } from "./app-content.controller.js";
import { AppContentService } from "./app-content.service.js";

@Module({
  imports: [AuthModule],
  controllers: [AppContentController],
  providers: [AppContentService]
})
export class AppContentModule {}

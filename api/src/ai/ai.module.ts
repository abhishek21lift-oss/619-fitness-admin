import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { AiController } from "./ai.controller.js";
import { AiQuotaService } from "./ai.quota.js";
import { AiService } from "./ai.service.js";

@Module({
  imports: [AuthModule],
  controllers: [AiController],
  providers: [AiService, AiQuotaService]
})
export class AiModule {}

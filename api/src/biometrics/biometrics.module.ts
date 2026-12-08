import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BiometricsController } from "./biometrics.controller.js";
import { BiometricsService } from "./biometrics.service.js";
import { IclockController } from "./iclock.controller.js";
import { IclockService } from "./iclock.service.js";

@Module({
  imports: [AuthModule],
  controllers: [BiometricsController, IclockController],
  providers: [BiometricsService, IclockService]
})
export class BiometricsModule {}

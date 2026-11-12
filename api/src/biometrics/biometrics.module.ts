import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BiometricsController } from "./biometrics.controller.js";
import { BiometricsService } from "./biometrics.service.js";

@Module({
  imports: [AuthModule],
  controllers: [BiometricsController],
  providers: [BiometricsService]
})
export class BiometricsModule {}

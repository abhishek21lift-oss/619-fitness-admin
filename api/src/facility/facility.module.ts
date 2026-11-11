import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { FacilityController } from "./facility.controller.js";
import { FacilityService } from "./facility.service.js";

@Module({
  imports: [AuthModule],
  controllers: [FacilityController],
  providers: [FacilityService]
})
export class FacilityModule {}

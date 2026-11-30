import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { JobsModule } from "../jobs/jobs.module.js";
import { SettingsController } from "./settings.controller.js";
import { SettingsService } from "./settings.service.js";

@Module({
  imports: [AuthModule, JobsModule],
  controllers: [SettingsController],
  providers: [SettingsService]
})
export class SettingsModule {}

import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BillingSettingsController } from "./billing-settings.controller.js";
import { BillingSettingsService } from "./billing-settings.service.js";
import { CatalogController } from "./catalog.controller.js";
import { CatalogService } from "./catalog.service.js";
import { NumberingService } from "./numbering.service.js";

@Module({
  imports: [AuthModule],
  controllers: [CatalogController, BillingSettingsController],
  providers: [CatalogService, BillingSettingsService, NumberingService],
  exports: [CatalogService, BillingSettingsService, NumberingService]
})
export class BillingModule {}

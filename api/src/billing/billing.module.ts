import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BillingSettingsController } from "./billing-settings.controller.js";
import { BillingSettingsService } from "./billing-settings.service.js";
import { BillingService } from "./billing.service.js";
import { CatalogController } from "./catalog.controller.js";
import { CatalogService } from "./catalog.service.js";
import { NumberingService } from "./numbering.service.js";
import { PaymentsController } from "./payments.controller.js";
import { BillingLedgerController, ReceiptsController } from "./receipts.controller.js";
import { SubscriptionsController } from "./subscriptions.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [
    CatalogController,
    BillingSettingsController,
    SubscriptionsController,
    PaymentsController,
    ReceiptsController,
    BillingLedgerController
  ],
  providers: [CatalogService, BillingSettingsService, NumberingService, BillingService],
  exports: [CatalogService, BillingSettingsService, NumberingService, BillingService]
})
export class BillingModule {}

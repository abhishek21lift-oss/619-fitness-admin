import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BillingModule } from "../billing/billing.module.js";
import { GatewayWebhooksController } from "./gateway-webhooks.controller.js";
import { GatewayWebhooksService } from "./gateway-webhooks.service.js";
import { MandatesService } from "./mandates.service.js";
import { PaymentOrdersService } from "./payment-orders.service.js";
import { GatewayPaymentsController } from "./payments.controller.js";

@Module({
  imports: [AuthModule, BillingModule],
  controllers: [GatewayPaymentsController, GatewayWebhooksController],
  providers: [PaymentOrdersService, GatewayWebhooksService, MandatesService],
  exports: [GatewayWebhooksService]
})
export class PaymentsModule {}

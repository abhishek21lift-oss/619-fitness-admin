import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { BillingModule } from "../billing/billing.module.js";
import { PaymentOrdersService } from "./payment-orders.service.js";
import { GatewayPaymentsController } from "./payments.controller.js";

@Module({
  imports: [AuthModule, BillingModule],
  controllers: [GatewayPaymentsController],
  providers: [PaymentOrdersService]
})
export class PaymentsModule {}

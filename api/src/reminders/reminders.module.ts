import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module.js";
import { RemindersService } from "./reminders.service.js";

@Module({
  imports: [BillingModule],
  providers: [RemindersService],
  exports: [RemindersService]
})
export class RemindersModule {}

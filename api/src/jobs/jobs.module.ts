import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module.js";
import { RemindersModule } from "../reminders/reminders.module.js";
import { JobsService } from "./jobs.service.js";

@Module({
  imports: [RemindersModule, PaymentsModule],
  providers: [JobsService],
  exports: [JobsService]
})
export class JobsModule {}

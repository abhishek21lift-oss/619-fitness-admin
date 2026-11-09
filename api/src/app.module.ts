import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { DbModule } from "./db/db.module.js";
import { EnquiriesModule } from "./enquiries/enquiries.module.js";
import { HealthModule } from "./health/health.module.js";
import { MembersModule } from "./members/members.module.js";

@Module({
  imports: [
    DbModule,
    HealthModule,
    AuthModule,
    MembersModule,
    BillingModule,
    DashboardModule,
    EnquiriesModule
  ]
})
export class AppModule {}

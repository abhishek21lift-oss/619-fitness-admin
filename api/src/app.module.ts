import { Module } from "@nestjs/common";
import { AiModule } from "./ai/ai.module.js";
import { AppContentModule } from "./app-content/app-content.module.js";
import { AppointmentsModule } from "./appointments/appointments.module.js";
import { AttendanceModule } from "./attendance/attendance.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { BranchesModule } from "./branches/branches.module.js";
import { ClassesModule } from "./classes/classes.module.js";
import { CommunityModule } from "./community/community.module.js";
import { DashboardModule } from "./dashboard/dashboard.module.js";
import { DbModule } from "./db/db.module.js";
import { EnquiriesModule } from "./enquiries/enquiries.module.js";
import { ExpensesModule } from "./expenses/expenses.module.js";
import { FeedbackModule } from "./feedback/feedback.module.js";
import { FacilityModule } from "./facility/facility.module.js";
import { HealthModule } from "./health/health.module.js";
import { JobsModule } from "./jobs/jobs.module.js";
import { MembersModule } from "./members/members.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { PayrollModule } from "./payroll/payroll.module.js";
import { PaymentsModule } from "./payments/payments.module.js";
import { ProgramsModule } from "./programs/programs.module.js";
import { RealtimeModule } from "./realtime/realtime.module.js";
import { RemindersModule } from "./reminders/reminders.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { SettingsModule } from "./settings/settings.module.js";
import { StaffModule } from "./staff/staff.module.js";
import { StoreModule } from "./store/store.module.js";
import { BiometricsModule } from "./biometrics/biometrics.module.js";
import { MessagingModule } from "./messaging/messaging.module.js";
import { TrainerContentModule } from "./trainer-content/trainer-content.module.js";
import { VendorsModule } from "./vendors/vendors.module.js";
import { WalletModule } from "./wallet/wallet.module.js";

@Module({
  imports: [
    DbModule,
    HealthModule,
    AuthModule,
    RealtimeModule,
    BranchesModule,
    MembersModule,
    BillingModule,
    RemindersModule,
    JobsModule,
    DashboardModule,
    EnquiriesModule,
    ExpensesModule,
    AttendanceModule,
    StaffModule,
    AppointmentsModule,
    ClassesModule,
    CommunityModule,
    ProgramsModule,
    ReportsModule,
    SettingsModule,
    NotificationsModule,
    PayrollModule,
    PaymentsModule,
    FacilityModule,
    AppContentModule,
    TrainerContentModule,
    VendorsModule,
    StoreModule,
    BiometricsModule,
    MessagingModule,
    WalletModule,
    FeedbackModule,
    AiModule
  ]
})
export class AppModule {}

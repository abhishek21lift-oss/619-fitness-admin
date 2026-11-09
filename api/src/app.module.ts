import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.js";
import { DbModule } from "./db/db.module.js";
import { HealthModule } from "./health/health.module.js";
import { MembersModule } from "./members/members.module.js";

@Module({
  imports: [DbModule, HealthModule, AuthModule, MembersModule]
})
export class AppModule {}

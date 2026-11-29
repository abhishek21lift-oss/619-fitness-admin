import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { JobsModule } from "../jobs/jobs.module.js";
import { BranchesController } from "./branches.controller.js";
import { BranchesService } from "./branches.service.js";

@Module({
  imports: [AuthModule, JobsModule],
  controllers: [BranchesController],
  providers: [BranchesService]
})
export class BranchesModule {}

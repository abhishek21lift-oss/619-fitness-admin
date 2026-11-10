import { Module } from "@nestjs/common";
import { AttendanceModule } from "../attendance/attendance.module.js";
import { AuthModule } from "../auth/auth.module.js";
import {
  BatchesController,
  BookingsController,
  ClassSessionsController
} from "./classes.controller.js";
import { ClassesService } from "./classes.service.js";

@Module({
  imports: [AuthModule, AttendanceModule],
  controllers: [BatchesController, ClassSessionsController, BookingsController],
  providers: [ClassesService]
})
export class ClassesModule {}

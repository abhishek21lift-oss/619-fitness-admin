import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  checkInSchema,
  leaderboardQuerySchema,
  markStaffAttendanceSchema,
  staffMonthQuerySchema,
  trafficQuerySchema,
  type CheckInInput,
  type LeaderboardQuery,
  type MarkStaffAttendanceInput,
  type StaffMonthQuery,
  type TrafficQuery
} from "./attendance.schemas.js";
import { AttendanceService } from "./attendance.service.js";

@Controller("attendance")
@UseGuards(SessionGuard, PermissionGuard)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get("traffic")
  @RequirePermission("attendance:read")
  traffic(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(trafficQuerySchema)) query: TrafficQuery
  ) {
    return this.attendance.traffic(req.user!, query);
  }

  @Get("leaderboard")
  @RequirePermission("attendance:read")
  leaderboard(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(leaderboardQuerySchema)) query: LeaderboardQuery
  ) {
    return this.attendance.leaderboard(req.user!, query);
  }

  @Get("staff")
  @RequirePermission("attendance:read")
  staffAttendance(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(staffMonthQuerySchema)) query: StaffMonthQuery
  ) {
    return this.attendance.staffAttendance(req.user!, query);
  }

  @Post("staff/mark")
  @RequirePermission("attendance:write")
  @UseGuards(CsrfGuard)
  markStaff(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(markStaffAttendanceSchema)) body: MarkStaffAttendanceInput
  ) {
    return this.attendance.markStaffAttendance(req.user!, body);
  }

  @Get("members/:clientId")
  @RequirePermission("attendance:read")
  memberAttendance(
    @Req() req: SessionRequest,
    @Param("clientId", ParseIntPipe) clientId: number
  ) {
    return this.attendance.memberAttendance(req.user!, clientId);
  }

  @Post("check-in")
  @RequirePermission("attendance:write")
  @UseGuards(CsrfGuard)
  checkIn(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(checkInSchema)) body: CheckInInput
  ) {
    return this.attendance.checkIn(req.user!, body);
  }

  @Post(":id/check-out")
  @RequirePermission("attendance:write")
  @UseGuards(CsrfGuard)
  checkOut(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.attendance.checkOut(req.user!, id);
  }
}

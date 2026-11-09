import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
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
  createLeaveSchema,
  createStaffSchema,
  decideLeaveSchema,
  listStaffQuerySchema,
  saveTargetsSchema,
  targetsQuerySchema,
  updateAccessSchema,
  updateStaffSchema,
  type CreateLeaveInput,
  type CreateStaffInput,
  type DecideLeaveInput,
  type ListStaffQuery,
  type SaveTargetsInput,
  type UpdateAccessInput,
  type UpdateStaffInput
} from "./staff.schemas.js";
import { StaffService } from "./staff.service.js";

@Controller("staff")
@UseGuards(SessionGuard, PermissionGuard)
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get("access-control")
  @RequirePermission("staff:access")
  accessControl(@Req() req: SessionRequest) {
    return this.staff.accessControl(req.user!);
  }

  @Get("targets")
  @RequirePermission("staff:read")
  targets(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(targetsQuerySchema)) query: { period?: string }
  ) {
    return this.staff.targets(req.user!, query.period);
  }

  @Put("targets")
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  saveTargets(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(saveTargetsSchema)) body: SaveTargetsInput
  ) {
    return this.staff.saveTargets(req.user!, body);
  }

  @Get("leave-requests")
  @RequirePermission("staff:read")
  leaveRequests(@Req() req: SessionRequest) {
    return this.staff.leaveRequests(req.user!);
  }

  @Post("leave-requests")
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  createLeave(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createLeaveSchema)) body: CreateLeaveInput
  ) {
    return this.staff.createLeave(req.user!, body);
  }

  @Post("leave-requests/:id/status")
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  decideLeave(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(decideLeaveSchema)) body: DecideLeaveInput
  ) {
    return this.staff.decideLeave(req.user!, id, body);
  }

  @Get()
  @RequirePermission("staff:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listStaffQuerySchema)) query: ListStaffQuery
  ) {
    return this.staff.list(req.user!, query);
  }

  @Post()
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createStaffSchema)) body: CreateStaffInput
  ) {
    return this.staff.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateStaffSchema)) body: UpdateStaffInput
  ) {
    return this.staff.update(req.user!, id, body);
  }

  @Post(":id/toggle")
  @RequirePermission("staff:write")
  @UseGuards(CsrfGuard)
  toggle(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.staff.toggle(req.user!, id);
  }

  @Patch(":id/access")
  @RequirePermission("staff:access")
  @UseGuards(CsrfGuard)
  updateAccess(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateAccessSchema)) body: UpdateAccessInput
  ) {
    return this.staff.updateAccess(req.user!, id, body);
  }
}

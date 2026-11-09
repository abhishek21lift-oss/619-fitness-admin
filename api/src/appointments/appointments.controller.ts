import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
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
  appointmentStatusSchema,
  createAppointmentSchema,
  listAppointmentsQuerySchema,
  updateAppointmentSchema,
  type AppointmentStatusInput,
  type CreateAppointmentInput,
  type ListAppointmentsQuery,
  type UpdateAppointmentInput
} from "./appointments.schemas.js";
import { AppointmentsService } from "./appointments.service.js";

@Controller("appointments")
@UseGuards(SessionGuard, PermissionGuard)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get("lookups")
  @RequirePermission("appointments:read")
  lookups(@Req() req: SessionRequest) {
    return this.appointments.lookups(req.user!);
  }

  @Get()
  @RequirePermission("appointments:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listAppointmentsQuerySchema)) query: ListAppointmentsQuery
  ) {
    return this.appointments.list(req.user!, query);
  }

  @Post()
  @RequirePermission("appointments:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createAppointmentSchema)) body: CreateAppointmentInput
  ) {
    return this.appointments.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("appointments:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateAppointmentSchema)) body: UpdateAppointmentInput
  ) {
    return this.appointments.update(req.user!, id, body);
  }

  @Post(":id/status")
  @RequirePermission("appointments:write")
  @UseGuards(CsrfGuard)
  status(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(appointmentStatusSchema)) body: AppointmentStatusInput
  ) {
    return this.appointments.status(req.user!, id, body);
  }

  @Delete(":id")
  @RequirePermission("appointments:write")
  @UseGuards(CsrfGuard)
  remove(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.appointments.remove(req.user!, id);
  }
}

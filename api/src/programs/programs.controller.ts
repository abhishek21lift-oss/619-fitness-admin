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
  createProgramSchema,
  listProgramsQuerySchema,
  programAttendanceQuerySchema,
  programMembersSchema,
  updateProgramSchema,
  type CreateProgramInput,
  type ListProgramsQuery,
  type ProgramAttendanceQuery,
  type ProgramMembersInput,
  type UpdateProgramInput
} from "./programs.schemas.js";
import { ProgramsService } from "./programs.service.js";

@Controller("programs")
@UseGuards(SessionGuard, PermissionGuard)
export class ProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  @Get()
  @RequirePermission("classes:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listProgramsQuerySchema)) query: ListProgramsQuery
  ) {
    return this.programs.list(req.user!, query);
  }

  @Post()
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createProgramSchema)) body: CreateProgramInput
  ) {
    return this.programs.create(req.user!, body);
  }

  @Get("attendance")
  @RequirePermission("classes:read")
  attendance(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(programAttendanceQuerySchema)) query: ProgramAttendanceQuery
  ) {
    return this.programs.attendance(req.user!, query);
  }

  @Get(":id")
  @RequirePermission("classes:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.programs.get(req.user!, id);
  }

  @Patch(":id")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateProgramSchema)) body: UpdateProgramInput
  ) {
    return this.programs.update(req.user!, id, body);
  }

  @Post(":id/toggle")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  toggle(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.programs.toggle(req.user!, id);
  }

  @Get(":id/members")
  @RequirePermission("classes:read")
  members(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.programs.members(req.user!, id);
  }

  @Post(":id/members")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  addMembers(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(programMembersSchema)) body: ProgramMembersInput
  ) {
    return this.programs.addMembers(req.user!, id, body);
  }

  @Delete(":id/members/:clientId")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  removeMember(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("clientId", ParseIntPipe) clientId: number
  ) {
    return this.programs.removeMember(req.user!, id, clientId);
  }
}

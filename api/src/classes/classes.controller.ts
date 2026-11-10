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
  batchMembersSchema,
  createBatchSchema,
  createSessionSchema,
  listBatchesQuerySchema,
  listSessionsQuerySchema,
  sessionStatusSchema,
  updateBatchSchema,
  type BatchMembersInput,
  type CreateBatchInput,
  type CreateSessionInput,
  type ListBatchesQuery,
  type ListSessionsQuery,
  type SessionStatusInput,
  type UpdateBatchInput
} from "./classes.schemas.js";
import { ClassesService } from "./classes.service.js";

@Controller("batches")
@UseGuards(SessionGuard, PermissionGuard)
export class BatchesController {
  constructor(private readonly classes: ClassesService) {}

  @Get()
  @RequirePermission("classes:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listBatchesQuerySchema)) query: ListBatchesQuery
  ) {
    return this.classes.listBatches(req.user!, query);
  }

  @Post()
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createBatchSchema)) body: CreateBatchInput
  ) {
    return this.classes.createBatch(req.user!, body);
  }

  @Get(":id")
  @RequirePermission("classes:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.classes.getBatch(req.user!, id);
  }

  @Patch(":id")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateBatchSchema)) body: UpdateBatchInput
  ) {
    return this.classes.updateBatch(req.user!, id, body);
  }

  @Post(":id/toggle")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  toggle(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.classes.toggleBatch(req.user!, id);
  }

  @Get(":id/members")
  @RequirePermission("classes:read")
  members(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.classes.batchMembers(req.user!, id);
  }

  @Post(":id/members")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  addMembers(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(batchMembersSchema)) body: BatchMembersInput
  ) {
    return this.classes.addBatchMembers(req.user!, id, body);
  }

  @Delete(":id/members/:clientId")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  removeMember(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("clientId", ParseIntPipe) clientId: number
  ) {
    return this.classes.removeBatchMember(req.user!, id, clientId);
  }
}

@Controller("class-sessions")
@UseGuards(SessionGuard, PermissionGuard)
export class ClassSessionsController {
  constructor(private readonly classes: ClassesService) {}

  @Get()
  @RequirePermission("classes:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listSessionsQuerySchema)) query: ListSessionsQuery
  ) {
    return this.classes.listSessions(req.user!, query);
  }

  @Post()
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createSessionSchema)) body: CreateSessionInput
  ) {
    return this.classes.createSession(req.user!, body);
  }

  @Get(":id")
  @RequirePermission("classes:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.classes.getSession(req.user!, id);
  }

  @Post(":id/status")
  @RequirePermission("classes:write")
  @UseGuards(CsrfGuard)
  status(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(sessionStatusSchema)) body: SessionStatusInput
  ) {
    return this.classes.setSessionStatus(req.user!, id, body);
  }
}

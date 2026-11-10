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
  classFeedbackQuerySchema,
  createClassFeedbackSchema,
  createSessionFeedbackSchema,
  sessionFeedbackQuerySchema,
  sessionFeedbackStatusSchema,
  type ClassFeedbackQuery,
  type CreateClassFeedbackInput,
  type CreateSessionFeedbackInput,
  type SessionFeedbackQuery,
  type SessionFeedbackStatusInput
} from "./feedback.schemas.js";
import { FeedbackService } from "./feedback.service.js";

@Controller("class-feedback")
@UseGuards(SessionGuard, PermissionGuard)
export class ClassFeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  @RequirePermission("feedback:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(classFeedbackQuerySchema)) query: ClassFeedbackQuery
  ) {
    return this.feedback.listClassFeedback(req.user!, query);
  }

  @Post()
  @RequirePermission("feedback:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createClassFeedbackSchema)) body: CreateClassFeedbackInput
  ) {
    return this.feedback.createClassFeedback(req.user!, body);
  }
}

@Controller("session-feedback")
@UseGuards(SessionGuard, PermissionGuard)
export class SessionFeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  @RequirePermission("feedback:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(sessionFeedbackQuerySchema)) query: SessionFeedbackQuery
  ) {
    return this.feedback.listSessionFeedback(req.user!, query);
  }

  @Post()
  @RequirePermission("feedback:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createSessionFeedbackSchema)) body: CreateSessionFeedbackInput
  ) {
    return this.feedback.createSessionFeedback(req.user!, body);
  }

  @Post(":id/status")
  @RequirePermission("feedback:write")
  @UseGuards(CsrfGuard)
  status(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(sessionFeedbackStatusSchema)) body: SessionFeedbackStatusInput
  ) {
    return this.feedback.setSessionFeedbackStatus(req.user!, id, body);
  }
}

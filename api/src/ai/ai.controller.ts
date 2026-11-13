import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards
} from "@nestjs/common";
import type { Response } from "express";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  briefingSchema,
  draftMessageSchema,
  type BriefingInput,
  type DraftMessageInput
} from "./ai.schemas.js";
import { AiService } from "./ai.service.js";

@Controller("ai")
@UseGuards(SessionGuard, PermissionGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get("today")
  @RequirePermission("billing:read")
  today(@Req() req: SessionRequest) {
    return this.ai.today(req.user!);
  }

  @Post("briefing")
  @RequirePermission("billing:read")
  @UseGuards(CsrfGuard)
  briefing(
    @Req() req: SessionRequest,
    @Res() res: Response,
    @Body(new ZodValidationPipe(briefingSchema)) body: BriefingInput
  ) {
    return this.ai.briefing(req.user!, body, res);
  }

  @Post("draft-message")
  @RequirePermission("billing:read")
  @UseGuards(CsrfGuard)
  draft(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(draftMessageSchema)) body: DraftMessageInput
  ) {
    return this.ai.draftMessage(req.user!, body);
  }
}

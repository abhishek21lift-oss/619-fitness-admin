import { Body, Controller, Get, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { WhatsappService } from "./whatsapp.service.js";
import {
  whatsappHistoryQuerySchema,
  whatsappNumberSchema,
  whatsappResendSchema,
  whatsappSettingsSchema,
  whatsappTestSchema,
  type WhatsappHistoryQuery,
  type WhatsappNumberInput,
  type WhatsappResendInput,
  type WhatsappSettingsInput,
  type WhatsappTestInput
} from "./notifications.schemas.js";

@Controller("whatsapp")
@UseGuards(SessionGuard, PermissionGuard)
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get()
  @RequirePermission("notifications:read")
  get(@Req() req: SessionRequest) {
    return this.whatsapp.get(req.user!);
  }

  @Post("number")
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  saveNumber(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(whatsappNumberSchema)) body: WhatsappNumberInput
  ) {
    return this.whatsapp.saveNumber(req.user!, body.phone);
  }

  @Post("logout")
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  logout(@Req() req: SessionRequest) {
    return this.whatsapp.logout(req.user!);
  }

  @Post("test")
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  test(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(whatsappTestSchema)) body: WhatsappTestInput
  ) {
    return this.whatsapp.test(req.user!, body);
  }

  @Get("settings")
  @RequirePermission("notifications:read")
  getSettings(@Req() req: SessionRequest) {
    return this.whatsapp.getSettings(req.user!);
  }

  @Patch("settings")
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  updateSettings(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(whatsappSettingsSchema)) body: WhatsappSettingsInput
  ) {
    return this.whatsapp.updateSettings(req.user!, body);
  }

  @Get("history")
  @RequirePermission("notifications:read")
  history(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(whatsappHistoryQuerySchema)) query: WhatsappHistoryQuery
  ) {
    return this.whatsapp.history(req.user!, query);
  }

  @Post("history/resend")
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  resend(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(whatsappResendSchema)) body: WhatsappResendInput
  ) {
    return this.whatsapp.resend(req.user!, body);
  }
}

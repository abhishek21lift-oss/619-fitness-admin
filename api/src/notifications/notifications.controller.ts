import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { NotificationsService } from "./notifications.service.js";
import {
  notificationSchema,
  type NotificationInput
} from "./notifications.schemas.js";

@Controller("notifications")
@UseGuards(SessionGuard, PermissionGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @RequirePermission("notifications:read")
  list(@Req() req: SessionRequest) {
    return this.notifications.list(req.user!);
  }

  @Post()
  @RequirePermission("notifications:write")
  @UseGuards(CsrfGuard)
  queue(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(notificationSchema)) body: NotificationInput
  ) {
    return this.notifications.queue(req.user!, body);
  }
}

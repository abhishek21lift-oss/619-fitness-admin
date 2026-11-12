import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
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
}

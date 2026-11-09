import { Body, Controller, Get, Patch, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { billingSettingsSchema, type BillingSettingsInput } from "./billing.schemas.js";
import { BillingSettingsService } from "./billing-settings.service.js";

@Controller("billing")
@UseGuards(SessionGuard, PermissionGuard)
export class BillingSettingsController {
  constructor(private readonly settings: BillingSettingsService) {}

  @Get("settings")
  @RequirePermission("billing:read")
  get(@Req() req: SessionRequest) {
    return this.settings.get(req.user!);
  }

  @Patch("settings")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(billingSettingsSchema)) body: BillingSettingsInput
  ) {
    return this.settings.update(req.user!, body);
  }
}

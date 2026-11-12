import {
  Body,
  Controller,
  Get,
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
  emailSettingsSchema,
  emailTestSchema,
  smsBulkSchema,
  smsHistoryQuerySchema,
  smsRechargeSchema,
  smsSettingsSchema,
  type EmailSettingsInput,
  type EmailTestInput,
  type SmsBulkInput,
  type SmsHistoryQuery,
  type SmsRechargeInput,
  type SmsSettingsInput
} from "./messaging.schemas.js";
import { MessagingService } from "./messaging.service.js";

const settingsPipe = new ZodValidationPipe(smsSettingsSchema);
const rechargePipe = new ZodValidationPipe(smsRechargeSchema);
const bulkPipe = new ZodValidationPipe(smsBulkSchema);
const historyPipe = new ZodValidationPipe(smsHistoryQuerySchema);
const emailSettingsPipe = new ZodValidationPipe(emailSettingsSchema);
const emailTestPipe = new ZodValidationPipe(emailTestSchema);

@Controller("messaging")
@UseGuards(SessionGuard, PermissionGuard)
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get()
  @RequirePermission("sms:read")
  get(@Req() req: SessionRequest) {
    return this.messaging.get(req.user!);
  }

  @Patch("sms/settings")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  updateSmsSettings(
    @Req() req: SessionRequest,
    @Body(settingsPipe) body: SmsSettingsInput
  ) {
    return this.messaging.updateSmsSettings(req.user!, body);
  }

  @Post("sms/recharges")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  recharge(@Req() req: SessionRequest, @Body(rechargePipe) body: SmsRechargeInput) {
    return this.messaging.recharge(req.user!, body);
  }

  @Post("sms/bulk")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  bulk(@Req() req: SessionRequest, @Body(bulkPipe) body: SmsBulkInput) {
    return this.messaging.bulk(req.user!, body);
  }

  @Get("sms/history")
  @RequirePermission("sms:read")
  history(@Req() req: SessionRequest, @Query(historyPipe) query: SmsHistoryQuery) {
    return this.messaging.smsHistory(req.user!, query);
  }

  @Patch("email/settings")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  updateEmailSettings(
    @Req() req: SessionRequest,
    @Body(emailSettingsPipe) body: EmailSettingsInput
  ) {
    return this.messaging.updateEmailSettings(req.user!, body);
  }

  @Post("email/test")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  sendTestEmail(@Req() req: SessionRequest, @Body(emailTestPipe) body: EmailTestInput) {
    return this.messaging.sendTestEmail(req.user!, body);
  }

  @Get("email/history")
  @RequirePermission("sms:read")
  emailHistory(@Req() req: SessionRequest) {
    return this.messaging.emailHistory(req.user!);
  }
}

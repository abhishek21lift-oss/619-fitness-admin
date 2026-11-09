import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  duesQuerySchema,
  writeOffSchema,
  type DuesQuery,
  type WriteOffInput
} from "./billing.schemas.js";
import { BillingService } from "./billing.service.js";

@Controller("receipts")
@UseGuards(SessionGuard, PermissionGuard)
export class ReceiptsController {
  constructor(private readonly billing: BillingService) {}

  @Get(":id")
  @RequirePermission("billing:read")
  receipt(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.billing.receipt(req.user!, id);
  }
}

@Controller("billing")
@UseGuards(SessionGuard, PermissionGuard)
export class BillingLedgerController {
  constructor(private readonly billing: BillingService) {}

  @Get("dues")
  @RequirePermission("billing:read")
  dues(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(duesQuerySchema)) query: DuesQuery
  ) {
    return this.billing.dues(req.user!, query);
  }

  @Post("write-offs")
  @RequirePermission("payments:write-off")
  @UseGuards(CsrfGuard)
  writeOff(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(writeOffSchema)) body: WriteOffInput
  ) {
    return this.billing.writeOff(req.user!, body);
  }
}

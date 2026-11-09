import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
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
  editPaymentSchema,
  listPaymentsQuerySchema,
  type EditPaymentInput,
  type ListPaymentsQuery
} from "./billing.schemas.js";
import { BillingService } from "./billing.service.js";

@Controller("payments")
@UseGuards(SessionGuard, PermissionGuard)
export class PaymentsController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @RequirePermission("billing:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listPaymentsQuerySchema)) query: ListPaymentsQuery
  ) {
    return this.billing.listPayments(req.user!, query);
  }

  @Patch(":id")
  @RequirePermission("payments:edit")
  @UseGuards(CsrfGuard)
  edit(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(editPaymentSchema)) body: EditPaymentInput
  ) {
    return this.billing.editPayment(req.user!, id, body);
  }
}

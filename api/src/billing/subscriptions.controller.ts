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
  cancelInputSchema,
  changePlanInputSchema,
  extendInputSchema,
  freezeInputSchema,
  listSubscriptionsQuerySchema,
  paymentInputSchema,
  renewInputSchema,
  saleInputSchema,
  transferInputSchema,
  type CancelInput,
  type ChangePlanInput,
  type ExtendInput,
  type FreezeInput,
  type ListSubscriptionsQuery,
  type PaymentInput,
  type RenewInput,
  type SaleInput,
  type TransferInput
} from "./billing.schemas.js";
import { BillingService } from "./billing.service.js";

@Controller("subscriptions")
@UseGuards(SessionGuard, PermissionGuard)
export class SubscriptionsController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @RequirePermission("billing:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listSubscriptionsQuerySchema)) query: ListSubscriptionsQuery
  ) {
    return this.billing.listSubscriptions(req.user!, query);
  }

  @Post()
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  sell(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(saleInputSchema)) body: SaleInput
  ) {
    return this.billing.sell(req.user!, body);
  }

  @Post(":id/payments")
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  addPayment(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(paymentInputSchema)) body: PaymentInput
  ) {
    return this.billing.addPayment(req.user!, id, body);
  }

  @Post(":id/renew")
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  renew(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(renewInputSchema)) body: RenewInput
  ) {
    return this.billing.renew(req.user!, id, body);
  }

  @Post(":id/freeze")
  @RequirePermission("billing:adjust")
  @UseGuards(CsrfGuard)
  freeze(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(freezeInputSchema)) body: FreezeInput
  ) {
    return this.billing.freeze(req.user!, id, body);
  }

  @Post(":id/extend")
  @RequirePermission("billing:adjust")
  @UseGuards(CsrfGuard)
  extend(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(extendInputSchema)) body: ExtendInput
  ) {
    return this.billing.extend(req.user!, id, body);
  }

  @Post(":id/cancel")
  @RequirePermission("billing:adjust")
  @UseGuards(CsrfGuard)
  cancel(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(cancelInputSchema)) body: CancelInput
  ) {
    return this.billing.cancel(req.user!, id, body);
  }

  @Post(":id/transfer")
  @RequirePermission("billing:adjust")
  @UseGuards(CsrfGuard)
  transfer(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(transferInputSchema)) body: TransferInput
  ) {
    return this.billing.transfer(req.user!, id, body);
  }

  @Post(":id/change-plan")
  @RequirePermission("billing:adjust")
  @UseGuards(CsrfGuard)
  changePlan(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(changePlanInputSchema)) body: ChangePlanInput
  ) {
    return this.billing.changePlan(req.user!, id, body);
  }
}

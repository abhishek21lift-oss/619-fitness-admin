import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { PaymentOrdersService } from "./payment-orders.service.js";
import { createOrderSchema, type CreateOrderInput } from "./payments.schemas.js";

@Controller("payments")
@UseGuards(SessionGuard, PermissionGuard)
export class GatewayPaymentsController {
  constructor(private readonly orders: PaymentOrdersService) {}

  @Post("orders")
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createOrderSchema)) body: CreateOrderInput
  ) {
    return this.orders.create(req.user!, body);
  }

  @Get("orders/:id")
  @RequirePermission("billing:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.orders.get(req.user!, id);
  }
}

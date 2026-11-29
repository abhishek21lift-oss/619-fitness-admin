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
import { GatewayWebhooksService } from "./gateway-webhooks.service.js";
import { MandatesService } from "./mandates.service.js";
import { PaymentOrdersService } from "./payment-orders.service.js";
import {
  createMandateSchema,
  createOrderSchema,
  listMandatesQuerySchema,
  mockPaySchema,
  type CreateMandateInput,
  type CreateOrderInput,
  type ListMandatesQuery,
  type MockPayInput
} from "./payments.schemas.js";

@Controller("payments")
@UseGuards(SessionGuard, PermissionGuard)
export class GatewayPaymentsController {
  constructor(
    private readonly orders: PaymentOrdersService,
    private readonly webhooks: GatewayWebhooksService,
    private readonly mandates: MandatesService
  ) {}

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

  @Post("orders/:id/mock-pay")
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  mockPay(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(mockPaySchema)) body: MockPayInput
  ) {
    return this.webhooks.processMock(req.user!, id, body.outcome);
  }

  @Post("mandates")
  @RequirePermission("billing:sell")
  @UseGuards(CsrfGuard)
  createMandate(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(createMandateSchema)) body: CreateMandateInput
  ) {
    return this.mandates.create(req.user!, body);
  }

  @Get("mandates")
  @RequirePermission("billing:read")
  listMandates(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(listMandatesQuerySchema)) query: ListMandatesQuery
  ) {
    return this.mandates.list(req.user!, query.clientId);
  }
}

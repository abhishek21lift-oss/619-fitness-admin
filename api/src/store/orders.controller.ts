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
  orderQuerySchema,
  orderUpdateSchema,
  type OrderQuery,
  type OrderUpdateInput
} from "./order.schemas.js";
import { OrdersService } from "./orders.service.js";

@Controller("orders")
@UseGuards(SessionGuard, PermissionGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermission("store:read")
  list(@Req() req: SessionRequest, @Query(new ZodValidationPipe(orderQuerySchema)) query: OrderQuery) {
    return this.orders.list(req.user!, query);
  }

  @Get(":id")
  @RequirePermission("store:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.orders.get(req.user!, id);
  }

  @Patch(":id")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(orderUpdateSchema)) body: OrderUpdateInput
  ) {
    return this.orders.update(req.user!, id, body);
  }
}

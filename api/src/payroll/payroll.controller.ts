import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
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
  payrollGenerateSchema,
  payrollQuerySchema,
  payrollUpdateSchema,
  type PayrollGenerateInput,
  type PayrollQuery,
  type PayrollUpdateInput
} from "./payroll.schemas.js";
import { PayrollService } from "./payroll.service.js";

const listPipe = new ZodValidationPipe(payrollQuerySchema);

@Controller("payroll")
@UseGuards(SessionGuard, PermissionGuard)
export class PayrollController {
  constructor(private readonly payroll: PayrollService) {}

  @Get()
  @RequirePermission("payroll:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: PayrollQuery) {
    return this.payroll.list(req.user!, query);
  }

  @Post("generate")
  @RequirePermission("payroll:write")
  @UseGuards(CsrfGuard)
  @HttpCode(200)
  generate(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(payrollGenerateSchema)) body: PayrollGenerateInput
  ) {
    return this.payroll.generate(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("payroll:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(payrollUpdateSchema)) body: PayrollUpdateInput
  ) {
    return this.payroll.update(req.user!, id, body);
  }

  @Post(":id/pay")
  @RequirePermission("payroll:write")
  @UseGuards(CsrfGuard)
  @HttpCode(200)
  pay(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.payroll.pay(req.user!, id);
  }
}

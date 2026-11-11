import {
  Body,
  Controller,
  Delete,
  Get,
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
  expenseCreateSchema,
  expenseQuerySchema,
  expenseUpdateSchema,
  type ExpenseCreateInput,
  type ExpenseQuery,
  type ExpenseUpdateInput
} from "./expenses.schemas.js";
import { ExpensesService } from "./expenses.service.js";

const listPipe = new ZodValidationPipe(expenseQuerySchema);

@Controller("expenses")
@UseGuards(SessionGuard, PermissionGuard)
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @RequirePermission("expenses:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: ExpenseQuery) {
    return this.expenses.list(req.user!, query);
  }

  @Post()
  @RequirePermission("expenses:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(expenseCreateSchema)) body: ExpenseCreateInput
  ) {
    return this.expenses.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("expenses:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(expenseUpdateSchema)) body: ExpenseUpdateInput
  ) {
    return this.expenses.update(req.user!, id, body);
  }

  @Delete(":id")
  @RequirePermission("expenses:write")
  @UseGuards(CsrfGuard)
  remove(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.expenses.remove(req.user!, id);
  }
}

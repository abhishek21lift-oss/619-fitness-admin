import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  walletActivityCreateSchema,
  walletActivityUpdateSchema,
  walletCategoryCreateSchema,
  walletCategoryUpdateSchema,
  walletRegisterQuerySchema,
  walletTransactionCreateSchema,
  walletTransactionQuerySchema,
  type WalletActivityCreateInput,
  type WalletActivityUpdateInput,
  type WalletCategoryCreateInput,
  type WalletCategoryUpdateInput,
  type WalletRegisterQuery,
  type WalletTransactionCreateInput,
  type WalletTransactionQuery
} from "./wallet.schemas.js";
import { WalletService } from "./wallet.service.js";

const transactionQueryPipe = new ZodValidationPipe(walletTransactionQuerySchema);
const registerQueryPipe = new ZodValidationPipe(walletRegisterQuerySchema);

@Controller("wallet")
@UseGuards(SessionGuard, PermissionGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get("categories")
  @RequirePermission("wallet:read")
  listCategories(@Req() req: SessionRequest) {
    return this.wallet.listCategories(req.user!);
  }

  @Post("categories")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  createCategory(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(walletCategoryCreateSchema)) body: WalletCategoryCreateInput
  ) {
    return this.wallet.createCategory(req.user!, body);
  }

  @Patch("categories/:id")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  updateCategory(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(walletCategoryUpdateSchema)) body: WalletCategoryUpdateInput
  ) {
    return this.wallet.updateCategory(req.user!, id, body);
  }

  @Delete("categories/:id")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  removeCategory(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.wallet.removeCategory(req.user!, id);
  }

  @Get("activities")
  @RequirePermission("wallet:read")
  listActivities(@Req() req: SessionRequest) {
    return this.wallet.listActivities(req.user!);
  }

  @Post("activities")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  createActivity(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(walletActivityCreateSchema)) body: WalletActivityCreateInput
  ) {
    return this.wallet.createActivity(req.user!, body);
  }

  @Patch("activities/:id")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  updateActivity(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(walletActivityUpdateSchema)) body: WalletActivityUpdateInput
  ) {
    return this.wallet.updateActivity(req.user!, id, body);
  }

  @Delete("activities/:id")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  removeActivity(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.wallet.removeActivity(req.user!, id);
  }

  @Get("transactions")
  @RequirePermission("wallet:read")
  listTransactions(@Req() req: SessionRequest, @Query(transactionQueryPipe) query: WalletTransactionQuery) {
    return this.wallet.listTransactions(req.user!, query);
  }

  @Post("transactions")
  @RequirePermission("wallet:write")
  @UseGuards(CsrfGuard)
  createTransaction(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(walletTransactionCreateSchema)) body: WalletTransactionCreateInput
  ) {
    return this.wallet.createTransaction(req.user!, body);
  }

  @Get("register")
  @RequirePermission("wallet:read")
  register(@Req() req: SessionRequest, @Query(registerQueryPipe) query: WalletRegisterQuery) {
    return this.wallet.register(req.user!, query.clientId);
  }
}

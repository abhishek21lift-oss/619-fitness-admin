import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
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
import {
  comboInputSchema,
  couponInputSchema,
  couponPreviewSchema,
  planInputSchema,
  serviceInputSchema,
  type ComboInput,
  type CouponInput,
  type PlanInput,
  type ServiceInput
} from "./billing.schemas.js";
import { CatalogService } from "./catalog.service.js";

@Controller()
@UseGuards(SessionGuard, PermissionGuard)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("plans")
  @RequirePermission("billing:read")
  listPlans(@Req() req: SessionRequest) {
    return this.catalog.listPlans(req.user!);
  }

  @Post("plans")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async createPlan(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(planInputSchema)) body: PlanInput
  ) {
    return { plan: await this.catalog.createPlan(req.user!, body) };
  }

  @Patch("plans/:id")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async updatePlan(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(planInputSchema)) body: PlanInput
  ) {
    return { plan: await this.catalog.updatePlan(req.user!, id, body) };
  }

  @Post("plans/:id/toggle")
  @HttpCode(200)
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async togglePlan(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return { plan: await this.catalog.togglePlan(req.user!, id) };
  }

  @Get("services")
  @RequirePermission("billing:read")
  listServices(@Req() req: SessionRequest) {
    return this.catalog.listServices(req.user!);
  }

  @Post("services")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async createService(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(serviceInputSchema)) body: ServiceInput
  ) {
    return { service: await this.catalog.createService(req.user!, body) };
  }

  @Patch("services/:id")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async updateService(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(serviceInputSchema)) body: ServiceInput
  ) {
    return { service: await this.catalog.updateService(req.user!, id, body) };
  }

  @Post("services/:id/toggle")
  @HttpCode(200)
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async toggleService(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return { service: await this.catalog.toggleService(req.user!, id) };
  }

  @Get("coupons")
  @RequirePermission("billing:read")
  listCoupons(@Req() req: SessionRequest) {
    return this.catalog.listCoupons(req.user!);
  }

  @Post("coupons")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async createCoupon(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(couponInputSchema)) body: CouponInput
  ) {
    return { coupon: await this.catalog.createCoupon(req.user!, body) };
  }

  @Post("coupons/preview")
  @HttpCode(200)
  @RequirePermission("billing:read")
  previewCoupon(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(couponPreviewSchema)) body: { code: string; billPaise: number }
  ) {
    return this.catalog.previewCoupon(req.user!, body.code, body.billPaise);
  }

  @Patch("coupons/:id")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async updateCoupon(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(couponInputSchema)) body: CouponInput
  ) {
    return { coupon: await this.catalog.updateCoupon(req.user!, id, body) };
  }

  @Post("coupons/:id/toggle")
  @HttpCode(200)
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async toggleCoupon(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return { coupon: await this.catalog.toggleCoupon(req.user!, id) };
  }

  @Get("combos")
  @RequirePermission("billing:read")
  listCombos(@Req() req: SessionRequest) {
    return this.catalog.listCombos(req.user!);
  }

  @Post("combos")
  @RequirePermission("settings:write")
  @UseGuards(CsrfGuard)
  async createCombo(
    @Req() req: SessionRequest,
    @Body(new ZodValidationPipe(comboInputSchema)) body: ComboInput
  ) {
    return { combo: await this.catalog.createCombo(req.user!, body) };
  }
}

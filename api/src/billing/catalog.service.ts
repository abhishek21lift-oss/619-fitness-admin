import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, isoDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  serializeCombo,
  serializeCoupon,
  serializePlan,
  serializeService
} from "./billing.serializer.js";
import type {
  ComboInput,
  CouponInput,
  PlanInput,
  ServiceInput
} from "./billing.schemas.js";

const planInclude = {
  trainers: { select: { userId: true } },
  _count: { select: { subscriptions: true } }
} satisfies Prisma.MembershipPlanInclude;

const comboInclude = {
  items: {
    include: { plan: { select: { id: true, name: true } } },
    orderBy: { id: "asc" as const }
  }
} satisfies Prisma.ComboOfferInclude;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function dateField(value: string | null | undefined): Date | null {
  return value ? dateOnly(value) : null;
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listPlans(user: SessionUser) {
    const rows = await this.prisma.membershipPlan.findMany({
      where: { branchId: resolveBranchId(user) },
      include: planInclude,
      orderBy: [{ sequence: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializePlan) };
  }

  async createPlan(user: SessionUser, input: PlanInput) {
    const branchId = resolveBranchId(user);
    const trainerIds = [...new Set(input.trainerIds ?? [])];
    const plan = await this.prisma.$transaction(async (tx) => {
      const created = await tx.membershipPlan.create({
        data: { branchId, ...this.planData(input) }
      });
      if (trainerIds.length) {
        await tx.planTrainer.createMany({
          data: trainerIds.map((userId) => ({ planId: created.id, userId }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "plan.create",
        entity: "plan",
        entityId: created.id,
        details: { name: created.name }
      });
      return tx.membershipPlan.findUniqueOrThrow({
        where: { id: created.id },
        include: planInclude
      });
    });
    return serializePlan(plan);
  }

  async updatePlan(user: SessionUser, id: number, input: PlanInput) {
    const branchId = resolveBranchId(user);
    const trainerIds = [...new Set(input.trainerIds ?? [])];
    const plan = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.membershipPlan.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Plan not found.");

      const data = this.planData(input);
      const pricingChanged =
        data.pricePaise !== existing.pricePaise ||
        data.discountPricePaise !== existing.discountPricePaise ||
        data.tenureValue !== existing.tenureValue ||
        data.tenureUnit !== existing.tenureUnit;
      await tx.membershipPlan.update({
        where: { id: existing.id },
        data: pricingChanged ? { ...data, gatewayPlanId: null } : data
      });
      await tx.planTrainer.deleteMany({ where: { planId: existing.id } });
      if (trainerIds.length) {
        await tx.planTrainer.createMany({
          data: trainerIds.map((userId) => ({ planId: existing.id, userId }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "plan.update",
        entity: "plan",
        entityId: existing.id,
        details: { name: input.name }
      });
      return tx.membershipPlan.findUniqueOrThrow({
        where: { id: existing.id },
        include: planInclude
      });
    });
    return serializePlan(plan);
  }

  async togglePlan(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const plan = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.membershipPlan.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Plan not found.");
      await tx.membershipPlan.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "plan.toggle",
        entity: "plan",
        entityId: existing.id,
        details: { active: !existing.active }
      });
      return tx.membershipPlan.findUniqueOrThrow({
        where: { id: existing.id },
        include: planInclude
      });
    });
    return serializePlan(plan);
  }

  async listServices(user: SessionUser) {
    const rows = await this.prisma.service.findMany({
      where: { branchId: resolveBranchId(user) },
      orderBy: { name: "asc" }
    });
    return { rows: rows.map(serializeService) };
  }

  async createService(user: SessionUser, input: ServiceInput) {
    const branchId = resolveBranchId(user);
    const service = await this.prisma.$transaction(async (tx) => {
      const created = await tx.service.create({
        data: { branchId, name: input.name, category: input.category ?? null }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "service.create",
        entity: "service",
        entityId: created.id,
        details: { name: created.name }
      });
      return created;
    });
    return serializeService(service);
  }

  async updateService(user: SessionUser, id: number, input: ServiceInput) {
    const branchId = resolveBranchId(user);
    const service = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.service.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Service not found.");
      const updated = await tx.service.update({
        where: { id: existing.id },
        data: { name: input.name, category: input.category ?? null }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "service.update",
        entity: "service",
        entityId: existing.id,
        details: { name: updated.name }
      });
      return updated;
    });
    return serializeService(service);
  }

  async toggleService(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const service = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.service.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Service not found.");
      const updated = await tx.service.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "service.toggle",
        entity: "service",
        entityId: existing.id,
        details: { active: updated.active }
      });
      return updated;
    });
    return serializeService(service);
  }

  async listCoupons(user: SessionUser) {
    const rows = await this.prisma.coupon.findMany({
      where: { branchId: resolveBranchId(user) },
      orderBy: { id: "desc" }
    });
    return { rows: rows.map(serializeCoupon) };
  }

  async createCoupon(user: SessionUser, input: CouponInput) {
    const branchId = resolveBranchId(user);
    try {
      const coupon = await this.prisma.$transaction(async (tx) => {
        const created = await tx.coupon.create({
          data: this.couponData(branchId, input)
        });
        await writeAudit(tx, {
          branchId,
          userId: user.id,
          action: "coupon.create",
          entity: "coupon",
          entityId: created.id,
          details: { code: created.code }
        });
        return created;
      });
      return serializeCoupon(coupon);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, "COUPON_EXISTS", "A coupon with this code already exists.");
      }
      throw error;
    }
  }

  async updateCoupon(user: SessionUser, id: number, input: CouponInput) {
    const branchId = resolveBranchId(user);
    try {
      const coupon = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.coupon.findFirst({ where: { id, branchId } });
        if (!existing) throw new ApiError(404, "NOT_FOUND", "Coupon not found.");
        const updated = await tx.coupon.update({
          where: { id: existing.id },
          data: this.couponData(branchId, input)
        });
        await writeAudit(tx, {
          branchId,
          userId: user.id,
          action: "coupon.update",
          entity: "coupon",
          entityId: existing.id,
          details: { code: updated.code }
        });
        return updated;
      });
      return serializeCoupon(coupon);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, "COUPON_EXISTS", "A coupon with this code already exists.");
      }
      throw error;
    }
  }

  async toggleCoupon(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const coupon = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Coupon not found.");
      const updated = await tx.coupon.update({
        where: { id: existing.id },
        data: { active: !existing.active }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "coupon.toggle",
        entity: "coupon",
        entityId: existing.id,
        details: { active: updated.active }
      });
      return updated;
    });
    return serializeCoupon(coupon);
  }

  async resolveCoupon(
    tx: Prisma.TransactionClient,
    branchId: number,
    code: string,
    billPaise: number,
    onDate: string
  ): Promise<{ coupon: ReturnType<typeof serializeCoupon> | null; discountPaise: number }> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return { coupon: null, discountPaise: 0 };

    const coupon = await tx.coupon.findUnique({ where: { code: normalized } });
    if (!coupon || coupon.branchId !== branchId) {
      throw new ApiError(400, "COUPON_INVALID", "Coupon code not found.");
    }
    if (!coupon.active) {
      throw new ApiError(400, "COUPON_INVALID", "This coupon is disabled.");
    }
    if (coupon.validFrom && onDate < isoDate(coupon.validFrom)) {
      throw new ApiError(
        400,
        "COUPON_INVALID",
        `This coupon is valid from ${isoDate(coupon.validFrom)}.`
      );
    }
    if (coupon.validTo && onDate > isoDate(coupon.validTo)) {
      throw new ApiError(
        400,
        "COUPON_INVALID",
        `This coupon expired on ${isoDate(coupon.validTo)}.`
      );
    }
    if (billPaise < (coupon.minAmountPaise ?? 0)) {
      throw new ApiError(
        400,
        "COUPON_INVALID",
        `This coupon needs a minimum bill of ${((coupon.minAmountPaise ?? 0) / 100).toFixed(2)}.`
      );
    }
    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      throw new ApiError(400, "COUPON_INVALID", "This coupon has reached its usage limit.");
    }

    const raw =
      coupon.type === "percent"
        ? Math.round((billPaise * coupon.value) / 100)
        : coupon.value;
    return {
      coupon: serializeCoupon(coupon),
      discountPaise: Math.min(Math.max(0, raw), billPaise)
    };
  }

  async previewCoupon(user: SessionUser, code: string, billPaise: number) {
    const branchId = resolveBranchId(user);
    const resolved = await this.prisma.$transaction((tx) =>
      this.resolveCoupon(tx, branchId, code, billPaise, todayISO())
    );
    return { code: resolved.coupon?.code ?? code.toUpperCase(), discount_paise: resolved.discountPaise };
  }

  async listCombos(user: SessionUser) {
    const rows = await this.prisma.comboOffer.findMany({
      where: { branchId: resolveBranchId(user) },
      include: comboInclude,
      orderBy: { id: "desc" }
    });
    return { rows: rows.map(serializeCombo) };
  }

  async createCombo(user: SessionUser, input: ComboInput) {
    const branchId = resolveBranchId(user);
    const planIds = [...new Set(input.planIds)];
    const combo = await this.prisma.$transaction(async (tx) => {
      if (planIds.length) {
        const count = await tx.membershipPlan.count({
          where: { branchId, id: { in: planIds } }
        });
        if (count !== planIds.length) {
          throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
            planIds: "Choose plans from this branch."
          });
        }
      }

      const created = await tx.comboOffer.create({
        data: {
          branchId,
          name: input.name,
          pricePaise: input.pricePaise ?? 0,
          validFrom: dateField(input.validFrom),
          validTo: dateField(input.validTo)
        }
      });
      if (planIds.length) {
        await tx.comboItem.createMany({
          data: planIds.map((planId) => ({ comboId: created.id, planId }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "combo.create",
        entity: "combo",
        entityId: created.id,
        details: { name: created.name }
      });
      return tx.comboOffer.findUniqueOrThrow({
        where: { id: created.id },
        include: comboInclude
      });
    });
    return serializeCombo(combo);
  }

  private planData(input: PlanInput) {
    const price = input.pricePaise ?? 0;
    const discount = input.discountPricePaise ?? price;
    const categories = input.categories ?? [];
    return {
      name: input.name,
      description: input.description ?? null,
      category: categories.length ? String(categories[0]) : null,
      categoriesJson: categories as Prisma.InputJsonValue,
      showInApp: input.showInApp ?? true,
      restrictBuy: input.restrictBuy ?? false,
      allowClassBooking: input.allowClassBooking ?? true,
      disableMsgs: input.disableMsgs ?? false,
      tenureValue: input.tenureValue ?? 1,
      tenureUnit: input.tenureUnit ?? "months",
      isOneTime: input.isOneTime ?? false,
      freezeDays: input.freezeDays ?? 0,
      weeklyClassLimit: input.weeklyClassLimit === undefined ? 0 : input.weeklyClassLimit,
      isFreeTrial: input.isFreeTrial ?? false,
      pricePaise: price,
      discountPricePaise: discount,
      totalPricePaise: Math.max(0, discount - (input.planDiscountPaise ?? 0)),
      sequence: input.sequence ?? 0,
      image: input.image ?? null,
      appointmentType: input.appointmentType ?? null,
      terms: input.terms ?? null
    };
  }

  private couponData(branchId: number, input: CouponInput) {
    return {
      branchId,
      code: input.code.trim().toUpperCase(),
      name: input.name ?? null,
      type: input.type,
      value: input.value,
      validFrom: dateField(input.validFrom),
      validTo: dateField(input.validTo),
      minAmountPaise: input.minAmountPaise ?? 0,
      usageLimit: input.usageLimit ?? 0
    };
  }
}

import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, dateOnly, isoDate, planEndDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { GatewaySubscription } from "../generated/prisma/client.js";
import { createGatewayProvider, type GatewayProvider } from "./gateway.provider.js";
import {
  gatewayPeriod,
  mandateStartAt,
  mandateTotalCount,
  taxInclusiveTotal
} from "./gateway-quote.js";
import type { CreateMandateInput } from "./payments.schemas.js";

const MAX_MANDATE_PAISE = 10_000_000;

@Injectable()
export class MandatesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: SessionUser, input: CreateMandateInput) {
    const branchId = resolveBranchId(user);
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new ApiError(404, "NOT_FOUND", "Branch not found.");
    if (branch.currency !== "INR") {
      throw new ApiError(
        400,
        "GATEWAY_CURRENCY_UNSUPPORTED",
        "Autopay is available only for INR branches."
      );
    }
    const client = await this.prisma.client.findFirst({
      where: { id: input.clientId, branchId }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    const plan = await this.prisma.membershipPlan.findFirst({
      where: { id: input.planId, branchId }
    });
    if (!plan) throw new ApiError(404, "NOT_FOUND", "Membership plan not found.");

    const sellingPricePaise = plan.discountPricePaise || plan.pricePaise;
    if (plan.isFreeTrial || sellingPricePaise < 100) {
      throw new ApiError(400, "PAYMENT_AMOUNT_INVALID", "Autopay needs a plan of at least ₹1.");
    }
    const period = gatewayPeriod(plan.tenureValue, plan.tenureUnit);
    const totalCount = mandateTotalCount(plan.tenureValue, plan.tenureUnit);

    const rates = await this.prisma.setting.findMany({
      where: { branchId, key: { in: ["cgst_rate", "sgst_rate"] } }
    });
    const rateMap = new Map(rates.map((row) => [row.key, Number(row.value) || 0]));
    const tax = taxInclusiveTotal(
      sellingPricePaise,
      rateMap.get("cgst_rate") ?? 0,
      rateMap.get("sgst_rate") ?? 0
    );
    if (tax.totalPaise > MAX_MANDATE_PAISE) {
      throw new ApiError(
        400,
        "GATEWAY_AMOUNT_UNSUPPORTED",
        "UPI Autopay supports at most ₹1,00,000 per debit."
      );
    }

    const provider = createGatewayProvider();
    const existing = await this.prisma.gatewaySubscription.findFirst({
      where: {
        branchId,
        clientId: client.id,
        planId: plan.id,
        amountPaise: tax.totalPaise,
        status: { in: ["created", "authenticated", "active", "pending"] }
      },
      orderBy: { id: "desc" }
    });
    if (existing) return this.response(existing, provider);

    let gatewayPlanId = plan.gatewayPlanId;
    if (!gatewayPlanId) {
      const created = await provider.createPlan({
        name: `${plan.name} — ${branch.code}`,
        amountPaise: tax.totalPaise,
        period: period.period,
        interval: period.interval,
        notes: { branch_id: String(branchId), plan_id: String(plan.id) }
      });
      await this.prisma.membershipPlan.updateMany({
        where: { id: plan.id, gatewayPlanId: null },
        data: { gatewayPlanId: created.id }
      });
      const refreshed = await this.prisma.membershipPlan.findUniqueOrThrow({
        where: { id: plan.id }
      });
      gatewayPlanId = refreshed.gatewayPlanId ?? created.id;
    }

    const latest = await this.prisma.subscription.findFirst({
      where: { clientId: client.id, branchId, status: { not: "cancelled" } },
      orderBy: { endDate: "desc" }
    });
    const today = todayISO();
    const nextStart = latest ? addDays(isoDate(latest.endDate), 1) : today;
    const startDate = nextStart > today ? nextStart : today;
    const subscription = await provider.createSubscription({
      planId: gatewayPlanId,
      totalCount,
      startAt: mandateStartAt(startDate),
      expireBy: Math.floor(Date.now() / 1000) + 7 * 86400,
      notes: {
        branch_id: String(branchId),
        client_id: String(client.id),
        plan_id: String(plan.id)
      }
    });

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.gatewaySubscription.create({
        data: {
          branchId,
          clientId: client.id,
          planId: plan.id,
          gatewaySubscriptionId: subscription.id,
          amountPaise: tax.totalPaise,
          sellingPricePaise,
          cgstPaise: tax.cgstPaise,
          sgstPaise: tax.sgstPaise,
          shortUrl: subscription.shortUrl,
          status: subscription.status,
          currentStart: dateOnly(startDate),
          currentEnd: dateOnly(planEndDate(startDate, plan.tenureValue, plan.tenureUnit)),
          totalCount,
          paidCount: 0,
          createdBy: user.id
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "mandate.create",
        entity: "gateway_subscription",
        entityId: created.id,
        details: { planId: plan.id, amountPaise: tax.totalPaise }
      });
      return created;
    });

    return this.response(row, provider);
  }

  async list(user: SessionUser, clientId: number) {
    const branchId = resolveBranchId(user);
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    const rows = await this.prisma.gatewaySubscription.findMany({
      where: { branchId, clientId },
      orderBy: { createdAt: "desc" }
    });
    return { rows: rows.map((row) => this.serialize(row)) };
  }

  private response(row: GatewaySubscription, provider: GatewayProvider) {
    return {
      mandate: this.serialize(row),
      provider: provider.mode,
      mock: provider.mode === "mock"
    };
  }

  private serialize(row: GatewaySubscription) {
    return {
      id: row.id,
      gateway_subscription_id: row.gatewaySubscriptionId,
      short_url: row.shortUrl,
      status: row.status,
      amount_paise: row.amountPaise,
      plan_id: row.planId,
      current_start: isoDate(row.currentStart),
      current_end: isoDate(row.currentEnd)
    };
  }
}

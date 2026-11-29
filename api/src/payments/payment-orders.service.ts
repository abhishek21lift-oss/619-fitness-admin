import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { BillingService, type Tx } from "../billing/billing.service.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, dateOnly, isoDate, planEndDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { createGatewayProvider, type GatewayProvider } from "./gateway.provider.js";
import { taxInclusiveTotal } from "./gateway-quote.js";
import type { CreateOrderInput } from "./payments.schemas.js";

type OrderRow = Prisma.PaymentOrderGetPayload<Record<string, never>>;
type ClientRow = Prisma.ClientGetPayload<Record<string, never>>;

type Quote = {
  subscriptionId: number | null;
  planId: number | null;
  amountPaise: number;
  sellingPricePaise: number;
  discountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  trainerId: number | null;
  startDate: string | null;
  endDate: string | null;
};

@Injectable()
export class PaymentOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService
  ) {}

  async create(user: SessionUser, input: CreateOrderInput) {
    const branchId = resolveBranchId(user);
    const client = await this.prisma.client.findFirst({
      where: { id: input.clientId, branchId }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new ApiError(404, "NOT_FOUND", "Branch not found.");
    if (branch.currency !== "INR") {
      throw new ApiError(
        400,
        "GATEWAY_CURRENCY_UNSUPPORTED",
        "Online payments are available only for INR branches."
      );
    }

    const quote = await this.prisma.$transaction((tx) =>
      this.quote(tx, branchId, client.id, input)
    );
    const provider = createGatewayProvider();
    const existing = await this.prisma.paymentOrder.findFirst({
      where: {
        branchId,
        clientId: client.id,
        purpose: input.purpose,
        status: "created",
        subscriptionId: quote.subscriptionId,
        planId: quote.planId,
        amountPaise: quote.amountPaise,
        createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) }
      },
      orderBy: { createdAt: "desc" }
    });
    if (existing) return this.checkoutResponse(existing, branch.name, client, provider);

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.paymentOrder.create({
        data: {
          branchId,
          clientId: client.id,
          subscriptionId: quote.subscriptionId,
          planId: quote.planId,
          purpose: input.purpose,
          receipt: `PO-${randomUUID()}`,
          amountPaise: quote.amountPaise,
          sellingPricePaise: quote.sellingPricePaise,
          discountPaise: quote.discountPaise,
          cgstPaise: quote.cgstPaise,
          sgstPaise: quote.sgstPaise,
          trainerId: quote.trainerId,
          startDate: quote.startDate ? dateOnly(quote.startDate) : null,
          endDate: quote.endDate ? dateOnly(quote.endDate) : null,
          status: "creating",
          createdBy: user.id
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "payment.order.create",
        entity: "payment_order",
        entityId: created.id,
        details: { purpose: created.purpose, amount: created.amountPaise }
      });
      return created;
    });

    try {
      const gateway = await provider.createOrder({
        amountPaise: order.amountPaise,
        receipt: order.receipt,
        notes: {
          branch_id: String(branchId),
          client_id: String(client.id),
          order_id: String(order.id)
        }
      });
      const updated = await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { gatewayOrderId: gateway.id, status: "created" }
      });
      return this.checkoutResponse(updated, branch.name, client, provider);
    } catch (error) {
      await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { status: "failed", failureReason: "Provider unavailable" }
      });
      throw error;
    }
  }

  async get(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const order = await this.prisma.paymentOrder.findFirst({ where: { id, branchId } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Payment order not found.");
    const payment = order.gatewayPaymentId
      ? await this.prisma.payment.findUnique({
          where: { gatewayPaymentId: order.gatewayPaymentId }
        })
      : null;
    return {
      order: {
        id: order.id,
        gateway_order_id: order.gatewayOrderId,
        amount_paise: order.amountPaise,
        currency: "INR",
        purpose: order.purpose,
        status: order.status,
        failure_reason: order.failureReason
      },
      payment_id: payment?.id ?? null,
      receipt_no: payment?.receiptNo ?? null
    };
  }

  private async quote(
    tx: Tx,
    branchId: number,
    clientId: number,
    input: CreateOrderInput
  ): Promise<Quote> {
    if (input.purpose === "dues") {
      const subscription = await tx.subscription.findFirst({
        where: {
          id: input.subscriptionId!,
          branchId,
          clientId,
          status: { not: "cancelled" }
        }
      });
      if (!subscription) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");
      const amountPaise = await this.billing.balanceInTx(
        tx,
        subscription.id,
        subscription.totalAmountPaise
      );
      if (amountPaise <= 0) {
        throw new ApiError(400, "PAYMENT_NOT_DUE", "There is no outstanding balance.");
      }
      if (amountPaise < 100) {
        throw new ApiError(400, "PAYMENT_AMOUNT_INVALID", "Online payments need at least ₹1.");
      }
      return {
        subscriptionId: subscription.id,
        planId: null,
        amountPaise,
        sellingPricePaise: 0,
        discountPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        trainerId: null,
        startDate: null,
        endDate: null
      };
    }

    const plan = await tx.membershipPlan.findFirst({
      where: { id: input.planId!, branchId }
    });
    if (!plan) throw new ApiError(404, "PLAN_NOT_FOUND", "Membership plan not found.");
    if (!plan.active) throw new ApiError(400, "PLAN_INACTIVE", "This plan is not available.");
    if (plan.isFreeTrial) {
      throw new ApiError(400, "PAYMENT_AMOUNT_INVALID", "Free trials cannot be paid online.");
    }
    const sellingPricePaise = plan.discountPricePaise || plan.pricePaise;
    const rates = await tx.setting.findMany({
      where: { branchId, key: { in: ["cgst_rate", "sgst_rate"] } }
    });
    const rateMap = new Map(rates.map((row) => [row.key, Number(row.value) || 0]));
    const tax = taxInclusiveTotal(
      sellingPricePaise,
      rateMap.get("cgst_rate") ?? 0,
      rateMap.get("sgst_rate") ?? 0
    );
    if (tax.totalPaise < 100) {
      throw new ApiError(400, "PAYMENT_AMOUNT_INVALID", "Online payments need at least ₹1.");
    }

    const latest = await tx.subscription.findFirst({
      where: { clientId, branchId, status: { not: "cancelled" } },
      orderBy: { endDate: "desc" }
    });
    const today = todayISO();
    const nextStart = latest ? addDays(isoDate(latest.endDate), 1) : today;
    const startDate = input.startDate ?? (nextStart > today ? nextStart : today);
    if (input.trainerId) {
      const trainer = await tx.user.findFirst({
        where: { id: input.trainerId, branchId, role: "trainer", isActive: true }
      });
      if (!trainer) throw new ApiError(404, "NOT_FOUND", "Trainer not found.");
    }
    const trainerId = input.trainerId ?? latest?.trainerId ?? null;
    const endDate = planEndDate(startDate, plan.tenureValue, plan.tenureUnit);

    return {
      subscriptionId: null,
      planId: plan.id,
      amountPaise: tax.totalPaise,
      sellingPricePaise,
      discountPaise: 0,
      cgstPaise: tax.cgstPaise,
      sgstPaise: tax.sgstPaise,
      trainerId,
      startDate,
      endDate
    };
  }

  private checkoutResponse(
    order: OrderRow,
    branchName: string,
    client: ClientRow,
    provider: GatewayProvider
  ) {
    return {
      order: {
        id: order.id,
        gateway_order_id: order.gatewayOrderId,
        amount_paise: order.amountPaise,
        currency: "INR",
        purpose: order.purpose,
        status: order.status
      },
      checkout: {
        provider: provider.mode,
        key_id: provider.keyId,
        name: branchName,
        prefill: {
          name: [client.firstName, client.lastName].filter(Boolean).join(" "),
          email: client.email,
          contact: client.phone
        },
        mock: provider.mode === "mock"
      }
    };
  }
}

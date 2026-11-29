import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { can } from "../auth/permissions.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, dateOnly, daysBetween, isoDate, planEndDate, todayISO } from "../common/dates.js";
import { closeStaffTasks } from "../common/staff-tasks.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  clientBaseInclude,
  serializeClient,
  serializeSubscription,
  subscriptionInclude
} from "../members/members.serializer.js";
import { serializeBranch, serializePayment, serializeWriteOff } from "./billing.serializer.js";
import type {
  CancelInput,
  ChangePlanInput,
  DuesQuery,
  EditPaymentInput,
  ExtendInput,
  FreezeInput,
  ListPaymentsQuery,
  ListSubscriptionsQuery,
  PaymentInput,
  RenewInput,
  SaleInput,
  TransferInput,
  WriteOffInput
} from "./billing.schemas.js";
import { CatalogService } from "./catalog.service.js";
import { NumberingService } from "./numbering.service.js";

export type Tx = Prisma.TransactionClient;
export type LedgerContext = {
  branchId: number;
  actorUserId: number | null;
  canDiscount: boolean;
};
export type GatewayPaymentMeta = {
  gatewayPaymentId: string;
  gatewayOrderId?: string | null;
  gatewaySubscriptionId?: string | null;
  gatewayStatus: string;
  gatewayFeePaise?: number | null;
};
type SubscriptionRow = Prisma.SubscriptionGetPayload<{ include: typeof subscriptionInclude }>;

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function gatewayPaymentData(gateway: GatewayPaymentMeta) {
  return {
    gatewayPaymentId: gateway.gatewayPaymentId,
    gatewayOrderId: gateway.gatewayOrderId ?? null,
    gatewaySubscriptionId: gateway.gatewaySubscriptionId ?? null,
    gatewayStatus: gateway.gatewayStatus,
    gatewayFeePaise: gateway.gatewayFeePaise ?? null
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly catalog: CatalogService
  ) {}

  async sell(user: SessionUser, input: SaleInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction((tx) =>
      this.createSaleInTx(
        tx,
        { branchId, actorUserId: user.id, canDiscount: can(user, "payments:discount") },
        input
      )
    );
  }

  async addPayment(user: SessionUser, subscriptionId: number, input: PaymentInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction((tx) =>
      this.addPaymentInTx(
        tx,
        { branchId, actorUserId: user.id, canDiscount: false },
        subscriptionId,
        input
      )
    );
  }

  async addPaymentInTx(
    tx: Tx,
    ctx: LedgerContext,
    subscriptionId: number,
    input: PaymentInput,
    gateway?: GatewayPaymentMeta
  ) {
    const { branchId } = ctx;
    const locked = await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM subscriptions WHERE id = ${subscriptionId} AND branch_id = ${branchId} FOR UPDATE
    `;
    if (!locked.length) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");

    const subscription = await tx.subscription.findUniqueOrThrow({
      where: { id: subscriptionId }
    });
    const amount = input.amountPaise;
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ApiError(400, "PAYMENT_INVALID", "Payment amount must be greater than zero.");
    }
    const balance = await this.balanceInTx(tx, subscription.id, subscription.totalAmountPaise);
    if (amount > balance) {
      throw new ApiError(
        400,
        "PAYMENT_EXCEEDS_BALANCE",
        "Payment cannot exceed the outstanding balance."
      );
    }

    const payment = await tx.payment.create({
      data: {
        branchId,
        receiptNo: await this.numbering.nextReceiptNo(tx, branchId),
        invoiceNo: await this.numbering.nextInvoiceNo(tx, branchId),
        clientId: subscription.clientId,
        subscriptionId: subscription.id,
        amountPaise: amount,
        totalPaise: subscription.totalAmountPaise,
        discountPaise: subscription.discountPaise,
        cgstPaise: subscription.cgstPaise,
        sgstPaise: subscription.sgstPaise,
        mode: input.mode || "Cash",
        status: "paid",
        paidAt: dateOnly(input.paidAt || todayISO()),
        nextDueDate: input.nextDueDate ? dateOnly(input.nextDueDate) : null,
        notes: text(input.notes),
        createdBy: ctx.actorUserId,
        ...(gateway ? gatewayPaymentData(gateway) : {})
      }
    });

    await tx.subscription.update({
      where: { id: subscription.id },
      data: { paymentStatus: balance - amount <= 0 ? "paid" : "partial" }
    });
    if (balance - amount <= 0) {
      await closeStaffTasks(tx, branchId, "balance_due", ["subscriptionId"], subscription.id);
    }
    await this.recalculateClientStatus(tx, subscription.clientId);
    await writeAudit(tx, {
      branchId,
      userId: ctx.actorUserId,
      action: "payment.create",
      entity: "payment",
      entityId: payment.id,
      details: { subscriptionId: subscription.id, amount, balance: balance - amount }
    });
    return serializePayment(payment);
  }

  async renew(user: SessionUser, subscriptionId: number, input: RenewInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.subscription.findFirst({
        where: { id: subscriptionId, branchId }
      });
      if (!previous) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");

      const sale = await this.createSaleInTx(
        tx,
        { branchId, actorUserId: user.id, canDiscount: can(user, "payments:discount") },
        {
          ...input,
          clientId: previous.clientId,
          planId: input.planId ?? previous.planId,
          trainerId: input.trainerId ?? previous.trainerId,
          startDate: input.startDate || addDays(isoDate(previous.endDate), 1),
          previousSubscriptionId: previous.id
        }
      );
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "subscription.renew",
        entity: "subscription",
        entityId: sale.subscription.id,
        details: {
          previousSubscriptionId: previous.id,
          planId: sale.subscription.plan_id
        }
      });
      return sale;
    });
  }

  async freeze(user: SessionUser, subscriptionId: number, input: FreezeInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const subscription = await this.subscriptionRow(tx, subscriptionId, branchId);
      if (subscription.status !== "active") {
        throw new ApiError(
          400,
          "SUBSCRIPTION_NOT_ACTIVE",
          "Only an active subscription can be frozen."
        );
      }
      const days = daysBetween(input.fromDate, input.toDate) + 1;
      if (days <= 0) {
        throw new ApiError(400, "VALIDATION_FAILED", "Freeze end date must be after the start date.");
      }
      const maxFreeze = subscription.plan.freezeDays;
      if (maxFreeze > 0 && subscription.freezeDaysUsed + days > maxFreeze) {
        throw new ApiError(
          409,
          "FREEZE_LIMIT_EXCEEDED",
          `This plan allows only ${maxFreeze} freeze days.`
        );
      }

      const endDate = addDays(isoDate(subscription.endDate), days);
      await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: "frozen",
          endDate: dateOnly(endDate),
          freezeDaysUsed: { increment: days }
        }
      });
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: "freeze",
          fromDate: dateOnly(input.fromDate),
          toDate: dateOnly(input.toDate),
          days,
          feePaise: input.feePaise ?? 0,
          reason: text(input.reason),
          createdBy: user.id
        }
      });
      await this.recalculateClientStatus(tx, subscription.clientId);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "subscription.freeze",
        entity: "subscription",
        entityId: subscription.id,
        details: { fromDate: input.fromDate, toDate: input.toDate, days, endDate }
      });
      return serializeSubscription(await this.subscriptionRow(tx, subscription.id, branchId));
    });
  }

  async extend(user: SessionUser, subscriptionId: number, input: ExtendInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const subscription = await this.subscriptionRow(tx, subscriptionId, branchId);
      if (subscription.status === "cancelled") {
        throw new ApiError(
          400,
          "SUBSCRIPTION_CANCELLED",
          "A cancelled subscription cannot be extended."
        );
      }

      const oldEnd = isoDate(subscription.endDate);
      const endDate = addDays(oldEnd, input.days);
      await tx.subscription.update({
        where: { id: subscription.id },
        data: { status: "active", endDate: dateOnly(endDate) }
      });
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: "extend",
          fromDate: dateOnly(oldEnd),
          toDate: dateOnly(endDate),
          days: input.days,
          amountPaise: input.amountPaise ?? 0,
          feePaise: input.feePaise ?? 0,
          reason: text(input.reason),
          createdBy: user.id
        }
      });
      await this.recalculateClientStatus(tx, subscription.clientId);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "subscription.extend",
        entity: "subscription",
        entityId: subscription.id,
        details: { days: input.days, endDate }
      });
      return serializeSubscription(await this.subscriptionRow(tx, subscription.id, branchId));
    });
  }

  async cancel(user: SessionUser, subscriptionId: number, input: CancelInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const subscription = await this.subscriptionRow(tx, subscriptionId, branchId);
      if (subscription.status === "cancelled") return serializeSubscription(subscription);

      const refund = input.refundPaise ?? 0;
      if (refund > 0 && !can(user, "payments:refund")) {
        throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
      }

      await tx.subscription.update({
        where: { id: subscription.id },
        data: { status: "cancelled" }
      });
      const fromDate = input.fromDate || todayISO();
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: "cancel",
          fromDate: dateOnly(fromDate),
          toDate: dateOnly(fromDate),
          days: 0,
          amountPaise: refund,
          feePaise: input.feePaise ?? 0,
          reason: text(input.reason),
          createdBy: user.id
        }
      });
      await this.recalculateClientStatus(tx, subscription.clientId);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "subscription.cancel",
        entity: "subscription",
        entityId: subscription.id,
        details: { refund, reason: text(input.reason) }
      });
      return serializeSubscription(await this.subscriptionRow(tx, subscription.id, branchId));
    });
  }

  async transfer(user: SessionUser, subscriptionId: number, input: TransferInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const subscription = await this.subscriptionRow(tx, subscriptionId, branchId);
      const target = await tx.client.findFirst({
        where: { id: input.toClientId, branchId }
      });
      if (!target) throw new ApiError(404, "NOT_FOUND", "Target member not found.");
      if (target.id === subscription.clientId) {
        throw new ApiError(
          400,
          "TRANSFER_INVALID",
          "Subscription already belongs to this member."
        );
      }

      const fromClientId = subscription.clientId;
      await tx.subscription.update({
        where: { id: subscription.id },
        data: { clientId: target.id }
      });
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: "transfer",
          fromDate: dateOnly(todayISO()),
          toDate: subscription.endDate,
          days: 0,
          amountPaise: input.amountPaise ?? 0,
          feePaise: input.feePaise ?? 0,
          newClientId: target.id,
          reason: text(input.reason),
          createdBy: user.id
        }
      });
      await this.recalculateClientStatus(tx, fromClientId);
      await this.recalculateClientStatus(tx, target.id);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "subscription.transfer",
        entity: "subscription",
        entityId: subscription.id,
        details: { fromClientId, toClientId: target.id }
      });
      return serializeSubscription(await this.subscriptionRow(tx, subscription.id, branchId));
    });
  }

  async changePlan(user: SessionUser, subscriptionId: number, input: ChangePlanInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const subscription = await this.subscriptionRow(tx, subscriptionId, branchId);
      const plan = await tx.membershipPlan.findFirst({
        where: { id: input.newPlanId, branchId }
      });
      if (!plan) throw new ApiError(404, "NOT_FOUND", "New membership plan not found.");

      const difference = input.amountPaise ?? 0;
      const endDate = input.endDate || isoDate(subscription.endDate);
      const total = subscription.totalAmountPaise + difference;
      const paid = subscription.payments
        .filter((payment) => payment.status !== "cancelled")
        .reduce((sum, payment) => sum + payment.amountPaise, 0);
      const written = subscription.writeOffs.reduce(
        (sum, writeOff) => sum + writeOff.amountPaise,
        0
      );
      const balance = Math.max(0, total - paid - written);
      const paymentStatus =
        balance <= 0 ? "paid" : paid + written > 0 ? "partial" : "pending";

      await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          planId: plan.id,
          endDate: dateOnly(endDate),
          totalAmountPaise: total,
          paymentStatus
        }
      });
      await tx.subscriptionEvent.create({
        data: {
          subscriptionId: subscription.id,
          type: input.type,
          fromDate: dateOnly(todayISO()),
          toDate: dateOnly(endDate),
          days: 0,
          amountPaise: difference,
          feePaise: input.feePaise ?? 0,
          newPlanId: plan.id,
          reason: text(input.reason),
          createdBy: user.id
        }
      });
      await this.recalculateClientStatus(tx, subscription.clientId);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: `subscription.${input.type}`,
        entity: "subscription",
        entityId: subscription.id,
        details: { newPlanId: plan.id, difference }
      });
      return serializeSubscription(await this.subscriptionRow(tx, subscription.id, branchId));
    });
  }

  async listSubscriptions(user: SessionUser, query: ListSubscriptionsQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.SubscriptionWhereInput = { branchId };
    if (query.status && query.status !== "all") where.status = query.status;
    if (query.planId) where.planId = query.planId;
    if (query.q) {
      where.OR = [
        { code: { contains: query.q, mode: "insensitive" } },
        {
          client: {
            OR: [
              { firstName: { contains: query.q, mode: "insensitive" } },
              { lastName: { contains: query.q, mode: "insensitive" } },
              { phone: { contains: query.q } },
              { code: { contains: query.q, mode: "insensitive" } }
            ]
          }
        }
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.subscription.findMany({
        where,
        include: subscriptionInclude,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.subscription.count({ where })
    ]);

    return {
      rows: rows.map(serializeSubscription),
      total,
      page: query.page,
      limit: query.limit
    };
  }

  async listPayments(user: SessionUser, query: ListPaymentsQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.PaymentWhereInput = { branchId };
    if (query.q) {
      where.OR = [
        { receiptNo: { contains: query.q, mode: "insensitive" } },
        { invoiceNo: { contains: query.q, mode: "insensitive" } },
        {
          client: {
            OR: [
              { firstName: { contains: query.q, mode: "insensitive" } },
              { lastName: { contains: query.q, mode: "insensitive" } },
              { phone: { contains: query.q } },
              { code: { contains: query.q, mode: "insensitive" } }
            ]
          }
        }
      ];
    }
    if (query.from || query.to) {
      where.paidAt = {
        ...(query.from ? { gte: dateOnly(query.from) } : {}),
        ...(query.to ? { lte: dateOnly(query.to) } : {})
      };
    }
    if (query.mode) where.mode = query.mode;
    if (query.status) where.status = query.status;
    if (query.planId) where.subscription = { planId: query.planId };

    const notCancelled: Prisma.PaymentWhereInput = {
      ...where,
      status: { not: "cancelled" }
    };
    const [rows, total, totalAgg, paidAgg, cancelledAgg, paidTotalAgg, modeRows] =
      await this.prisma.$transaction([
        this.prisma.payment.findMany({
          where,
          include: { client: { select: { firstName: true, lastName: true } } },
          orderBy: [{ paidAt: "desc" }, { id: "desc" }],
          skip: (query.page - 1) * query.limit,
          take: query.limit
        }),
        this.prisma.payment.count({ where }),
        this.prisma.payment.aggregate({ where, _sum: { totalPaise: true } }),
        this.prisma.payment.aggregate({ where: notCancelled, _sum: { amountPaise: true } }),
        this.prisma.payment.aggregate({
          where: { ...where, status: "cancelled" },
          _sum: { amountPaise: true }
        }),
        this.prisma.payment.aggregate({ where: notCancelled, _sum: { totalPaise: true } }),
        this.prisma.payment.groupBy({
          by: ["mode"],
          where: notCancelled,
          _sum: { amountPaise: true },
          orderBy: { _sum: { amountPaise: "desc" } }
        })
      ]);

    const paid = paidAgg._sum.amountPaise ?? 0;
    return {
      rows: rows.map((row) => ({
        ...serializePayment(row),
        client_name: [row.client.firstName, row.client.lastName].filter(Boolean).join(" ")
      })),
      total,
      page: query.page,
      limit: query.limit,
      summary: {
        total_paise: totalAgg._sum.totalPaise ?? 0,
        paid_paise: paid,
        cancelled_paise: cancelledAgg._sum.amountPaise ?? 0,
        balance_paise: Math.max(0, (paidTotalAgg._sum.totalPaise ?? 0) - paid)
      },
      mode_totals: modeRows.map((row) => ({
        mode: row.mode,
        total_paise: row._sum?.amountPaise ?? 0
      }))
    };
  }

  async dues(user: SessionUser, query: DuesQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.SubscriptionWhereInput = {
      branchId,
      status: { notIn: ["cancelled", "deleted"] }
    };
    if (query.q) {
      where.OR = [
        { code: { contains: query.q, mode: "insensitive" } },
        {
          client: {
            OR: [
              { firstName: { contains: query.q, mode: "insensitive" } },
              { lastName: { contains: query.q, mode: "insensitive" } },
              { phone: { contains: query.q } },
              { code: { contains: query.q, mode: "insensitive" } }
            ]
          }
        }
      ];
    }

    const rows = await this.prisma.subscription.findMany({
      where,
      include: subscriptionInclude,
      orderBy: [{ endDate: "asc" }, { id: "asc" }]
    });
    const withDues = rows
      .map(serializeSubscription)
      .filter((row) => row.balance_paise > 0);
    const page = withDues.slice((query.page - 1) * query.limit, query.page * query.limit);

    return {
      rows: page,
      total: withDues.length,
      page: query.page,
      limit: query.limit,
      total_paise: withDues.reduce((sum, row) => sum + row.balance_paise, 0)
    };
  }

  async receipt(user: SessionUser, paymentId: number) {
    const branchId = resolveBranchId(user);
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, branchId }
    });
    if (!payment) throw new ApiError(404, "NOT_FOUND", "Receipt not found.");

    const subscription = payment.subscriptionId
      ? await this.prisma.subscription.findUnique({
          where: { id: payment.subscriptionId },
          include: subscriptionInclude
        })
      : null;
    const client = await this.prisma.client.findUniqueOrThrow({
      where: { id: payment.clientId },
      include: clientBaseInclude
    });
    const branch = await this.prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
    const payments = payment.subscriptionId
      ? await this.prisma.payment.findMany({
          where: { subscriptionId: payment.subscriptionId, status: { not: "cancelled" } },
          orderBy: { id: "asc" }
        })
      : [payment];

    const serialized = subscription ? serializeSubscription(subscription) : null;
    return {
      payment: serializePayment(payment),
      subscription: serialized ? { ...serialized, terms: subscription!.plan.terms } : null,
      client: serializeClient(
        client,
        subscription
          ? { endDate: subscription.endDate, status: subscription.status }
          : null
      ),
      branch: serializeBranch(branch),
      payments: payments.map(serializePayment),
      balance_paise: serialized?.balance_paise ?? 0
    };
  }

  async editPayment(user: SessionUser, paymentId: number, input: EditPaymentInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({ where: { id: paymentId, branchId } });
      if (!payment) throw new ApiError(404, "NOT_FOUND", "Receipt not found.");
      if (input.amountPaise < 0 || input.amountPaise > payment.totalPaise) {
        throw new ApiError(
          400,
          "PAYMENT_AMOUNT_INVALID",
          "Paid amount must be between zero and the bill total."
        );
      }

      const updated = await tx.payment.update({
        where: { id: payment.id },
        data: {
          amountPaise: input.amountPaise,
          mode: input.mode || payment.mode,
          paidAt: input.paidAt ? dateOnly(input.paidAt) : payment.paidAt,
          status: input.status ?? payment.status,
          notes: input.notes === undefined ? payment.notes : input.notes
        }
      });

      if (payment.subscriptionId) {
        const subscription = await tx.subscription.findUniqueOrThrow({
          where: { id: payment.subscriptionId }
        });
        const paid = await tx.payment.aggregate({
          where: { subscriptionId: subscription.id, status: { not: "cancelled" } },
          _sum: { amountPaise: true }
        });
        const written = await tx.writeOff.aggregate({
          where: { subscriptionId: subscription.id },
          _sum: { amountPaise: true }
        });
        const paidPaise = paid._sum.amountPaise ?? 0;
        const balance = Math.max(
          0,
          subscription.totalAmountPaise - paidPaise - (written._sum.amountPaise ?? 0)
        );
        await tx.subscription.update({
          where: { id: subscription.id },
          data: { paymentStatus: balance <= 0 ? "paid" : paidPaise > 0 ? "partial" : "pending" }
        });
        await this.recalculateClientStatus(tx, subscription.clientId);
      }

      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "payment.edit",
        entity: "payment",
        entityId: payment.id,
        details: { amount: input.amountPaise, status: input.status }
      });
      return serializePayment(updated);
    });
  }

  async writeOff(user: SessionUser, input: WriteOffInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      let clientId = input.clientId ?? null;
      const subscriptionId = input.subscriptionId ?? null;
      if (subscriptionId) {
        const subscription = await tx.subscription.findFirst({
          where: { id: subscriptionId, branchId }
        });
        if (!subscription) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");
        clientId = subscription.clientId;
      } else if (clientId) {
        const client = await tx.client.findFirst({ where: { id: clientId, branchId } });
        if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
      } else {
        throw new ApiError(
          400,
          "VALIDATION_FAILED",
          "Choose a subscription or a member for the write-off."
        );
      }

      const writeOff = await tx.writeOff.create({
        data: {
          branchId,
          clientId,
          subscriptionId,
          amountPaise: input.amountPaise,
          reason: text(input.reason),
          date: dateOnly(input.date || todayISO()),
          createdBy: user.id
        }
      });
      if (clientId) await this.recalculateClientStatus(tx, clientId);
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "write_off.create",
        entity: "write_off",
        entityId: writeOff.id,
        details: { subscriptionId, clientId, amount: input.amountPaise }
      });
      return serializeWriteOff(writeOff);
    });
  }

  async createSaleInTx(
    tx: Tx,
    ctx: LedgerContext,
    input: SaleInput,
    gateway?: GatewayPaymentMeta
  ) {
    const { branchId } = ctx;
    const today = todayISO();
    const client = await tx.client.findFirst({ where: { id: input.clientId, branchId } });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    const plan = await tx.membershipPlan.findFirst({
      where: { id: input.planId, branchId }
    });
    if (!plan) throw new ApiError(404, "NOT_FOUND", "Membership plan not found.");

    const startDate = input.startDate || today;
    const endDate =
      input.endDate || planEndDate(startDate, plan.tenureValue, plan.tenureUnit);
    if (endDate < startDate) {
      throw new ApiError(
        400,
        "VALIDATION_FAILED",
        "End date must be on or after the start date."
      );
    }

    const base = input.basePricePaise ?? plan.pricePaise;
    const selling = input.sellingPricePaise ?? (plan.discountPricePaise || plan.pricePaise);
    const discount = input.discountPaise ?? 0;
    const rates = await tx.setting.findMany({
      where: { branchId, key: { in: ["cgst_rate", "sgst_rate"] } }
    });
    const rateMap = new Map(rates.map((row) => [row.key, Number(row.value) || 0]));
    const cgst = input.cgstPaise ?? Math.round((selling * (rateMap.get("cgst_rate") ?? 0)) / 100);
    const sgst = input.sgstPaise ?? Math.round((selling * (rateMap.get("sgst_rate") ?? 0)) / 100);
    const coupon = input.couponCode
      ? await this.catalog.resolveCoupon(
          tx,
          branchId,
          input.couponCode,
          selling,
          input.invoiceDate || startDate
        )
      : { coupon: null, discountPaise: 0 };

    if ((discount > 0 || coupon.discountPaise > 0) && !ctx.canDiscount) {
      throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
    }

    const total = Math.max(0, selling + cgst + sgst - discount - coupon.discountPaise);
    const received = input.receivedAmountPaise ?? total;
    if (received < 0 || received > total) {
      throw new ApiError(
        400,
        "RECEIVED_AMOUNT_INVALID",
        "Received amount must be between zero and the bill total."
      );
    }
    const paymentStatus = received >= total ? "paid" : "pending";

    const created = await tx.subscription.create({
      data: {
        branchId,
        code: `TMP-${randomUUID()}`,
        clientId: client.id,
        planId: plan.id,
        trainerId: input.trainerId ?? null,
        startDate: dateOnly(startDate),
        endDate: dateOnly(endDate),
        basePricePaise: base,
        sellingPricePaise: selling,
        discountPaise: discount,
        cgstPaise: cgst,
        sgstPaise: sgst,
        totalAmountPaise: total,
        status: "active",
        paymentStatus,
        couponId: coupon.coupon?.id ?? null,
        couponDiscountPaise: coupon.discountPaise,
        previousSubscriptionId: input.previousSubscriptionId ?? null,
        notes: text(input.notes),
        createdBy: ctx.actorUserId
      }
    });
    const code = `SUB-${100000000 + created.id}`;
    await tx.subscription.update({ where: { id: created.id }, data: { code } });
    if (input.previousSubscriptionId) {
      await closeStaffTasks(
        tx,
        branchId,
        "renewal_due",
        ["subscriptionId"],
        input.previousSubscriptionId
      );
    }

    if (input.enquiryId) {
      const enquiry = await tx.enquiry.findFirst({
        where: { id: input.enquiryId, branchId, clientId: client.id }
      });
      if (!enquiry) throw new ApiError(404, "NOT_FOUND", "Enquiry not found.");
      if (enquiry.status === "lost" || enquiry.status === "deleted") {
        throw new ApiError(400, "ENQUIRY_CLOSED", "This enquiry is closed.");
      }
      await tx.enquiry.update({
        where: { id: enquiry.id },
        data: { status: "converted", stage: "successful" }
      });
      await writeAudit(tx, {
        branchId,
        userId: ctx.actorUserId,
        action: "enquiry.convert",
        entity: "enquiry",
        entityId: enquiry.id,
        details: { subscriptionId: created.id }
      });
    }

    if (coupon.coupon) {
      await tx.coupon.update({
        where: { id: coupon.coupon.id },
        data: { usedCount: { increment: 1 } }
      });
    }
    if (input.batchId) {
      const batch = await tx.batch.findFirst({
        where: { id: input.batchId, branchId }
      });
      if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found.");
      await tx.batchMember.createMany({
        data: [{ batchId: batch.id, clientId: client.id }],
        skipDuplicates: true
      });
    }

    const paidAt = input.invoiceDate || startDate;
    const payment = await tx.payment.create({
      data: {
        branchId,
        receiptNo: await this.numbering.nextReceiptNo(tx, branchId),
        invoiceNo: await this.numbering.nextInvoiceNo(tx, branchId),
        clientId: client.id,
        subscriptionId: created.id,
        amountPaise: received,
        totalPaise: total,
        discountPaise: discount,
        cgstPaise: cgst,
        sgstPaise: sgst,
        mode: input.paymentMode || "Cash",
        status: paymentStatus,
        paidAt: dateOnly(paidAt),
        nextDueDate: input.nextDueDate
          ? dateOnly(input.nextDueDate)
          : received < total
            ? dateOnly(addDays(startDate, 7))
            : null,
        notes: text(input.notes),
        createdBy: ctx.actorUserId,
        ...(gateway ? gatewayPaymentData(gateway) : {})
      }
    });

    await this.recalculateClientStatus(tx, client.id);
    await writeAudit(tx, {
      branchId,
      userId: ctx.actorUserId,
      action: "subscription.create",
      entity: "subscription",
      entityId: created.id,
      details: {
        code,
        clientId: client.id,
        planId: plan.id,
        total,
        received
      }
    });

    const subscriptionRow = await this.subscriptionRow(tx, created.id, branchId);
    const clientRow = await tx.client.findUniqueOrThrow({
      where: { id: client.id },
      include: clientBaseInclude
    });
    return {
      subscription: serializeSubscription(subscriptionRow),
      payment: serializePayment(payment),
      client: serializeClient(clientRow, {
        endDate: subscriptionRow.endDate,
        status: subscriptionRow.status
      })
    };
  }

  private async subscriptionRow(
    tx: Tx,
    id: number,
    branchId: number
  ): Promise<SubscriptionRow> {
    const subscription = await tx.subscription.findFirst({
      where: { id, branchId },
      include: subscriptionInclude
    });
    if (!subscription) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");
    return subscription;
  }

  async balanceInTx(tx: Tx, subscriptionId: number, total: number) {
    const paid = await tx.payment.aggregate({
      where: { subscriptionId, status: { not: "cancelled" } },
      _sum: { amountPaise: true }
    });
    const written = await tx.writeOff.aggregate({
      where: { subscriptionId },
      _sum: { amountPaise: true }
    });
    return Math.max(
      0,
      total - (paid._sum.amountPaise ?? 0) - (written._sum.amountPaise ?? 0)
    );
  }

  private async recalculateClientStatus(tx: Tx, clientId: number, today = todayISO()) {
    const todayDate = dateOnly(today);
    await tx.subscription.updateMany({
      where: { clientId, status: "active", endDate: { lt: todayDate } },
      data: { status: "expired" }
    });

    const current = await tx.subscription.findMany({
      where: {
        clientId,
        endDate: { gte: todayDate },
        status: { in: ["active", "frozen", "trial"] }
      },
      select: { status: true }
    });
    const status = current.some((row) => row.status === "frozen")
      ? "frozen"
      : current.length > 0
        ? "active"
        : "inactive";
    await tx.client.update({ where: { id: clientId }, data: { status } });
  }
}

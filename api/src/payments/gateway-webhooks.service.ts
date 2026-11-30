import { randomUUID } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { BillingService, type GatewayPaymentMeta, type Tx } from "../billing/billing.service.js";
import { BillingSettingsService } from "../billing/billing-settings.service.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, dateOnly, isoDate, planEndDate, todayISO } from "../common/dates.js";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { RealtimeGateway } from "../realtime/realtime.gateway.js";
import { gatewayEventId, verifyGatewaySignature } from "./gateway-signature.js";
import { closeStaffTasks, upsertStaffTask } from "../common/staff-tasks.js";

type DispatchResult = "processed" | "ignored" | "needs_review";
type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function prismaErrorCode(error: unknown): string | null {
  return isRecord(error) && typeof error.code === "string" ? error.code : null;
}

function isUniqueViolation(error: unknown): boolean {
  return prismaErrorCode(error) === "P2002";
}

function isDuplicatePayment(error: unknown): boolean {
  if (!isUniqueViolation(error) || !isRecord(error)) return false;
  const meta = isRecord(error.meta) ? error.meta : {};
  const target = meta.target;
  if (typeof target === "string") return target.includes("gateway_payment_id");
  if (Array.isArray(target)) {
    return target.some((item) => typeof item === "string" && item.includes("gateway_payment_id"));
  }
  return false;
}

function optionalInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function epochDate(value: unknown): string | null {
  const seconds = optionalInt(value);
  return seconds == null ? null : todayISO(new Date(seconds * 1000));
}

@Injectable()
export class GatewayWebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: BillingService,
    private readonly settings: BillingSettingsService,
    private readonly realtime: RealtimeGateway
  ) {}

  private readonly logger = new Logger(GatewayWebhooksService.name);

  async receive(input: { rawBody?: Buffer; signature?: string; eventId?: string }) {
    if (!input.rawBody) {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The webhook body is missing.");
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(input.rawBody.toString("utf8"));
    } catch {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The webhook body is not valid JSON.");
    }
    if (!isRecord(parsed) || typeof parsed.event !== "string" || !isRecord(parsed.payload)) {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The webhook body is not a gateway event.");
    }
    const secret = loadEnv().RAZORPAY_WEBHOOK_SECRET ?? "mock_webhook_secret";
    if (!verifyGatewaySignature(input.rawBody, input.signature, secret)) {
      throw new ApiError(400, "INVALID_SIGNATURE", "The webhook signature is invalid.");
    }

    const eventId = gatewayEventId(input.rawBody, input.eventId);
    try {
      await this.prisma.webhookEvent.create({
        data: {
          gateway: "razorpay",
          eventId,
          eventType: parsed.event,
          payload: parsed as Prisma.InputJsonValue
        }
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    const claimed = await this.prisma.webhookEvent.updateMany({
      where: {
        eventId,
        OR: [
          { status: { in: ["received", "failed"] } },
          { status: "processing", createdAt: { lt: new Date(Date.now() - 60_000) } }
        ]
      },
      data: { status: "processing" }
    });
    if (!claimed.count) return { ok: true };
    await this.dispatchAndFinish(eventId);
    return { ok: true };
  }

  async processMock(user: SessionUser, orderId: number, outcome: "captured" | "failed") {
    if (loadEnv().RAZORPAY_PROVIDER !== "mock") {
      throw new ApiError(403, "MOCK_ONLY", "Mock payments are available only in mock mode.");
    }
    const branchId = resolveBranchId(user);
    const order = await this.prisma.paymentOrder.findFirst({
      where: { id: orderId, branchId }
    });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Payment order not found.");
    if (order.status === "paid" || !order.gatewayOrderId) {
      throw new ApiError(400, "ORDER_NOT_PAYABLE", "This order can no longer be paid.");
    }

    const eventType = outcome === "captured" ? "payment.captured" : "payment.failed";
    const payload = {
      event: eventType,
      payload: {
        payment: {
          entity: {
            id: `pay_mock_${randomUUID()}`,
            order_id: order.gatewayOrderId,
            amount: order.amountPaise,
            currency: "INR",
            fee: 100,
            tax: 18,
            status: outcome,
            notes: { branch_id: String(branchId) }
          }
        }
      }
    };
    const eventId = `mock_${randomUUID()}`;
    await this.prisma.webhookEvent.create({
      data: {
        gateway: "mock",
        eventId,
        eventType,
        payload: payload as Prisma.InputJsonValue,
        status: "processing"
      }
    });
    await this.dispatchAndFinish(eventId);
    return { ok: true };
  }

  async retryFailed(): Promise<{ retried: number; failed: number }> {
    const events = await this.prisma.webhookEvent.findMany({
      where: {
        status: "failed",
        attempts: { lt: 5 },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
      },
      orderBy: { id: "asc" },
      take: 20,
      select: { eventId: true }
    });
    let retried = 0;
    let failed = 0;
    for (const event of events) {
      const claimed = await this.prisma.webhookEvent.updateMany({
        where: { eventId: event.eventId, status: "failed", attempts: { lt: 5 } },
        data: { status: "processing", attempts: { increment: 1 } }
      });
      if (!claimed.count) continue;
      try {
        await this.dispatchAndFinish(event.eventId);
        retried += 1;
      } catch (error) {
        failed += 1;
        await this.prisma.webhookEvent.updateMany({
          where: { eventId: event.eventId, status: "processing" },
          data: { status: "failed" }
        });
        this.logger.error(
          `Webhook retry failed for ${event.eventId}`,
          error instanceof Error ? error.stack : undefined
        );
      }
    }
    return { retried, failed };
  }

  private async dispatchAndFinish(eventId: string) {
    const row = await this.prisma.webhookEvent.findUniqueOrThrow({ where: { eventId } });
    let result: DispatchResult;
    try {
      result = await this.prisma.$transaction((tx) =>
        this.dispatch(tx, row.eventId, row.eventType, row.payload)
      );
    } catch (error) {
      if (isDuplicatePayment(error)) {
        await this.prisma.webhookEvent.update({
          where: { eventId },
          data: { status: "processed", processedAt: new Date() }
        });
        return;
      }
      await this.prisma.webhookEvent.update({
        where: { eventId },
        data: { status: "failed" }
      });
      if (error instanceof ApiError) throw error;
      throw new ApiError(500, "WEBHOOK_FAILED", "The webhook could not be processed.");
    }
    await this.prisma.webhookEvent.update({
      where: { eventId },
      data: { status: result, processedAt: new Date() }
    });
    await this.emitPayment(row.eventType, row.payload);
  }

  private async emitPayment(eventType: string, payload: Prisma.JsonValue) {
    if (eventType !== "payment.captured" && eventType !== "subscription.charged") return;
    const body =
      isRecord(payload) && isRecord(payload.payload) ? payload.payload : {};
    const payment = isRecord(body.payment) ? body.payment : null;
    const entity = payment && isRecord(payment.entity) ? payment.entity : null;
    const gatewayPaymentId = typeof entity?.id === "string" ? entity.id : null;
    if (!gatewayPaymentId) return;
    const row = await this.prisma.payment.findUnique({
      where: { gatewayPaymentId },
      select: { id: true, branchId: true }
    });
    if (!row) return;
    const order = await this.prisma.paymentOrder.findFirst({
      where: { gatewayPaymentId },
      select: { id: true }
    });
    this.realtime.emitToBranch(row.branchId, "payment.received", {
      paymentId: row.id,
      orderId: order?.id ?? null
    });
  }

  private dispatch(
    tx: Tx,
    eventId: string,
    eventType: string,
    payload: Prisma.JsonValue
  ): Promise<DispatchResult> {
    const body =
      isRecord(payload) && isRecord(payload.payload) ? payload.payload : isRecord(payload) ? payload : {};
    switch (eventType) {
      case "payment.captured":
        return this.capturePayment(tx, body);
      case "payment.failed":
        return this.failPayment(tx, body);
      case "subscription.authenticated":
      case "subscription.activated":
      case "subscription.cancelled":
      case "subscription.completed":
      case "subscription.expired":
      case "subscription.paused":
      case "subscription.resumed":
        return this.updateMandate(tx, eventType, body);
      case "subscription.charged":
        return this.chargeMandate(tx, body);
      case "subscription.pending":
      case "subscription.halted":
        return this.haltMandate(tx, eventType, body);
      case "refund.created":
        return this.reviewEvent(tx, eventId, eventType, body, "refund");
      case "payment.dispute.created":
        return this.reviewEvent(tx, eventId, eventType, body, "dispute");
      default:
        return Promise.resolve("ignored");
    }
  }

  private async capturePayment(tx: Tx, payload: JsonRecord): Promise<DispatchResult> {
    const payment = isRecord(payload.payment) ? payload.payment : null;
    const entity = payment && isRecord(payment.entity) ? payment.entity : null;
    const gatewayPaymentId = entity?.id;
    const gatewayOrderId = entity?.order_id;
    const amount = optionalInt(entity?.amount);
    if (
      typeof gatewayPaymentId !== "string" ||
      typeof gatewayOrderId !== "string" ||
      amount == null ||
      typeof entity?.currency !== "string"
    ) {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The payment payload is incomplete.");
    }

    const order = await tx.paymentOrder.findFirst({ where: { gatewayOrderId } });
    if (!order) {
      if (typeof entity?.subscription_id === "string" && entity.subscription_id) {
        return "ignored";
      }
      const notes = isRecord(entity?.notes) ? entity.notes : {};
      const branchId = Number(notes.branch_id);
      if (!Number.isInteger(branchId) || branchId <= 0) return "needs_review";
      return this.review(tx, {
        branchId,
        clientId: null,
        orderId: null,
        gatewayOrderId,
        gatewayPaymentId,
        amountPaise: amount,
        reason: "The payment does not match any order.",
        actorUserId: null
      });
    }

    if (order.status === "paid") return "processed";
    if (await tx.payment.findUnique({ where: { gatewayPaymentId } })) return "processed";
    if (entity?.currency !== "INR" || amount > order.amountPaise) {
      return this.review(tx, {
        branchId: order.branchId,
        clientId: order.clientId,
        orderId: order.id,
        gatewayOrderId,
        gatewayPaymentId,
        amountPaise: amount,
        reason:
          entity?.currency !== "INR"
            ? "The captured currency is not INR."
            : "The captured amount is more than the order amount.",
        actorUserId: order.createdBy
      });
    }

    const locked = await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM payment_orders WHERE id = ${order.id} FOR UPDATE
    `;
    if (!locked.length) throw new ApiError(404, "ORDER_NOT_FOUND", "Payment order not found.");
    const current = await tx.paymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    if (current.status === "paid") return "processed";
    if (await tx.payment.findUnique({ where: { gatewayPaymentId } })) return "processed";

    const ctx = {
      branchId: current.branchId,
      actorUserId: current.createdBy,
      canDiscount: false
    };
    const gateway: GatewayPaymentMeta = {
      gatewayPaymentId,
      gatewayOrderId: current.gatewayOrderId,
      gatewaySubscriptionId:
        typeof entity?.subscription_id === "string" ? entity.subscription_id : null,
      gatewayStatus: typeof entity?.status === "string" ? entity.status : "captured",
      gatewayFeePaise:
        (optionalInt(entity?.fee) ?? 0) + (optionalInt(entity?.tax) ?? 0)
    };

    if (current.purpose === "dues") {
      const subscription = current.subscriptionId
        ? await tx.subscription.findFirst({
            where: { id: current.subscriptionId, branchId: current.branchId }
          })
        : null;
      if (!subscription) {
        return this.review(tx, {
          branchId: current.branchId,
          clientId: current.clientId,
          orderId: current.id,
          gatewayOrderId,
          gatewayPaymentId,
          amountPaise: amount,
          reason: "The order subscription no longer exists.",
          actorUserId: current.createdBy
        });
      }
      const balance = await this.billing.balanceInTx(
        tx,
        subscription.id,
        subscription.totalAmountPaise
      );
      if (amount > balance) {
        return this.review(tx, {
          branchId: current.branchId,
          clientId: current.clientId,
          orderId: current.id,
          gatewayOrderId,
          gatewayPaymentId,
          amountPaise: amount,
          reason: "The captured amount is more than the outstanding balance.",
          actorUserId: current.createdBy
        });
      }
      try {
        await this.billing.addPaymentInTx(
          tx,
          ctx,
          subscription.id,
          { amountPaise: amount, mode: "Razorpay", paidAt: todayISO() },
          gateway
        );
      } catch (error) {
        if (error instanceof ApiError && error.code === "PAYMENT_EXCEEDS_BALANCE") {
          return this.review(tx, {
            branchId: current.branchId,
            clientId: current.clientId,
            orderId: current.id,
            gatewayOrderId,
            gatewayPaymentId,
            amountPaise: amount,
            reason: "The captured amount is more than the outstanding balance.",
            actorUserId: current.createdBy
          });
        }
        throw error;
      }
    } else if (current.purpose === "renewal") {
      if (!current.planId) {
        return this.review(tx, {
          branchId: current.branchId,
          clientId: current.clientId,
          orderId: current.id,
          gatewayOrderId,
          gatewayPaymentId,
          amountPaise: amount,
          reason: "The renewal order is missing its plan.",
          actorUserId: current.createdBy
        });
      }
      const previous = await tx.subscription.findFirst({
        where: {
          clientId: current.clientId,
          branchId: current.branchId,
          status: { not: "cancelled" }
        },
        orderBy: { endDate: "desc" }
      });
      await this.billing.createSaleInTx(
        tx,
        ctx,
        {
          clientId: current.clientId,
          planId: current.planId,
          trainerId: current.trainerId ?? previous?.trainerId ?? null,
          startDate: current.startDate ? isoDate(current.startDate) : todayISO(),
          endDate: current.endDate ? isoDate(current.endDate) : undefined,
          sellingPricePaise: current.sellingPricePaise,
          discountPaise: current.discountPaise,
          cgstPaise: current.cgstPaise,
          sgstPaise: current.sgstPaise,
          receivedAmountPaise: amount,
          paymentMode: "Razorpay",
          invoiceDate: todayISO(),
          previousSubscriptionId: previous?.id ?? null
        },
        gateway
      );
    } else {
      return this.review(tx, {
        branchId: current.branchId,
        clientId: current.clientId,
        orderId: current.id,
        gatewayOrderId,
        gatewayPaymentId,
        amountPaise: amount,
        reason: "The order purpose is not supported.",
        actorUserId: current.createdBy
      });
    }

    await tx.paymentOrder.update({
      where: { id: current.id },
      data: { status: "paid", gatewayPaymentId }
    });
    await closeStaffTasks(tx, current.branchId, "payment_failed", ["orderId"], current.id);
    await closeStaffTasks(tx, current.branchId, "partial_payment", ["orderId"], current.id);
    if (amount < current.amountPaise) {
      await upsertStaffTask(tx, {
        branchId: current.branchId,
        clientId: current.clientId,
        kind: "partial_payment",
        title: "Online payment is partially paid",
        body: "The captured amount is less than the order amount.",
        dueDate: todayISO(),
        metadata: {
          orderId: current.id,
          gatewayPaymentId,
          amountPaise: amount,
          expectedPaise: current.amountPaise
        },
        dedupePath: ["orderId"],
        dedupeValue: current.id
      });
    }
    await writeAudit(tx, {
      branchId: current.branchId,
      userId: current.createdBy,
      action: "payment.gateway.capture",
      entity: "payment_order",
      entityId: current.id,
      details: { gatewayPaymentId, amountPaise: amount, purpose: current.purpose }
    });
    return "processed";
  }

  private async failPayment(tx: Tx, payload: JsonRecord): Promise<DispatchResult> {
    const payment = isRecord(payload.payment) ? payload.payment : null;
    const entity = payment && isRecord(payment.entity) ? payment.entity : null;
    const gatewayPaymentId = entity?.id;
    if (typeof gatewayPaymentId !== "string") {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The payment payload is incomplete.");
    }
    if (await tx.payment.findUnique({ where: { gatewayPaymentId } })) return "processed";
    const gatewayOrderId = typeof entity?.order_id === "string" ? entity.order_id : null;
    const gatewaySubscriptionId =
      typeof entity?.subscription_id === "string" ? entity.subscription_id : null;
    const amountPaise = optionalInt(entity?.amount) ?? 0;
    const reason =
      typeof entity?.error_description === "string" && entity.error_description.trim()
        ? entity.error_description.trim().slice(0, 255)
        : "The gateway reported a failed payment.";

    let order = gatewayOrderId
      ? await tx.paymentOrder.findFirst({ where: { gatewayOrderId } })
      : null;
    if (order) {
      await tx.$queryRaw`
        SELECT id FROM payment_orders WHERE id = ${order.id} FOR UPDATE
      `;
      await tx.paymentOrder.updateMany({
        where: { id: order.id, status: { not: "paid" } },
        data: { status: "failed", failureReason: reason }
      });
      order = await tx.paymentOrder.findUniqueOrThrow({ where: { id: order.id } });
      if (order.status === "paid") return "processed";
    }

    let mandate = gatewaySubscriptionId
      ? await tx.gatewaySubscription.findUnique({
          where: { gatewaySubscriptionId }
        })
      : null;
    if (mandate) {
      await tx.$queryRaw`
        SELECT id FROM gateway_subscriptions WHERE id = ${mandate.id} FOR UPDATE
      `;
      mandate = await tx.gatewaySubscription.findUniqueOrThrow({
        where: { id: mandate.id }
      });
    }

    const branchId = order?.branchId ?? mandate?.branchId ?? null;
    const clientId = order?.clientId ?? mandate?.clientId ?? null;
    if (branchId == null) return "needs_review";

    const client = clientId
      ? await tx.client.findUnique({ where: { id: clientId } })
      : null;
    const name = client
      ? [client.firstName, client.lastName].filter(Boolean).join(" ")
      : "a member";
    const days = await this.settings.dunningRetryDays(tx, branchId);
    await upsertStaffTask(tx, {
      branchId,
      clientId,
      kind: "payment_failed",
      title: `Payment failed for ${name}`,
      body: reason,
      dueDate: addDays(todayISO(), days),
      metadata: {
        orderId: order?.id ?? null,
        mandateId: mandate?.id ?? null,
        gatewayOrderId,
        gatewayPaymentId,
        amountPaise,
        reason
      },
      dedupePath: order ? ["orderId"] : ["mandateId"],
      dedupeValue: (order?.id ?? mandate?.id)!
    });
    await writeAudit(tx, {
      branchId,
      userId: order?.createdBy ?? mandate?.createdBy ?? null,
      action: "payment.gateway.failed",
      entity: order ? "payment_order" : "gateway_subscription",
      entityId: order?.id ?? mandate?.id,
      details: {
        gatewayOrderId,
        gatewaySubscriptionId,
        gatewayPaymentId,
        amountPaise,
        reason
      }
    });
    return "processed";
  }

  private async reviewEvent(
    tx: Tx,
    eventId: string,
    eventType: string,
    payload: JsonRecord,
    kind: "refund" | "dispute"
  ): Promise<DispatchResult> {
    const wrapper = isRecord(payload[kind]) ? payload[kind] : null;
    const entity = wrapper && isRecord(wrapper.entity) ? wrapper.entity : null;
    if (!entity) {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The review payload is incomplete.");
    }
    const entityId = typeof entity.id === "string" ? entity.id : eventId;
    const paymentId = typeof entity.payment_id === "string" ? entity.payment_id : null;
    const amountPaise = optionalInt(entity.amount) ?? 0;
    const payment = paymentId
      ? await tx.payment.findUnique({ where: { gatewayPaymentId: paymentId } })
      : null;
    const notes = isRecord(entity.notes) ? entity.notes : {};
    const noteBranchId = Number(notes.branch_id);
    const branchId =
      payment?.branchId ??
      (Number.isInteger(noteBranchId) && noteBranchId > 0 ? noteBranchId : null);
    if (branchId == null) return "needs_review";

    const reason = `${eventType} ${entityId}`;
    await upsertStaffTask(tx, {
      branchId,
      clientId: payment?.clientId ?? null,
      kind: "gateway_review",
      title: kind === "refund" ? "Refund needs review" : "Payment dispute needs review",
      body: reason,
      dueDate: todayISO(),
      metadata: { eventId, entityId, gatewayPaymentId: paymentId, amountPaise, reason },
      dedupePath: ["eventId"],
      dedupeValue: eventId
    });
    await writeAudit(tx, {
      branchId,
      userId: payment?.createdBy ?? null,
      action: "payment.gateway.review",
      entity: "payment",
      entityId: payment?.id,
      details: { event: eventType, entityId, gatewayPaymentId: paymentId, amountPaise }
    });
    return "processed";
  }

  private subscriptionEntity(payload: JsonRecord): JsonRecord & { id: string } {
    const subscription = isRecord(payload.subscription) ? payload.subscription : null;
    const entity = subscription && isRecord(subscription.entity) ? subscription.entity : null;
    if (!entity || typeof entity.id !== "string") {
      throw new ApiError(400, "WEBHOOK_BAD_PAYLOAD", "The subscription payload is incomplete.");
    }
    return entity as JsonRecord & { id: string };
  }

  private async updateMandate(
    tx: Tx,
    eventType: string,
    payload: JsonRecord
  ): Promise<DispatchResult> {
    const entity = this.subscriptionEntity(payload);
    const mandate = await tx.gatewaySubscription.findUnique({
      where: { gatewaySubscriptionId: entity.id }
    });
    if (!mandate) return this.reviewMandate(tx, entity, "The mandate is not stored locally.");

    await tx.$queryRaw`
      SELECT id FROM gateway_subscriptions WHERE id = ${mandate.id} FOR UPDATE
    `;
    const current = await tx.gatewaySubscription.findUniqueOrThrow({
      where: { id: mandate.id }
    });
    const status =
      typeof entity.status === "string" && entity.status
        ? entity.status
        : eventType.split(".")[1];
    const start = epochDate(entity.current_start);
    const end = epochDate(entity.current_end);
    const paidCount = optionalInt(entity.paid_count);
    await tx.gatewaySubscription.update({
      where: { id: current.id },
      data: {
        status,
        ...(start ? { currentStart: dateOnly(start) } : {}),
        ...(end ? { currentEnd: dateOnly(end) } : {}),
        ...(paidCount != null ? { paidCount } : {})
      }
    });
    if (eventType === "subscription.resumed") {
      await closeStaffTasks(tx, current.branchId, "autopay_halted", ["mandateId"], current.id);
    }
    await writeAudit(tx, {
      branchId: current.branchId,
      userId: current.createdBy,
      action: eventType === "subscription.cancelled" ? "mandate.cancel" : "mandate.status",
      entity: "gateway_subscription",
      entityId: current.id,
      details: { event: eventType, status }
    });
    return "processed";
  }

  private async chargeMandate(tx: Tx, payload: JsonRecord): Promise<DispatchResult> {
    const entity = this.subscriptionEntity(payload);
    const mandate = await tx.gatewaySubscription.findUnique({
      where: { gatewaySubscriptionId: entity.id }
    });
    if (!mandate) return this.reviewMandate(tx, entity, "The mandate is not stored locally.");

    const paymentWrapper = isRecord(payload.payment) ? payload.payment : null;
    const pay =
      paymentWrapper && isRecord(paymentWrapper.entity) ? paymentWrapper.entity : null;
    const gatewayPaymentId = pay?.id;
    if (typeof gatewayPaymentId !== "string") return "needs_review";
    const amount = optionalInt(pay?.amount);
    if (pay?.currency !== "INR" || amount == null || amount !== mandate.amountPaise) {
      return this.review(tx, {
        branchId: mandate.branchId,
        clientId: mandate.clientId,
        orderId: null,
        mandateId: mandate.id,
        gatewayOrderId: null,
        gatewayPaymentId,
        amountPaise: amount ?? 0,
        reason: "The mandate charge does not match the mandate amount.",
        actorUserId: mandate.createdBy
      });
    }

    const paidCount = optionalInt(entity.paid_count);
    const start = epochDate(entity.current_start);
    const end = epochDate(entity.current_end);
    if (await tx.payment.findUnique({ where: { gatewayPaymentId } })) {
      await this.refreshMandate(tx, mandate.id, start, end, paidCount);
      return "processed";
    }

    await tx.$queryRaw`
      SELECT id FROM gateway_subscriptions WHERE id = ${mandate.id} FOR UPDATE
    `;
    const current = await tx.gatewaySubscription.findUniqueOrThrow({
      where: { id: mandate.id }
    });
    if (await tx.payment.findUnique({ where: { gatewayPaymentId } })) {
      await this.refreshMandate(tx, current.id, start, end, paidCount);
      return "processed";
    }

    const plan = await tx.membershipPlan.findUnique({ where: { id: current.planId } });
    if (!plan) {
      return this.review(tx, {
        branchId: current.branchId,
        clientId: current.clientId,
        orderId: null,
        mandateId: current.id,
        gatewayOrderId: null,
        gatewayPaymentId,
        amountPaise: amount,
        reason: "The mandate plan no longer exists.",
        actorUserId: current.createdBy
      });
    }
    const today = todayISO();
    const nextStart = addDays(isoDate(current.currentEnd), 1);
    const cycleStart = start ?? (nextStart > today ? nextStart : today);
    const cycleEnd = end ?? planEndDate(cycleStart, plan.tenureValue, plan.tenureUnit);
    const previous = await tx.subscription.findFirst({
      where: {
        clientId: current.clientId,
        branchId: current.branchId,
        status: { not: "cancelled" }
      },
      orderBy: { endDate: "desc" }
    });

    await this.billing.createSaleInTx(
      tx,
      { branchId: current.branchId, actorUserId: current.createdBy, canDiscount: false },
      {
        clientId: current.clientId,
        planId: current.planId,
        trainerId: previous?.trainerId ?? null,
        startDate: cycleStart,
        endDate: cycleEnd,
        sellingPricePaise: current.sellingPricePaise,
        discountPaise: 0,
        cgstPaise: current.cgstPaise,
        sgstPaise: current.sgstPaise,
        receivedAmountPaise: amount,
        paymentMode: "Razorpay",
        invoiceDate: todayISO(),
        previousSubscriptionId: previous?.id ?? null
      },
      {
        gatewayPaymentId,
        gatewayOrderId: null,
        gatewaySubscriptionId: entity.id,
        gatewayStatus: typeof pay?.status === "string" ? pay.status : "captured",
        gatewayFeePaise:
          (optionalInt(pay?.fee) ?? 0) + (optionalInt(pay?.tax) ?? 0)
      }
    );

    await tx.gatewaySubscription.update({
      where: { id: current.id },
      data: {
        status: "active",
        paidCount: paidCount ?? current.paidCount,
        currentStart: dateOnly(cycleStart),
        currentEnd: dateOnly(cycleEnd)
      }
    });
    await closeStaffTasks(tx, current.branchId, "autopay_halted", ["mandateId"], current.id);
    await closeStaffTasks(tx, current.branchId, "payment_failed", ["mandateId"], current.id);
    await writeAudit(tx, {
      branchId: current.branchId,
      userId: current.createdBy,
      action: "mandate.charge",
      entity: "gateway_subscription",
      entityId: current.id,
      details: { gatewayPaymentId, amountPaise: amount, paidCount }
    });
    return "processed";
  }

  private async haltMandate(
    tx: Tx,
    eventType: string,
    payload: JsonRecord
  ): Promise<DispatchResult> {
    const entity = this.subscriptionEntity(payload);
    const mandate = await tx.gatewaySubscription.findUnique({
      where: { gatewaySubscriptionId: entity.id }
    });
    if (!mandate) return this.reviewMandate(tx, entity, "The mandate is not stored locally.");

    await tx.$queryRaw`
      SELECT id FROM gateway_subscriptions WHERE id = ${mandate.id} FOR UPDATE
    `;
    const current = await tx.gatewaySubscription.findUniqueOrThrow({
      where: { id: mandate.id }
    });
    const status =
      typeof entity.status === "string" && entity.status
        ? entity.status
        : eventType.split(".")[1];
    await tx.gatewaySubscription.update({
      where: { id: current.id },
      data: { status }
    });

    const paymentWrapper = isRecord(payload.payment) ? payload.payment : null;
    const pay =
      paymentWrapper && isRecord(paymentWrapper.entity) ? paymentWrapper.entity : null;
    const gatewayPaymentId = typeof pay?.id === "string" ? pay.id : null;
    const reason =
      typeof entity.error_description === "string" && entity.error_description.trim()
        ? entity.error_description.trim().slice(0, 255)
        : `The mandate is ${status}.`;
    const days = await this.settings.dunningRetryDays(tx, current.branchId);
    await upsertStaffTask(tx, {
      branchId: current.branchId,
      clientId: current.clientId,
      kind: "autopay_halted",
      title: "Autopay needs attention",
      body: reason,
      dueDate: addDays(todayISO(), days),
      metadata: {
        mandateId: current.id,
        gatewaySubscriptionId: entity.id,
        planId: current.planId,
        amountPaise: current.amountPaise,
        reason,
        gatewayPaymentId
      },
      dedupePath: ["mandateId"],
      dedupeValue: current.id
    });
    await writeAudit(tx, {
      branchId: current.branchId,
      userId: current.createdBy,
      action: "mandate.halted",
      entity: "gateway_subscription",
      entityId: current.id,
      details: { status, reason, gatewayPaymentId }
    });
    return "processed";
  }

  private async reviewMandate(
    tx: Tx,
    entity: JsonRecord,
    reason: string
  ): Promise<DispatchResult> {
    const notes = isRecord(entity.notes) ? entity.notes : {};
    const branchId = Number(notes.branch_id);
    if (!Number.isInteger(branchId) || branchId <= 0) return "needs_review";
    const gatewaySubscriptionId = String(entity.id);
    await upsertStaffTask(tx, {
      branchId,
      clientId: null,
      kind: "gateway_review",
      title: "Autopay mandate needs review",
      body: reason,
      dueDate: todayISO(),
      metadata: { gatewaySubscriptionId, reason },
      dedupePath: ["gatewaySubscriptionId"],
      dedupeValue: gatewaySubscriptionId
    });
    await writeAudit(tx, {
      branchId,
      userId: null,
      action: "mandate.review",
      entity: "gateway_subscription",
      details: { gatewaySubscriptionId, reason }
    });
    return "needs_review";
  }

  private async refreshMandate(
    tx: Tx,
    mandateId: number,
    start: string | null,
    end: string | null,
    paidCount: number | null
  ) {
    if (!start && !end && paidCount == null) return;
    await tx.gatewaySubscription.update({
      where: { id: mandateId },
      data: {
        ...(start ? { currentStart: dateOnly(start) } : {}),
        ...(end ? { currentEnd: dateOnly(end) } : {}),
        ...(paidCount != null ? { paidCount } : {})
      }
    });
  }

  private async review(
    tx: Tx,
    input: {
      branchId: number;
      clientId: number | null;
      orderId: number | null;
      mandateId?: number | null;
      gatewayOrderId: string | null;
      gatewayPaymentId: string;
      amountPaise: number;
      reason: string;
      actorUserId: number | null;
    }
  ): Promise<DispatchResult> {
    const dedupePath = input.orderId
      ? ["orderId"]
      : input.mandateId
        ? ["mandateId"]
        : ["gatewayPaymentId"];
    const dedupeValue = input.orderId ?? input.mandateId ?? input.gatewayPaymentId;
    await upsertStaffTask(tx, {
      branchId: input.branchId,
      clientId: input.clientId,
      kind: "gateway_review",
      title: "Online payment needs review",
      body: input.reason,
      dueDate: todayISO(),
      metadata: {
        orderId: input.orderId,
        mandateId: input.mandateId ?? null,
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        amountPaise: input.amountPaise,
        reason: input.reason
      },
      dedupePath,
      dedupeValue
    });
    await writeAudit(tx, {
      branchId: input.branchId,
      userId: input.actorUserId,
      action: "payment.gateway.review",
      entity: "payment_order",
      entityId: input.orderId ?? undefined,
      details: {
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        amountPaise: input.amountPaise,
        reason: input.reason
      }
    });
    return "needs_review";
  }
}

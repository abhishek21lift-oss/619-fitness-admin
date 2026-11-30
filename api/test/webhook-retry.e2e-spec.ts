import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GatewayWebhooksService } from "../src/payments/gateway-webhooks.service.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("webhook retry", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let service: GatewayWebhooksService;
  let branchId: number;
  let clientId: number;
  let seq = 0;

  beforeAll(async () => {
    ctx = await createTestApp();
    service = ctx.app.get(GatewayWebhooksService);
  });
  afterAll(async () => ctx.close());
  afterEach(() => {
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 0;
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const client = await ctx.prisma.client.create({
      data: { branchId, code: "C-1", firstName: "Aarav", phone: "9876543210" }
    });
    clientId = client.id;
  });

  async function failedPaymentEvent(
    overrides: { attempts?: number; createdAt?: Date } = {}
  ) {
    const n = ++seq;
    const gatewayOrderId = `order_retry_${n}`;
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId,
        clientId,
        purpose: "dues",
        receipt: `PO-${n}`,
        amountPaise: 100000,
        gatewayOrderId,
        status: "pending"
      }
    });
    return ctx.prisma.webhookEvent.create({
      data: {
        gateway: "razorpay",
        eventId: `evt_retry_${n}`,
        eventType: "payment.failed",
        payload: {
          event: "payment.failed",
          payload: {
            payment: {
              entity: {
                id: `pay_retry_${n}`,
                order_id: order.gatewayOrderId,
                amount: 100000,
                error_description: "Card declined"
              }
            }
          }
        },
        status: "failed",
        ...overrides
      }
    });
  }

  it("retries a failed event once and marks it processed", async () => {
    const event = await failedPaymentEvent();
    await expect(service.retryFailed()).resolves.toEqual({ retried: 1, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("processed");
    expect(row.attempts).toBe(1);
  });

  it("skips an event at the attempt cap", async () => {
    const event = await failedPaymentEvent({ attempts: 5 });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(5);
  });

  it("leaves a malformed event failed and counts the attempt", async () => {
    const event = await ctx.prisma.webhookEvent.create({
      data: {
        gateway: "razorpay",
        eventId: "evt_bad",
        eventType: "payment.captured",
        payload: { event: "payment.captured", payload: { payment: { entity: {} } } },
        status: "failed"
      }
    });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 1 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(1);
  });

  it("skips an event older than 24 hours", async () => {
    const event = await failedPaymentEvent({
      createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000)
    });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.attempts).toBe(0);
  });

  it("returns an unexpectedly failed retry to the failed pool", async () => {
    const event = await failedPaymentEvent();
    vi.spyOn(
      service as unknown as { dispatchAndFinish: (eventId: string) => Promise<void> },
      "dispatchAndFinish"
    ).mockRejectedValueOnce(new Error("boom"));

    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 1 });

    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(1);
  });
});

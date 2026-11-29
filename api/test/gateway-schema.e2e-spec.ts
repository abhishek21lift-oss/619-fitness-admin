import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("gateway schema", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.close(); });
  beforeEach(async () => { await resetDb(ctx.prisma); });

  it("stores a payment order and rejects a duplicate gateway payment id", async () => {
    const branch = await ctx.prisma.branch.create({ data: { name: "A", code: "A" } });
    const client = await ctx.prisma.client.create({
      data: { branchId: branch.id, code: "C1", firstName: "A", phone: "9000000001" }
    });
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId: branch.id, clientId: client.id, purpose: "dues",
        receipt: "PO-1", amountPaise: 100
      }
    });
    expect(order.status).toBe("creating");

    const payment = {
      branchId: branch.id, receiptNo: "RCPT-000001", clientId: client.id,
      amountPaise: 100, paidAt: new Date("2026-11-29"), gatewayPaymentId: "pay_1"
    };
    await ctx.prisma.payment.create({ data: payment });
    await expect(ctx.prisma.payment.create({
      data: { ...payment, receiptNo: "RCPT-000002" }
    })).rejects.toMatchObject({ code: "P2002" });
  });

  it("stores the mandate snapshot columns", async () => {
    const row = await ctx.prisma.gatewaySubscription.create({
      data: {
        branchId: 1, gatewaySubscriptionId: "sub_1", clientId: 1, planId: 1,
        amountPaise: 236000, sellingPricePaise: 200000, cgstPaise: 18000, sgstPaise: 18000,
        status: "created", currentStart: new Date("2026-11-29"),
        currentEnd: new Date("2026-12-28"), totalCount: 121
      }
    });
    expect(row.paidCount).toBe(0);
  });
});

import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, addMonths, planEndDate, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("billing ledger", () => {
  const today = todayISO();
  const planEnd = planEndDate(today, 1, "months");
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let otherBranchId: number;
  let owner: Agent;
  let ownerCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let manager: Agent;
  let managerCsrf: string;
  let clientSeq = 1;
  let defaultClient: { id: number };
  let defaultPlan: { id: number };

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A", phone: "011-1234", email: "a@example.com" }
    });
    const other = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    branchId = branch.id;
    otherBranchId = other.id;
    clientSeq = 1;
    await createUser(ctx.prisma, { branchId, role: "owner", email: "owner@example.com" });
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId, role: "manager", email: "manager@example.com" });
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    defaultClient = await createClient();
    defaultPlan = await createPlan();
  });

  async function createClient(branch = branchId, suffix = clientSeq++) {
    return ctx.prisma.client.create({
      data: {
        branchId: branch,
        code: `YDL-${branch}-${suffix}`,
        firstName: `Member${suffix}`,
        lastName: "Test",
        phone: `987654${String(branch).padStart(2, "0")}${String(suffix).padStart(2, "0")}`
      }
    });
  }

  async function createPlan(overrides: Record<string, unknown> = {}) {
    return ctx.prisma.membershipPlan.create({
      data: {
        branchId,
        name: "Gold",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000,
        tenureValue: 1,
        tenureUnit: "months",
        ...overrides
      }
    });
  }

  function sell(body: Record<string, unknown> = {}, client = defaultClient, plan = defaultPlan) {
    return desk
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", deskCsrf)
      .send({
        clientId: client.id,
        planId: plan.id,
        startDate: today,
        ...body
      });
  }

  it("sells a plan and creates a receipt with the expected totals", async () => {
    const client = await createClient();
    const plan = await createPlan();
    const res = await sell(
      { sellingPricePaise: 200000, receivedAmountPaise: 100000, paymentMode: "Cash" },
      client,
      plan
    ).expect(201);

    expect(res.body.subscription.status).toBe("active");
    expect(res.body.subscription.end_date).toBe(planEnd);
    expect(res.body.subscription.code).toBe(`SUB-${100000000 + res.body.subscription.id}`);
    expect(res.body.subscription.total_amount_paise).toBe(200000);
    expect(res.body.subscription.paid_paise).toBe(100000);
    expect(res.body.subscription.balance_paise).toBe(100000);
    expect(res.body.payment.receipt_no).toMatch(/^RCPT-\d{6}$/);
    expect(res.body.payment.invoice_no).toMatch(/^INV-\d{6}$/);
    expect(res.body.payment.status).toBe("pending");
    expect(res.body.payment.amount_paise).toBe(100000);
    expect(res.body.payment.total_paise).toBe(200000);
    expect(res.body.payment.paid_at).toBe(today);
    expect(res.body.client.status).toBe("active");

    const receipt = await owner.get(`/api/v1/receipts/${res.body.payment.id}`).expect(200);
    expect(receipt.body.balance_paise).toBe(100000);
    expect(receipt.body.client.first_name).toBe(client.firstName);
    expect(receipt.body.branch.name).toBe("Branch A");
    expect(receipt.body.subscription.plan_name).toBe("Gold");
    expect(receipt.body.payments).toHaveLength(1);
  });

  it("defaults tax from settings and accepts an explicit override", async () => {
    await ctx.prisma.setting.create({
      data: { branchId, key: "cgst_rate", value: "9" }
    });
    const taxed = await sell({ sellingPricePaise: 200000 }).expect(201);
    expect(taxed.body.subscription.cgst_paise).toBe(18000);
    expect(taxed.body.subscription.total_amount_paise).toBe(218000);

    const overridden = await sell({ sellingPricePaise: 200000, cgstPaise: 1 }).expect(201);
    expect(overridden.body.subscription.cgst_paise).toBe(1);
    expect(overridden.body.subscription.total_amount_paise).toBe(200001);
  });

  it("rejects received amounts outside the bill", async () => {
    const over = await sell({ receivedAmountPaise: 200001 }).expect(400);
    expect(over.body.error.code).toBe("RECEIVED_AMOUNT_INVALID");
    const below = await sell({ receivedAmountPaise: -1 }).expect(400);
    expect(below.body.error.code).toBe("RECEIVED_AMOUNT_INVALID");
  });

  it("applies a coupon and increments its used count", async () => {
    const coupon = await ctx.prisma.coupon.create({
      data: { branchId, code: "NEW10", type: "percent", value: 10 }
    });
    const res = await owner
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", ownerCsrf)
      .send({
        clientId: defaultClient.id,
        planId: defaultPlan.id,
        startDate: today,
        sellingPricePaise: 200000,
        couponCode: "new10"
      })
      .expect(201);
    expect(res.body.subscription.coupon_discount_paise).toBe(20000);
    expect(res.body.subscription.total_amount_paise).toBe(180000);
    expect(res.body.payment.total_paise).toBe(180000);
    const refreshed = await ctx.prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } });
    expect(refreshed.usedCount).toBe(1);
  });

  it("sells a zero-price trial and records a zero-rupee receipt", async () => {
    const plan = await createPlan({
      name: "Trial",
      pricePaise: 0,
      discountPricePaise: 0,
      totalPricePaise: 0
    });
    const res = await sell({}, await createClient(), plan).expect(201);
    expect(res.body.subscription.total_amount_paise).toBe(0);
    expect(res.body.subscription.payment_status).toBe("paid");
    expect(res.body.payment.amount_paise).toBe(0);
    expect(res.body.payment.status).toBe("paid");
  });

  it("records the remaining balance as a second payment", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const subscriptionId = sale.body.subscription.id;
    const payment = await owner
      .post(`/api/v1/subscriptions/${subscriptionId}/payments`)
      .set("x-csrf-token", ownerCsrf)
      .send({ amountPaise: 100000, mode: "UPI" })
      .expect(201);
    expect(payment.body.amount_paise).toBe(100000);

    const subscription = await ctx.prisma.subscription.findUniqueOrThrow({
      where: { id: subscriptionId }
    });
    expect(subscription.paymentStatus).toBe("paid");
    const receipt = await owner.get(`/api/v1/receipts/${payment.body.id}`).expect(200);
    expect(receipt.body.balance_paise).toBe(0);
  });

  it("rejects a payment above the outstanding balance", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const rejected = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/payments`)
      .set("x-csrf-token", deskCsrf)
      .send({ amountPaise: 100001 })
      .expect(400);
    expect(rejected.body.error.code).toBe("PAYMENT_EXCEEDS_BALANCE");
    expect(
      await ctx.prisma.payment.count({ where: { subscriptionId: sale.body.subscription.id } })
    ).toBe(1);
  });

  it("serializes two concurrent full payments so one is rejected", async () => {
    const sale = await sell({ receivedAmountPaise: 0 }).expect(201);
    const subscriptionId = sale.body.subscription.id;
    const [first, second] = await Promise.all([
      desk
        .post(`/api/v1/subscriptions/${subscriptionId}/payments`)
        .set("x-csrf-token", deskCsrf)
        .send({ amountPaise: 200000 }),
      desk
        .post(`/api/v1/subscriptions/${subscriptionId}/payments`)
        .set("x-csrf-token", deskCsrf)
        .send({ amountPaise: 200000 })
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 400]);
    expect(await ctx.prisma.payment.count({ where: { subscriptionId } })).toBe(2);
  });

  it("allocates unique receipt and invoice numbers under concurrent sales", async () => {
    const plan = await createPlan();
    const clientA = await createClient();
    const clientB = await createClient();
    const [first, second] = await Promise.all([
      sell({}, clientA, plan),
      sell({}, clientB, plan)
    ]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const receipts = new Set([first.body.payment.receipt_no, second.body.payment.receipt_no]);
    const invoices = new Set([first.body.payment.invoice_no, second.body.payment.invoice_no]);
    expect(receipts.size).toBe(2);
    expect(invoices.size).toBe(2);
  });

  it("freezes an active subscription and extends the end date", async () => {
    const sale = await sell().expect(201);
    const id = sale.body.subscription.id;
    const frozen = await desk
      .post(`/api/v1/subscriptions/${id}/freeze`)
      .set("x-csrf-token", deskCsrf)
      .send({ fromDate: addDays(today, 5), toDate: addDays(today, 11), feePaise: 500, reason: "Travel" })
      .expect(201);
    expect(frozen.body.status).toBe("frozen");
    expect(frozen.body.end_date).toBe(addDays(planEnd, 7));
    expect(frozen.body.freeze_days_used).toBe(7);
    const client = await ctx.prisma.client.findUniqueOrThrow({
      where: { id: sale.body.subscription.client_id }
    });
    expect(client.status).toBe("frozen");
    const event = await ctx.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: id, type: "freeze" }
    });
    expect(event.days).toBe(7);
    expect(event.feePaise).toBe(500);
  });

  it("rejects a freeze over the plan limit", async () => {
    const plan = await createPlan({ freezeDays: 7 });
    const sale = await sell({}, await createClient(), plan).expect(201);
    const res = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/freeze`)
      .set("x-csrf-token", deskCsrf)
      .send({ fromDate: "2026-11-10", toDate: "2026-11-17" })
      .expect(409);
    expect(res.body.error.code).toBe("FREEZE_LIMIT_EXCEEDED");
  });

  it("extends a subscription and records the event", async () => {
    const sale = await sell().expect(201);
    const id = sale.body.subscription.id;
    const extended = await desk
      .post(`/api/v1/subscriptions/${id}/extend`)
      .set("x-csrf-token", deskCsrf)
      .send({ days: 10, amountPaise: 1000, feePaise: 100, reason: "Goodwill" })
      .expect(201);
    expect(extended.body.end_date).toBe(addDays(planEnd, 10));
    expect(extended.body.status).toBe("active");
    const event = await ctx.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: id, type: "extend" }
    });
    expect(event.days).toBe(10);
    expect(event.amountPaise).toBe(1000);
  });

  it("cancels idempotently and recalculates the client", async () => {
    const sale = await sell().expect(201);
    const id = sale.body.subscription.id;
    const first = await desk
      .post(`/api/v1/subscriptions/${id}/cancel`)
      .set("x-csrf-token", deskCsrf)
      .send({ reason: "Moved" })
      .expect(201);
    expect(first.body.status).toBe("cancelled");
    const second = await desk
      .post(`/api/v1/subscriptions/${id}/cancel`)
      .set("x-csrf-token", deskCsrf)
      .send({ reason: "Moved again" })
      .expect(201);
    expect(second.body.status).toBe("cancelled");
    expect(await ctx.prisma.subscriptionEvent.count({ where: { subscriptionId: id, type: "cancel" } })).toBe(1);
    const client = await ctx.prisma.client.findUniqueOrThrow({
      where: { id: sale.body.subscription.client_id }
    });
    expect(client.status).toBe("inactive");
  });

  it("transfers a subscription to another member", async () => {
    const sale = await sell().expect(201);
    const fromClientId = sale.body.subscription.client_id as number;
    const target = await createClient(branchId, 9);
    const transferred = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/transfer`)
      .set("x-csrf-token", deskCsrf)
      .send({ toClientId: target.id, feePaise: 250 })
      .expect(201);
    expect(transferred.body.client_id).toBe(target.id);
    const from = await ctx.prisma.client.findUniqueOrThrow({ where: { id: fromClientId } });
    const to = await ctx.prisma.client.findUniqueOrThrow({ where: { id: target.id } });
    expect(from.status).toBe("inactive");
    expect(to.status).toBe("active");
    const event = await ctx.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: sale.body.subscription.id, type: "transfer" }
    });
    expect(event.newClientId).toBe(target.id);
  });

  it("changes the plan and adds the difference", async () => {
    const sale = await sell().expect(201);
    const upgrade = await createPlan({ name: "Platinum", pricePaise: 250000, discountPricePaise: 250000 });
    const changed = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/change-plan`)
      .set("x-csrf-token", deskCsrf)
      .send({ newPlanId: upgrade.id, type: "upgrade", amountPaise: 50000 })
      .expect(201);
    expect(changed.body.plan_id).toBe(upgrade.id);
    expect(changed.body.total_amount_paise).toBe(250000);
    expect(changed.body.payment_status).toBe("partial");
    const event = await ctx.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: sale.body.subscription.id, type: "upgrade" }
    });
    expect(event.newPlanId).toBe(upgrade.id);
    expect(event.amountPaise).toBe(50000);
  });

  it("renews with previous_subscription_id and keeps the old subscription", async () => {
    const plan = await createPlan();
    const sale = await sell({}, await createClient(), plan).expect(201);
    const oldId = sale.body.subscription.id;
    const renewed = await desk
      .post(`/api/v1/subscriptions/${oldId}/renew`)
      .set("x-csrf-token", deskCsrf)
      .send({})
      .expect(201);
    expect(renewed.body.subscription.id).not.toBe(oldId);
    expect(renewed.body.subscription.previous_subscription_id).toBe(oldId);
    expect(renewed.body.subscription.start_date).toBe(addMonths(today, 1));
    expect(renewed.body.payment.receipt_no).not.toBe(sale.body.payment.receipt_no);
    const old = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: oldId } });
    expect(old.status).toBe("active");
    expect(old.endDate.toISOString().slice(0, 10)).toBe(planEnd);
  });

  it("recalculates expired subscriptions by date", async () => {
    const old = await sell({ startDate: "2026-01-01" }).expect(201);
    expect(old.body.subscription.status).toBe("expired");
    const subscription = await ctx.prisma.subscription.findUniqueOrThrow({
      where: { id: old.body.subscription.id }
    });
    expect(subscription.status).toBe("expired");
    const client = await ctx.prisma.client.findUniqueOrThrow({
      where: { id: old.body.subscription.client_id }
    });
    expect(client.status).toBe("inactive");
  });

  it("denies discounting to front desk without permission", async () => {
    const res = await sell({ discountPaise: 1000 }).expect(403);
    expect(res.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("denies refunds and write-offs to front desk", async () => {
    const sale = await sell().expect(201);
    const cancel = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/cancel`)
      .set("x-csrf-token", deskCsrf)
      .send({ refundPaise: 1000 })
      .expect(403);
    expect(cancel.body.error.code).toBe("PERMISSION_DENIED");

    const writeOff = await desk
      .post("/api/v1/billing/write-offs")
      .set("x-csrf-token", deskCsrf)
      .send({ subscriptionId: sale.body.subscription.id, amountPaise: 1000 })
      .expect(403);
    expect(writeOff.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("edits a payment only for the owner", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const paymentId = sale.body.payment.id;
    await desk
      .patch(`/api/v1/payments/${paymentId}`)
      .set("x-csrf-token", deskCsrf)
      .send({ amountPaise: 150000 })
      .expect(403);
    await manager
      .patch(`/api/v1/payments/${paymentId}`)
      .set("x-csrf-token", managerCsrf)
      .send({ amountPaise: 150000 })
      .expect(403);

    const edited = await owner
      .patch(`/api/v1/payments/${paymentId}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ amountPaise: 150000, mode: "UPI" })
      .expect(200);
    expect(edited.body.amount_paise).toBe(150000);
    expect(edited.body.mode).toBe("UPI");
    const subscription = await ctx.prisma.subscription.findUniqueOrThrow({
      where: { id: sale.body.subscription.id }
    });
    expect(subscription.paymentStatus).toBe("partial");
    const receipt = await owner.get(`/api/v1/receipts/${paymentId}`).expect(200);
    expect(receipt.body.balance_paise).toBe(50000);
  });

  it("returns 404 for another branch's subscription and receipt", async () => {
    const otherPlan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId: otherBranchId,
        name: "Other",
        pricePaise: 100000,
        discountPricePaise: 100000,
        totalPricePaise: 100000
      }
    });
    const otherClient = await createClient(otherBranchId, 50);
    const otherSubscription = await ctx.prisma.subscription.create({
      data: {
        branchId: otherBranchId,
        code: "SUB-OTHER",
        clientId: otherClient.id,
        planId: otherPlan.id,
        startDate: new Date("2026-11-01"),
        endDate: new Date("2026-12-01"),
        totalAmountPaise: 100000,
        status: "active"
      }
    });
    const otherPayment = await ctx.prisma.payment.create({
      data: {
        branchId: otherBranchId,
        receiptNo: "RCPT-OTHER",
        clientId: otherClient.id,
        subscriptionId: otherSubscription.id,
        amountPaise: 10000,
        totalPaise: 100000,
        paidAt: new Date("2026-11-01")
      }
    });

    await desk
      .post(`/api/v1/subscriptions/${otherSubscription.id}/payments`)
      .set("x-csrf-token", deskCsrf)
      .send({ amountPaise: 1000 })
      .expect(404);
    await owner.get(`/api/v1/receipts/${otherPayment.id}`).expect(404);
    const listed = await owner.get("/api/v1/payments").expect(200);
    expect(listed.body.rows).toHaveLength(0);
  });

  it("lists payments with summary totals and dues", async () => {
    const sale = await sell({ receivedAmountPaise: 50000, paymentMode: "Cash" }).expect(201);
    const second = await sell(
      { receivedAmountPaise: 200000, paymentMode: "UPI" },
      await createClient(branchId, 3),
      await createPlan({ name: "Second" })
    ).expect(201);

    const payments = await owner.get("/api/v1/payments").expect(200);
    expect(payments.body.total).toBe(2);
    expect(payments.body.summary.total_paise).toBe(400000);
    expect(payments.body.summary.paid_paise).toBe(250000);
    expect(payments.body.summary.balance_paise).toBe(150000);
    expect(payments.body.mode_totals).toEqual(
      expect.arrayContaining([{ mode: "UPI", total_paise: 200000 }])
    );

    const dues = await owner.get("/api/v1/billing/dues").expect(200);
    expect(dues.body.total).toBe(1);
    expect(dues.body.rows[0].id).toBe(sale.body.subscription.id);
    expect(dues.body.rows[0].balance_paise).toBe(150000);
    expect(dues.body.total_paise).toBe(150000);
    expect(second.body.subscription.balance_paise).toBe(0);
  });
});

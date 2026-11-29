import type { INestApplication } from "@nestjs/common";
import { createHmac, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, planEndDate, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "mock_webhook_secret";

describe("gateway payments", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let otherBranchId: number;
  let owner: Agent;
  let ownerCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let otherDesk: Agent;
  let otherDeskCsrf: string;
  let clientSeq = 1;
  let defaultClient: Awaited<ReturnType<typeof createClient>>;
  let defaultPlan: Awaited<ReturnType<typeof createPlan>>;

  beforeAll(async () => {
    process.env.RAZORPAY_PROVIDER = "mock";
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
    await createUser(ctx.prisma, { branchId, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: otherBranchId, role: "front_desk", email: "other@example.com" });
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: otherDesk, csrfToken: otherDeskCsrf } = await loginAgent(app, "other@example.com"));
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
        startDate: "2026-11-05",
        ...body
      });
  }

  it("quotes dues from the outstanding balance and returns mock checkout data", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    expect(res.body.order.amount_paise).toBe(100000);
    expect(res.body.order.gateway_order_id).toMatch(/^order_mock_/);
    expect(res.body.checkout).toMatchObject({ provider: "mock", mock: true, key_id: null });
    expect(res.body.checkout.prefill.contact).toBe(defaultClient.phone);
  });

  it("quotes a renewal with tax and the next start date", async () => {
    await ctx.prisma.setting.createMany({ data: [
      { branchId, key: "cgst_rate", value: "9" },
      { branchId, key: "sgst_rate", value: "9" }
    ] });
    const sale = await sell({ startDate: addDays(todayISO(), -5) }).expect(201);
    const expectedStart = addDays(sale.body.subscription.end_date, 1);
    const expectedEnd = planEndDate(expectedStart, 1, "months");
    const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
      .expect(201);
    expect(res.body.order.amount_paise).toBe(236000);
    const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: res.body.order.id } });
    expect(order.startDate?.toISOString().slice(0, 10)).toBe(expectedStart);
    expect(order.endDate?.toISOString().slice(0, 10)).toBe(expectedEnd);
  });

  it("rejects a zero balance, a trainer, and another branch", async () => {
    const paid = await sell({ receivedAmountPaise: 200000 }).expect(201);
    await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
      .expect(400);
    await trainer.post("/api/v1/payments/orders").set("x-csrf-token", trainerCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
      .expect(403);
    await otherDesk.post("/api/v1/payments/orders").set("x-csrf-token", otherDeskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
      .expect(404);
  });

  it("rejects a balance under the 100 paise gateway minimum", async () => {
    const sale = await sell({ receivedAmountPaise: 199950 }).expect(201);
    const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(400);
    expect(res.body.error.code).toBe("PAYMENT_AMOUNT_INVALID");
  });

  it("rejects a non-INR branch for an order", async () => {
    await ctx.prisma.branch.update({ where: { id: branchId }, data: { currency: "USD" } });
    await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
      .expect(400);
  });

  it("hides an order from another branch", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await otherDesk.get(`/api/v1/payments/orders/${created.body.order.id}`).expect(404);
  });

  function capturedEvent(orderId: string, paymentId: string, amount: number) {
    return { event: "payment.captured", payload: { payment: { entity: {
      id: paymentId, order_id: orderId, amount, currency: "INR", fee: 100, tax: 18, status: "captured"
    } } } };
  }

  function subscriptionEvent(event: string, subId: string, overrides: Record<string, unknown> = {}) {
    return { event, payload: { subscription: { entity: {
      id: subId, status: event.split(".")[1], current_start: 1796085000,
      current_end: 1798677000, paid_count: 1, total_count: 121, ...overrides
    } } } };
  }

  function signed(event: unknown, eventId: string | null = randomUUID(), secret = webhookSecret) {
    const body = JSON.stringify(event);
    const signature = createHmac("sha256", secret).update(body).digest("hex");
    const req = request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
      .set("content-type", "application/json").set("x-razorpay-signature", signature);
    if (eventId) req.set("x-razorpay-event-id", eventId);
    return req.send(body);
  }

  it("captures a dues order exactly once through the ledger", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
      .set("x-csrf-token", deskCsrf).send({ outcome: "captured" }).expect(201);

    const status = await desk.get(`/api/v1/payments/orders/${created.body.order.id}`).expect(200);
    expect(status.body.order.status).toBe("paid");
    expect(status.body.receipt_no).toMatch(/^RCPT-\d{6}$/);
    const payment = await ctx.prisma.payment.findUniqueOrThrow({ where: { id: status.body.payment_id } });
    expect(payment).toMatchObject({ amountPaise: 100000, mode: "Razorpay", gatewayStatus: "captured" });
    expect(payment.invoiceNo).toMatch(/^INV-\d{6}$/);
    expect(payment.gatewayFeePaise).toBe(118);
    const sub = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: sale.body.subscription.id } });
    expect(sub.paymentStatus).toBe("paid");
    expect(await ctx.prisma.auditLog.count({ where: { action: "payment.gateway.capture" } })).toBe(1);
  });

  it("ignores the same event id and a second event with the same payment id", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
      .set("x-csrf-token", deskCsrf).send({ outcome: "captured" }).expect(201);
    const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: created.body.order.id } });
    const payment = await ctx.prisma.payment.findUniqueOrThrow({
      where: { gatewayPaymentId: order.gatewayPaymentId! }
    });
    const event = capturedEvent(order.gatewayOrderId!, payment.gatewayPaymentId!, 100000);
    await signed(event, "evt_same").expect(200);
    await signed(event, "evt_same").expect(200);
    await signed(event, "evt_other").expect(200);
    expect(await ctx.prisma.payment.count({ where: { clientId: defaultClient.id } })).toBe(2);
  });

  it("returns 400 and stores nothing for a bad or tampered signature", async () => {
    const body = JSON.stringify(capturedEvent("order_x", "pay_x", 100));
    const signature = createHmac("sha256", webhookSecret).update(body).digest("hex");
    await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
      .set("content-type", "application/json").set("x-razorpay-signature", "0".repeat(64))
      .send(body).expect(400);
    await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
      .set("content-type", "application/json").send(body).expect(400);
    await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
      .set("content-type", "application/json").set("x-razorpay-signature", signature)
      .send(JSON.stringify(capturedEvent("order_x", "pay_x", 200))).expect(400);
    expect(await ctx.prisma.webhookEvent.count()).toBe(0);
  });

  it("dedupes concurrent deliveries of the same payment", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: created.body.order.id } });
    const event = capturedEvent(order.gatewayOrderId!, "pay_concurrent", order.amountPaise);
    const [a, b] = await Promise.all([signed(event, "evt_a"), signed(event, "evt_b")]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_concurrent" } })).toBe(1);
  });

  it("moves an over-balance capture to review after a manual payment", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId, clientId: defaultClient.id, purpose: "dues",
        subscriptionId: sale.body.subscription.id, receipt: "PO-late",
        amountPaise: 100000, status: "created", gatewayOrderId: "order_late"
      }
    });
    await desk.post(`/api/v1/subscriptions/${sale.body.subscription.id}/payments`)
      .set("x-csrf-token", deskCsrf)
      .send({ amountPaise: 100000, mode: "Cash", paidAt: todayISO() }).expect(201);
    const res = await signed(capturedEvent(order.gatewayOrderId!, "pay_late", 100000), "evt_late");
    expect(res.status).toBe(200);
    expect((await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { eventId: "evt_late" } })).status)
      .toBe("needs_review");
    expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review" } })).toBe(1);
    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_late" } })).toBe(0);
  });

  it("falls back to the body hash when the event id header is missing", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: created.body.order.id } });
    const event = capturedEvent(order.gatewayOrderId!, "pay_bodyhash", order.amountPaise);
    await signed(event, null).expect(200);
    await signed(event, null).expect(200);
    expect(await ctx.prisma.webhookEvent.count({ where: { eventId: { startsWith: "body_" } } })).toBe(1);
    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_bodyhash" } })).toBe(1);
  });

  it("does not double-credit when a different body carries the same payment id", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: created.body.order.id } });
    await signed(capturedEvent(order.gatewayOrderId!, "pay_same", order.amountPaise), "evt_one").expect(200);
    await signed(capturedEvent(order.gatewayOrderId!, "pay_same", order.amountPaise - 1), "evt_two").expect(200);
    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_same" } })).toBe(1);
  });

  it("rejects a non-JSON webhook body", async () => {
    const body = "not json";
    const signature = createHmac("sha256", webhookSecret).update(body).digest("hex");
    await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
      .set("content-type", "application/json").set("x-razorpay-signature", signature)
      .send(body).expect(400);
    expect(await ctx.prisma.webhookEvent.count()).toBe(0);
  });

  it("captures a renewal order into a linked subscription", async () => {
    const sale = await sell({ startDate: addDays(todayISO(), -5) }).expect(201);
    const expectedStart = addDays(sale.body.subscription.end_date, 1);
    const expectedEnd = planEndDate(expectedStart, 1, "months");
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
      .expect(201);
    await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
      .set("x-csrf-token", deskCsrf).send({ outcome: "captured" }).expect(201);

    const rows = await ctx.prisma.subscription.findMany({
      where: { clientId: defaultClient.id }, orderBy: { id: "asc" }
    });
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      previousSubscriptionId: sale.body.subscription.id,
      totalAmountPaise: 200000,
      paymentStatus: "paid"
    });
    expect(rows[1].startDate.toISOString().slice(0, 10)).toBe(expectedStart);
    expect(rows[1].endDate.toISOString().slice(0, 10)).toBe(expectedEnd);
  });

  it("records a partial capture and opens one partial task", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await signed(capturedEvent(created.body.order.gateway_order_id, "pay_partial", 40000), "evt_partial")
      .expect(200);

    const sub = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: sale.body.subscription.id } });
    expect(sub.paymentStatus).toBe("partial");
    const payment = await ctx.prisma.payment.findUniqueOrThrow({ where: { gatewayPaymentId: "pay_partial" } });
    expect(payment.amountPaise).toBe(40000);
    expect(await ctx.prisma.staffTask.count({ where: { kind: "partial_payment", status: "open" } })).toBe(1);
  });

  it("reviews an overpayment without allocating it", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await signed(capturedEvent(created.body.order.gateway_order_id, "pay_over", 100001), "evt_over")
      .expect(200);
    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_over" } })).toBe(0);
    expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review" } })).toBe(1);
  });

  it("opens one dunning task on failure and closes it on capture", async () => {
    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    const id = created.body.order.id;
    await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
      .send({ outcome: "failed" }).expect(201);
    await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
      .send({ outcome: "failed" }).expect(201);

    const tasks = await ctx.prisma.staffTask.findMany({ where: { kind: "payment_failed" } });
    expect(tasks).toHaveLength(1);
    expect(tasks[0].status).toBe("open");
    expect(tasks[0].dueDate?.toISOString().slice(0, 10)).toBe(addDays(todayISO(), 2));
    expect((await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id } })).status).toBe("failed");
    expect(await ctx.prisma.payment.count({ where: { subscriptionId: sale.body.subscription.id } })).toBe(1);

    await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
      .send({ outcome: "captured" }).expect(201);
    expect((await ctx.prisma.staffTask.findUniqueOrThrow({ where: { id: tasks[0].id } })).status).toBe("done");
  });

  it("round-trips dunning_retry_days and uses it for the due date", async () => {
    const updated = await owner.patch("/api/v1/billing/settings").set("x-csrf-token", ownerCsrf)
      .send({ cgstRate: 0, sgstRate: 0, expiringDays: 7, freezeMaxDays: 30,
        receiptPrefix: "RCPT", invoicePrefix: "INV", dunningRetryDays: 5 })
      .expect(200);
    expect(updated.body.dunning_retry_days).toBe(5);

    const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
    const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
      .expect(201);
    await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
      .set("x-csrf-token", deskCsrf).send({ outcome: "failed" }).expect(201);
    const task = await ctx.prisma.staffTask.findFirstOrThrow({ where: { kind: "payment_failed" } });
    expect(task.dueDate?.toISOString().slice(0, 10)).toBe(addDays(todayISO(), 5));
  });

  it("creates a mandate, caches the gateway plan, and reuses an open mandate", async () => {
    const first = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    expect(first.body.mandate.gateway_subscription_id).toMatch(/^sub_mock_/);
    expect(first.body.mandate.short_url).toMatch(/^https:\/\/rzp\.io\/mock\//);
    expect(first.body.mandate.amount_paise).toBe(200000);
    const plan = await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } });
    expect(plan.gatewayPlanId).toMatch(/^plan_mock_/);

    const second = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    expect(second.body.mandate.id).toBe(first.body.mandate.id);
    expect(await ctx.prisma.gatewaySubscription.count()).toBe(1);

    const list = await desk.get(`/api/v1/payments/mandates?clientId=${defaultClient.id}`).expect(200);
    expect(list.body.rows).toHaveLength(1);
  });

  it("rejects a 6-day plan and an amount above the UPI cap before calling the provider", async () => {
    const short = await createPlan({ tenureValue: 6, tenureUnit: "days" });
    await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: short.id }).expect(400);
    expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: short.id } })).gatewayPlanId)
      .toBeNull();

    const expensive = await createPlan({ pricePaise: 10000001, discountPricePaise: 10000001 });
    await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: expensive.id }).expect(400);
    expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: expensive.id } })).gatewayPlanId)
      .toBeNull();
  });

  it("rejects a non-INR branch", async () => {
    await ctx.prisma.branch.update({ where: { id: branchId }, data: { currency: "USD" } });
    await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(400);
  });

  it("rejects a front desk user from another branch", async () => {
    await otherDesk.post("/api/v1/payments/mandates").set("x-csrf-token", otherDeskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(404);
    await otherDesk.get(`/api/v1/payments/mandates?clientId=${defaultClient.id}`).expect(404);
  });

  it("charges a mandate into one renewal and payment", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    const event = { event: "subscription.charged", payload: {
      subscription: { entity: { id: subId, status: "active", current_start: 1796085000,
        current_end: 1798677000, paid_count: 1, total_count: 121 } },
      payment: { entity: { id: "pay_charge_1", subscription_id: subId, amount: 200000,
        currency: "INR", fee: 236, tax: 36, status: "captured" } }
    } };
    await signed(event, "evt_charge").expect(200);
    await signed(event, "evt_charge").expect(200);
    await signed({ ...event, payload: { ...event.payload,
      payment: { entity: { ...event.payload.payment.entity, id: "pay_charge_1" } } } }, "evt_charge_2")
      .expect(200);

    expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_charge_1" } })).toBe(1);
    expect(await ctx.prisma.subscription.count({ where: { clientId: defaultClient.id } })).toBe(1);
    const row = await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } });
    expect(row).toMatchObject({ status: "active", paidCount: 1 });
  });

  it("halts a mandate with one task and cancels without another", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed(subscriptionEvent("subscription.halted", subId), "evt_halt").expect(200);
    await signed(subscriptionEvent("subscription.halted", subId), "evt_halt_2").expect(200);
    expect(await ctx.prisma.staffTask.count({ where: { kind: "autopay_halted", status: "open" } })).toBe(1);
    expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
      .toBe("halted");

    await signed(subscriptionEvent("subscription.cancelled", subId), "evt_cancel").expect(200);
    expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
      .toBe("cancelled");
  });

  it("updates mandate dates on authentication without a payment", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed(subscriptionEvent("subscription.authenticated", subId), "evt_auth").expect(200);

    const row = await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } });
    expect(row.status).toBe("authenticated");
    expect(row.currentStart.toISOString().slice(0, 10))
      .toBe(todayISO(new Date(1796085000 * 1000)));
    expect(row.currentEnd.toISOString().slice(0, 10))
      .toBe(todayISO(new Date(1798677000 * 1000)));
    expect(await ctx.prisma.payment.count()).toBe(0);
  });

  it("closes the halt task when the mandate resumes", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed(subscriptionEvent("subscription.halted", subId), "evt_halt_resume").expect(200);
    await signed(subscriptionEvent("subscription.resumed", subId), "evt_resume").expect(200);

    expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
      .toBe("resumed");
    expect(await ctx.prisma.staffTask.count({ where: { kind: "autopay_halted", status: "open" } })).toBe(0);
  });

  it("dedupes the halt task for a pending mandate", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed(subscriptionEvent("subscription.pending", subId), "evt_pending").expect(200);
    await signed(subscriptionEvent("subscription.halted", subId), "evt_pending_halt").expect(200);

    expect(await ctx.prisma.staffTask.count({ where: { kind: "autopay_halted", status: "open" } })).toBe(1);
  });

  it("opens one dunning task for a failed mandate charge", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    const event = { event: "payment.failed", payload: { payment: { entity: {
      id: "pay_fail_1", subscription_id: subId, amount: 200000, currency: "INR",
      status: "failed", error_description: "Insufficient funds"
    } } } };
    await signed(event, "evt_fail_1").expect(200);
    await signed(event, "evt_fail_2").expect(200);

    expect(await ctx.prisma.staffTask.count({ where: { kind: "payment_failed", status: "open" } })).toBe(1);
    expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
      .toBe("created");
    expect(await ctx.prisma.payment.count()).toBe(0);
  });

  it("closes the failed-charge task when a later mandate charge succeeds", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed({ event: "payment.failed", payload: { payment: { entity: {
      id: "pay_fail_then_ok", subscription_id: subId, amount: 200000, currency: "INR",
      status: "failed", error_description: "Insufficient funds"
    } } } }, "evt_fail_then_ok").expect(200);
    expect(await ctx.prisma.staffTask.count({ where: { kind: "payment_failed", status: "open" } })).toBe(1);

    await signed({
      event: "subscription.charged",
      payload: {
        subscription: { entity: { id: subId, status: "active", current_start: 1796085000,
          current_end: 1798677000, paid_count: 1, total_count: 121 } },
        payment: { entity: { id: "pay_ok_after_fail", subscription_id: subId, amount: 200000,
          currency: "INR", fee: 236, tax: 36, status: "captured" } }
      }
    }, "evt_charge_after_fail").expect(200);

    expect(await ctx.prisma.staffTask.count({ where: { kind: "payment_failed", status: "open" } })).toBe(0);
  });

  it("ignores a late failure for a payment that already succeeded", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    const subId = mandate.body.mandate.gateway_subscription_id;
    await signed({
      event: "subscription.charged",
      payload: {
        subscription: { entity: { id: subId, status: "active", current_start: 1796085000,
          current_end: 1798677000, paid_count: 1, total_count: 121 } },
        payment: { entity: { id: "pay_late_fail", subscription_id: subId, amount: 200000,
          currency: "INR", fee: 236, tax: 36, status: "captured" } }
      }
    }, "evt_charge_late_fail").expect(200);

    await signed({ event: "payment.failed", payload: { payment: { entity: {
      id: "pay_late_fail", subscription_id: subId, amount: 200000, currency: "INR",
      status: "failed", error_description: "Insufficient funds"
    } } } }, "evt_late_fail").expect(200);

    expect(await ctx.prisma.staffTask.count({ where: { kind: "payment_failed" } })).toBe(0);
  });

  it("stores a refund and opens one review task without touching the ledger", async () => {
    const sale = await sell({ receivedAmountPaise: 200000 }).expect(201);
    const payment = await ctx.prisma.payment.findFirstOrThrow({ where: { subscriptionId: sale.body.subscription.id } });
    const event = { event: "refund.created", payload: { refund: { entity: {
      id: "rfnd_1", payment_id: payment.gatewayPaymentId ?? "pay_manual", amount: 5000,
      status: "processed", notes: { branch_id: String(branchId) }
    } } } };
    await signed(event, "evt_refund").expect(200);
    await signed(event, "evt_refund").expect(200);
    expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review", status: "open" } })).toBe(1);
    expect(await ctx.prisma.payment.count()).toBe(1);
  });

  it("stores an unknown event as ignored", async () => {
    await signed({ event: "payment.authorized", payload: {} }, "evt_unknown").expect(200);
    expect((await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { eventId: "evt_unknown" } })).status)
      .toBe("ignored");
  });

  it("clears the cached gateway plan when the price or tenure changes", async () => {
    const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    expect(mandate.body.mandate.id).toBeTypeOf("number");

    await owner.patch(`/api/v1/plans/${defaultPlan.id}`).set("x-csrf-token", ownerCsrf)
      .send({ name: "Gold", pricePaise: 250000, discountPricePaise: 250000,
        tenureValue: 2, tenureUnit: "months" }).expect(200);
    expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } })).gatewayPlanId)
      .toBeNull();
  });

  it("clears branch gateway plans when a tax rate changes", async () => {
    await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
      .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
    await owner.patch("/api/v1/billing/settings").set("x-csrf-token", ownerCsrf)
      .send({ cgstRate: 9, sgstRate: 9, expiringDays: 7, freezeMaxDays: 30,
        receiptPrefix: "RCPT", invoicePrefix: "INV", dunningRetryDays: 2 }).expect(200);
    expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } })).gatewayPlanId)
      .toBeNull();
  });
});

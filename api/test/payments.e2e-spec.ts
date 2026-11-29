import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, planEndDate, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("gateway payments", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let otherBranchId: number;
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
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: otherBranchId, role: "front_desk", email: "other@example.com" });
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
});

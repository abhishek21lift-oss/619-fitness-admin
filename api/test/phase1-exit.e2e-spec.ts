import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, planEndDate, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("Phase 1 exit scenario", () => {
  const today = todayISO();
  const saleStart = addDays(today, -15);
  const renewalEnd = planEndDate(today, 1, "months");
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let planId: number;
  let desk: Agent;
  let csrf: string;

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
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    ({ agent: desk, csrfToken: csrf } = await loginAgent(app, "desk@example.com"));
    const plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId,
        name: "Monthly",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000,
        tenureValue: 1,
        tenureUnit: "months"
      }
    });
    planId = plan.id;
  });

  function createMember(phone = "9000000001") {
    return desk
      .post("/api/v1/members")
      .set("x-csrf-token", csrf)
      .send({ firstName: "Exit", lastName: "Scenario", phone });
  }

  it("runs the member, sale, payment, renewal, freeze and receipt flow", async () => {
    const member = await createMember().expect(201);
    expect(member.body.member.code).toMatch(/^YDL-\d{9}$/);
    expect(member.body.member.status).toBe("enquiry");

    const sale = await desk
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", csrf)
      .send({
        clientId: member.body.member.id,
        planId,
        startDate: saleStart,
        sellingPricePaise: 200000,
        receivedAmountPaise: 100000
      })
      .expect(201);
    expect(sale.body.subscription.status).toBe("active");
    expect(sale.body.subscription.total_amount_paise).toBe(200000);
    expect(sale.body.subscription.balance_paise).toBe(100000);
    expect(sale.body.payment.receipt_no).toMatch(/^RCPT-\d{6}$/);

    const payment = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/payments`)
      .set("x-csrf-token", csrf)
      .send({ amountPaise: 100000, paidAt: saleStart })
      .expect(201);
    expect(payment.body.amount_paise).toBe(100000);

    const renewed = await desk
      .post(`/api/v1/subscriptions/${sale.body.subscription.id}/renew`)
      .set("x-csrf-token", csrf)
      .send({ planId, startDate: today, receivedAmountPaise: 200000 })
      .expect(201);
    expect(renewed.body.subscription.previous_subscription_id).toBe(sale.body.subscription.id);
    expect(renewed.body.subscription.start_date).toBe(today);
    expect(renewed.body.subscription.end_date).toBe(renewalEnd);
    expect(renewed.body.subscription.balance_paise).toBe(0);

    const frozen = await desk
      .post(`/api/v1/subscriptions/${renewed.body.subscription.id}/freeze`)
      .set("x-csrf-token", csrf)
      .send({ fromDate: addDays(today, 5), toDate: addDays(today, 11), reason: "Travel" })
      .expect(201);
    expect(frozen.body.status).toBe("frozen");
    expect(frozen.body.end_date).toBe(addDays(renewalEnd, 7));
    expect(frozen.body.freeze_days_used).toBe(7);
    const freezeEvent = await ctx.prisma.subscriptionEvent.findFirstOrThrow({
      where: { subscriptionId: renewed.body.subscription.id, type: "freeze" }
    });
    expect(freezeEvent.fromDate.toISOString().slice(0, 10)).toBe(addDays(today, 5));
    expect(freezeEvent.toDate.toISOString().slice(0, 10)).toBe(addDays(today, 11));

    const receipt = await desk.get(`/api/v1/receipts/${renewed.body.payment.id}`).expect(200);
    expect(receipt.body.payment.receipt_no).toMatch(/^RCPT-\d{6}$/);
    expect(receipt.body.subscription.plan_name).toBe("Monthly");
    expect(receipt.body.payments).toHaveLength(1);
    expect(receipt.body.balance_paise).toBe(0);

    const detail = await desk.get(`/api/v1/members/${member.body.member.id}`).expect(200);
    expect(detail.body.subscriptions).toHaveLength(2);
    expect(detail.body.member.status).toBe("frozen");

    const dues = await desk.get("/api/v1/billing/dues").expect(200);
    expect(dues.body.total_paise).toBe(0);
  });

  it("enforces the front-desk money restrictions end to end", async () => {
    const member = await createMember().expect(201);
    const clientId = member.body.member.id as number;

    const discount = await desk
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", csrf)
      .send({ clientId, planId, startDate: today, discountPaise: 1000 })
      .expect(403);
    expect(discount.body.error.code).toBe("PERMISSION_DENIED");
    expect(await ctx.prisma.subscription.count({ where: { clientId } })).toBe(0);

    const planEdit = await desk
      .patch(`/api/v1/plans/${planId}`)
      .set("x-csrf-token", csrf)
      .send({ name: "Monthly" })
      .expect(403);
    expect(planEdit.body.error.code).toBe("PERMISSION_DENIED");
    expect(
      (await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: planId } })).pricePaise
    ).toBe(200000);

    const sale = await desk
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", csrf)
      .send({ clientId, planId, startDate: today, receivedAmountPaise: 100000 })
      .expect(201);
    const subscriptionId = sale.body.subscription.id as number;
    const paymentId = sale.body.payment.id as number;

    const refund = await desk
      .post(`/api/v1/subscriptions/${subscriptionId}/cancel`)
      .set("x-csrf-token", csrf)
      .send({ refundPaise: 1000 })
      .expect(403);
    expect(refund.body.error.code).toBe("PERMISSION_DENIED");
    expect(
      (await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: subscriptionId } })).status
    ).toBe("active");
    expect(await ctx.prisma.subscriptionEvent.count({ where: { subscriptionId } })).toBe(0);

    const writeOff = await desk
      .post("/api/v1/billing/write-offs")
      .set("x-csrf-token", csrf)
      .send({ subscriptionId, amountPaise: 1000 })
      .expect(403);
    expect(writeOff.body.error.code).toBe("PERMISSION_DENIED");
    expect(await ctx.prisma.writeOff.count()).toBe(0);
    expect((await desk.get("/api/v1/billing/dues").expect(200)).body.total_paise).toBe(100000);

    const paymentEdit = await desk
      .patch(`/api/v1/payments/${paymentId}`)
      .set("x-csrf-token", csrf)
      .send({ amountPaise: 150000 })
      .expect(403);
    expect(paymentEdit.body.error.code).toBe("PERMISSION_DENIED");
    expect(
      (await ctx.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).amountPaise
    ).toBe(100000);
    expect((await desk.get("/api/v1/billing/dues").expect(200)).body.total_paise).toBe(100000);
  });
});

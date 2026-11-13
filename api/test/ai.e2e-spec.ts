import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("ai", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let otherBranchId: number;
  let owner: Agent;
  let ownerCsrf: string;
  let manager: Agent;
  let managerCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let ownerB: Agent;
  let today: string;
  let seq = 1;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 1;
    today = todayISO();
    await clearAiKeys();
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    const other = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    branchId = branch.id;
    otherBranchId = other.id;
    await createUser(ctx.prisma, { branchId, role: "owner", email: "owner@example.com" });
    await createUser(ctx.prisma, { branchId, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, {
      branchId: otherBranchId,
      role: "owner",
      email: "owner-b@example.com"
    });
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerB } = await loginAgent(app, "owner-b@example.com"));
  });

  async function clearAiKeys() {
    const keys = await ctx.redis.keys("ai:*");
    if (keys.length) await ctx.redis.del(...keys);
  }

  async function createClient(branch = branchId) {
    const n = seq++;
    return ctx.prisma.client.create({
      data: {
        branchId: branch,
        code: `C-${branch}-${n}`,
        firstName: `Member${n}`,
        lastName: "Test",
        phone: `9000000${String(n).padStart(3, "0")}`
      }
    });
  }

  async function createPlan(branch = branchId) {
    return ctx.prisma.membershipPlan.create({
      data: {
        branchId: branch,
        name: `Plan-${seq++}`,
        pricePaise: 100000,
        totalPricePaise: 100000
      }
    });
  }

  async function createSubscription(
    clientId: number,
    planId: number,
    overrides: {
      branchId?: number;
      startDate?: Date;
      endDate?: Date;
      status?: string;
      totalAmountPaise?: number;
    } = {}
  ) {
    return ctx.prisma.subscription.create({
      data: {
        branchId,
        code: `SUB-${seq++}`,
        clientId,
        planId,
        startDate: dateOnly(addDays(today, -10)),
        endDate: dateOnly(addDays(today, 20)),
        status: "active",
        totalAmountPaise: 100000,
        ...overrides
      }
    });
  }

  async function createPayment(
    clientId: number,
    overrides: {
      branchId?: number;
      subscriptionId?: number;
      amountPaise?: number;
      paidAt?: Date;
      status?: string;
      nextDueDate?: Date;
    } = {}
  ) {
    return ctx.prisma.payment.create({
      data: {
        branchId,
        receiptNo: `RCPT-${seq++}`,
        clientId,
        amountPaise: 10000,
        paidAt: dateOnly(today),
        status: "paid",
        mode: "Cash",
        ...overrides
      }
    });
  }

  async function createFollowup(
    clientId: number,
    overrides: {
      branchId?: number;
      dueDate?: Date;
      status?: string;
      type?: string;
      enquiryId?: number;
    } = {}
  ) {
    return ctx.prisma.followup.create({
      data: {
        branchId,
        clientId,
        dueDate: dateOnly(today),
        type: "Renewal",
        status: "open",
        ...overrides
      }
    });
  }

  it("counts one latest active subscription per client inside expiring_days", async () => {
    await ctx.prisma.setting.create({ data: { branchId, key: "expiring_days", value: "3" } });
    const plan = await createPlan();

    const inside = await createClient();
    await createSubscription(inside.id, plan.id, { endDate: dateOnly(addDays(today, 3)) });

    const outside = await createClient();
    await createSubscription(outside.id, plan.id, { endDate: dateOnly(addDays(today, 10)) });

    const shadowed = await createClient();
    await createSubscription(shadowed.id, plan.id, { endDate: dateOnly(addDays(today, 2)) });
    await createSubscription(shadowed.id, plan.id, { endDate: dateOnly(addDays(today, 10)) });

    const cancelled = await createClient();
    await createSubscription(cancelled.id, plan.id, {
      endDate: dateOnly(addDays(today, 2)),
      status: "cancelled"
    });

    const other = await createClient(otherBranchId);
    const otherPlan = await createPlan(otherBranchId);
    await createSubscription(other.id, otherPlan.id, {
      branchId: otherBranchId,
      endDate: dateOnly(addDays(today, 2))
    });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.expiring).toBe(1);
    expect(res.body.counts.overdue_balance).toBe(0);
    expect(res.body.buckets.expiring).toEqual([
      {
        client_id: inside.id,
        name: `${inside.firstName} ${inside.lastName}`,
        plan_name: plan.name,
        end_date: addDays(today, 3),
        days_left: 3
      }
    ]);
    expect(res.body.buckets.overdue_balance).toEqual([]);
    expect(res.body.tasks).toEqual([]);
    expect(res.body.briefing).toBeNull();
  });

  it("returns the full count but at most 8 rows per bucket", async () => {
    await ctx.prisma.setting.create({ data: { branchId, key: "expiring_days", value: "9" } });
    const plan = await createPlan();
    for (let index = 1; index <= 9; index += 1) {
      const member = await createClient();
      await createSubscription(member.id, plan.id, {
        endDate: dateOnly(addDays(today, index))
      });
    }

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.expiring).toBe(9);
    expect(res.body.buckets.expiring).toHaveLength(8);
    expect(res.body.buckets.expiring.map((row: { days_left: number }) => row.days_left)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8
    ]);
  });

  it("enforces auth and AI roles", async () => {
    await request(app.getHttpServer()).get("/api/v1/ai/today").expect(401);
    await trainer.get("/api/v1/ai/today").expect(403);
    await desk.get("/api/v1/ai/today").expect(200);
  });

  it("marks a balance overdue only when its due date has passed", async () => {
    const plan = await createPlan();

    const pastDue = await createClient();
    const pastSub = await createSubscription(pastDue.id, plan.id);
    await createPayment(pastDue.id, {
      subscriptionId: pastSub.id,
      amountPaise: 40000,
      nextDueDate: dateOnly(addDays(today, -1))
    });

    const futureDue = await createClient();
    const futureSub = await createSubscription(futureDue.id, plan.id);
    await createPayment(futureDue.id, {
      subscriptionId: futureSub.id,
      amountPaise: 40000,
      nextDueDate: dateOnly(addDays(today, 5))
    });

    const ended = await createClient();
    await createSubscription(ended.id, plan.id, {
      endDate: dateOnly(addDays(today, -2)),
      totalAmountPaise: 100000
    });

    const paidOff = await createClient();
    const paidSub = await createSubscription(paidOff.id, plan.id);
    await createPayment(paidOff.id, { subscriptionId: paidSub.id, amountPaise: 100000 });

    const cancelled = await createClient();
    const cancelledSub = await createSubscription(cancelled.id, plan.id, {
      endDate: dateOnly(addDays(today, -2)),
      status: "cancelled"
    });
    await createPayment(cancelled.id, { subscriptionId: cancelledSub.id, amountPaise: 1 });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.overdue_balance).toBe(2);
    expect(res.body.buckets.overdue_balance).toEqual([
      expect.objectContaining({ client_id: ended.id, balance_paise: 100000, due_date: addDays(today, -2) }),
      expect.objectContaining({ client_id: pastDue.id, balance_paise: 60000, due_date: addDays(today, -1) })
    ]);
  });

  it("uses the latest non-cancelled payment that has a next due date", async () => {
    const plan = await createPlan();
    const member = await createClient();
    const subscription = await createSubscription(member.id, plan.id);
    await createPayment(member.id, {
      subscriptionId: subscription.id,
      amountPaise: 20000,
      nextDueDate: dateOnly(addDays(today, -5))
    });
    await createPayment(member.id, {
      subscriptionId: subscription.id,
      amountPaise: 20000,
      nextDueDate: dateOnly(addDays(today, 5))
    });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.overdue_balance).toBe(0);
  });

  it("lists open follow-ups due today or earlier", async () => {
    const member = await createClient();
    await createFollowup(member.id, { dueDate: dateOnly(addDays(today, -1)), type: "Renewal" });
    await createFollowup(member.id, { dueDate: dateOnly(today), type: "Enquiry" });
    await createFollowup(member.id, { dueDate: dateOnly(addDays(today, 2)) });
    await createFollowup(member.id, { dueDate: dateOnly(today), status: "done" });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.followups_due).toBe(2);
    expect(res.body.buckets.followups_due.map((row: { type: string }) => row.type)).toEqual([
      "Renewal",
      "Enquiry"
    ]);
  });
});

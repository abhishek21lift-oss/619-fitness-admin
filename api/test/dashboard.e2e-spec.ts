import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("dashboard", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let otherBranchId: number;
  let desk: Agent;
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
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    const other = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    branchId = branch.id;
    otherBranchId = other.id;
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, {
      branchId: otherBranchId,
      role: "owner",
      email: "owner-b@example.com"
    });
    ({ agent: desk } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerB } = await loginAgent(app, "owner-b@example.com"));
  });

  async function createClient(
    branch = branchId,
    overrides: { status?: string; dob?: Date; createdAt?: Date } = {}
  ) {
    const n = seq++;
    return ctx.prisma.client.create({
      data: {
        branchId: branch,
        code: `C-${branch}-${n}`,
        firstName: `Member${n}`,
        lastName: "Test",
        phone: `9000000${String(n).padStart(3, "0")}`,
        ...overrides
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
      previousSubscriptionId?: number;
      sessionsTotal?: number;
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
    overrides: { branchId?: number; dueDate?: Date; status?: string } = {}
  ) {
    return ctx.prisma.followup.create({
      data: {
        branchId,
        clientId,
        dueDate: dateOnly(today),
        status: "open",
        ...overrides
      }
    });
  }

  async function createAttendance(
    clientId: number,
    overrides: { branchId?: number; checkinAt?: Date } = {}
  ) {
    return ctx.prisma.attendance.create({
      data: {
        branchId,
        clientId,
        checkinAt: new Date(`${today}T06:00:00.000Z`),
        ...overrides
      }
    });
  }

  it("requires authentication", async () => {
    await request(app.getHttpServer()).get("/api/v1/dashboard?range=today").expect(401);
  });

  it("counts active members from subscriptions, not the client cache", async () => {
    await createClient(branchId, { status: "active" });
    const member = await createClient();
    const plan = await createPlan();
    await createSubscription(member.id, plan.id);

    const res = await desk.get("/api/v1/dashboard?range=today").expect(200);
    expect(res.body.stats.activeClients).toBe(1);
  });

  it("zero-fills the revenue and check-in series", async () => {
    const member = await createClient();
    const plan = await createPlan();
    const subscription = await createSubscription(member.id, plan.id);
    await createPayment(member.id, { subscriptionId: subscription.id, amountPaise: 5000 });
    await createPayment(member.id, {
      subscriptionId: subscription.id,
      amountPaise: 2000,
      paidAt: dateOnly(addDays(today, -3))
    });
    await createPayment(member.id, {
      subscriptionId: subscription.id,
      amountPaise: 9000,
      status: "cancelled"
    });
    await createAttendance(member.id);

    const res = await desk.get("/api/v1/dashboard?range=7").expect(200);
    const revenue = res.body.series.revenue as Array<{ date: string; amount_paise: number }>;
    const checkins = res.body.series.checkins as Array<{ date: string; count: number }>;

    expect(res.body.from).toBe(addDays(today, -6));
    expect(res.body.to).toBe(today);
    expect(res.body.preset).toBe("7");
    expect(revenue).toHaveLength(7);
    expect(checkins).toHaveLength(7);
    expect(revenue.map((point) => point.date)).toEqual(
      Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
    );
    expect(revenue.map((point) => point.amount_paise)).toEqual([0, 0, 0, 2000, 0, 0, 5000]);
    expect(checkins.map((point) => point.count)).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });

  it("returns expiring members inside the settings window", async () => {
    await ctx.prisma.setting.create({
      data: { branchId, key: "expiring_days", value: "3" }
    });
    const plan = await createPlan();
    const inside = await createClient();
    const outside = await createClient();
    await createSubscription(inside.id, plan.id, { endDate: dateOnly(addDays(today, 3)) });
    await createSubscription(outside.id, plan.id, { endDate: dateOnly(addDays(today, 10)) });

    const res = await desk.get("/api/v1/dashboard?range=today").expect(200);
    expect(res.body.stats.expiringDays).toBe(3);
    expect(res.body.stats.expiring).toBe(1);
    expect(res.body.expiring).toHaveLength(1);
    expect(res.body.expiring[0]).toMatchObject({
      first_name: inside.firstName,
      last_name: inside.lastName,
      phone: inside.phone,
      plan_name: plan.name,
      end_date: addDays(today, 3)
    });
  });

  it("returns the legacy stats keys as numbers", async () => {
    const res = await desk.get("/api/v1/dashboard?range=today").expect(200);
    const keys = [
      "activeClients",
      "collected",
      "pendingPayments",
      "checkins",
      "expiring",
      "openFollowups",
      "totalClients",
      "newClients",
      "expiringDays",
      "frozenClients",
      "inactiveClients",
      "totalEnquiries",
      "openEnquiries",
      "renewals",
      "upgrades",
      "appointments",
      "classes",
      "birthdays",
      "anniversaries",
      "liveInstalls",
      "activePt",
      "expiredPt",
      "pendingRenewals",
      "expiredSubscriptions",
      "todaySale"
    ];
    for (const key of keys) {
      expect(typeof res.body.stats[key], key).toBe("number");
    }
    expect(res.body.stats.todaySale).toBe(res.body.stats.collected);
    expect(res.body.stats.expiringDays).toBe(7);
  });

  it("scopes every list to the session branch", async () => {
    const planA = await createPlan(branchId);
    const memberA = await createClient(branchId);
    const subscriptionA = await createSubscription(memberA.id, planA.id, {
      endDate: dateOnly(addDays(today, 2))
    });
    await createPayment(memberA.id, { subscriptionId: subscriptionA.id, amountPaise: 10000 });
    await createFollowup(memberA.id);

    const planB = await createPlan(otherBranchId);
    const memberB = await createClient(otherBranchId);
    const subscriptionB = await createSubscription(memberB.id, planB.id, {
      branchId: otherBranchId,
      endDate: dateOnly(addDays(today, 2)),
      totalAmountPaise: 50000
    });
    await createPayment(memberB.id, {
      branchId: otherBranchId,
      subscriptionId: subscriptionB.id,
      amountPaise: 2000
    });
    await createFollowup(memberB.id, { branchId: otherBranchId });

    const res = await ownerB.get("/api/v1/dashboard?range=today").expect(200);
    expect(res.body.stats.collected).toBe(2000);
    expect(res.body.stats.pendingPayments).toBe(48000);
    expect(res.body.stats.checkins).toBe(0);
    expect(res.body.recentPayments).toHaveLength(1);
    expect(res.body.recentPayments[0].first_name).toBe(memberB.firstName);
    expect(res.body.expiring).toHaveLength(1);
    expect(res.body.expiring[0].first_name).toBe(memberB.firstName);
    expect(res.body.followups).toHaveLength(1);
    expect(res.body.followups[0].first_name).toBe(memberB.firstName);
  });

  it("validates custom ranges", async () => {
    const missing = await desk.get("/api/v1/dashboard?range=custom").expect(400);
    expect(missing.body.error.code).toBe("VALIDATION_FAILED");
    expect(missing.body.error.fields.from).toBeTruthy();
    expect(missing.body.error.fields.to).toBeTruthy();

    const inverted = await desk
      .get(`/api/v1/dashboard?range=custom&from=${addDays(today, 1)}&to=${today}`)
      .expect(400);
    expect(inverted.body.error.fields.from).toBeTruthy();

    const custom = await desk
      .get(`/api/v1/dashboard?range=custom&from=${addDays(today, -2)}&to=${today}`)
      .expect(200);
    expect(custom.body).toMatchObject({ from: addDays(today, -2), to: today, preset: "custom" });
  });

  it("ignores from and to for preset ranges", async () => {
    const res = await desk
      .get(`/api/v1/dashboard?range=today&from=${addDays(today, -30)}&to=${addDays(today, -20)}`)
      .expect(200);
    expect(res.body.from).toBe(today);
    expect(res.body.to).toBe(today);
    expect(res.body.preset).toBe("today");
  });

  it("denies trainers", async () => {
    await createUser(ctx.prisma, { branchId, role: "trainer", email: "trainer@example.com" });
    const { agent } = await loginAgent(app, "trainer@example.com");
    const res = await agent.get("/api/v1/dashboard?range=today").expect(403);
    expect(res.body.error.code).toBe("PERMISSION_DENIED");
  });
});

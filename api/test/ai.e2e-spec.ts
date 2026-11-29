import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
    ({ agent: manager } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerB } = await loginAgent(app, "owner-b@example.com"));
  });

  afterEach(() => {
    process.env.AI_PROVIDER = "mock";
    process.env.AI_DAILY_QUOTA = "20";
    process.env.AI_MONTHLY_BUDGET_PAISE = "50000";
    process.env.AI_INPUT_PRICE_PAISE_PER_1K = "0";
    process.env.AI_OUTPUT_PRICE_PAISE_PER_1K = "0";
  });

  async function clearAiKeys() {
    const keys = await ctx.redis.keys("ai:*");
    if (keys.length) await ctx.redis.del(...keys);
  }

  function events(res: { text?: string; body: unknown }): Array<Record<string, unknown>> {
    const text = res.text ?? (res.body as Buffer).toString();
    return text
      .split("\n\n")
      .map((frame) => frame.split("\n").find((line) => line.startsWith("data:"))?.slice(5).trim())
      .filter((data): data is string => Boolean(data))
      .map((data) => JSON.parse(data) as Record<string, unknown>);
  }

  async function createClient(branch = branchId) {
    const n = seq++;
    return ctx.prisma.client.create({
      data: {
        branchId: branch,
        code: `C-${branch}-${n}`,
        firstName: `Member${n}`,
        lastName: "Test",
        phone: `9000000${String(n).padStart(3, "0")}`,
        email: `member${n}@example.com`,
        address1: "1 Test Street",
        notes: "Private note"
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

  async function createEnquiry(
    clientId: number,
    overrides: { branchId?: number; date?: Date; status?: string } = {}
  ) {
    return ctx.prisma.enquiry.create({
      data: {
        branchId,
        clientId,
        code: `ENQ-${seq++}`,
        date: dateOnly(today),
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

  async function createTask(overrides: {
    title: string;
    kind: string;
    status?: string;
    dueDate?: Date;
    body?: string;
  }) {
    return ctx.prisma.staffTask.create({
      data: { branchId, status: "open", ...overrides }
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
    await manager.get("/api/v1/ai/today").expect(200);
    await owner.get("/api/v1/ai/today").expect(200);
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

  it("lists open enquiries older than 3 days with no completed follow-up", async () => {
    const cold = await createClient();
    await createEnquiry(cold.id, { date: dateOnly(addDays(today, -4)) });
    await createFollowup(cold.id, { dueDate: dateOnly(addDays(today, -1)) });

    const fresh = await createClient();
    await createEnquiry(fresh.id, { date: dateOnly(addDays(today, -2)) });

    const contacted = await createClient();
    const contactedEnquiry = await createEnquiry(contacted.id, {
      date: dateOnly(addDays(today, -5))
    });
    await createFollowup(contacted.id, {
      enquiryId: contactedEnquiry.id,
      dueDate: dateOnly(addDays(today, -4)),
      status: "done"
    });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.unanswered_enquiries).toBe(1);
    expect(res.body.buckets.unanswered_enquiries).toEqual([
      expect.objectContaining({ client_id: cold.id, date: addDays(today, -4) })
    ]);
  });

  it("lists active members with no attendance in the last 10 days", async () => {
    const plan = await createPlan();

    const absent = await createClient();
    await createSubscription(absent.id, plan.id, { startDate: dateOnly(addDays(today, -20)) });

    const recent = await createClient();
    await createSubscription(recent.id, plan.id, { startDate: dateOnly(addDays(today, -20)) });
    await createAttendance(recent.id, { checkinAt: new Date(`${addDays(today, -5)}T06:00:00.000Z`) });

    const stale = await createClient();
    await createSubscription(stale.id, plan.id, { startDate: dateOnly(addDays(today, -20)) });
    await createAttendance(stale.id, { checkinAt: new Date(`${addDays(today, -15)}T06:00:00.000Z`) });

    const newMember = await createClient();
    await createSubscription(newMember.id, plan.id, { startDate: dateOnly(addDays(today, -5)) });

    const expired = await createClient();
    await createSubscription(expired.id, plan.id, {
      startDate: dateOnly(addDays(today, -20)),
      endDate: dateOnly(addDays(today, -1))
    });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.inactive_members).toBe(2);
    expect(res.body.buckets.inactive_members.map((row: { client_id: number }) => row.client_id)).toEqual([
      absent.id,
      stale.id
    ]);
  });

  it("counts an IST-midnight check-in inside the 10-day window", async () => {
    const plan = await createPlan();
    const member = await createClient();
    await createSubscription(member.id, plan.id, { startDate: dateOnly(addDays(today, -20)) });
    // 00:15 IST on the first day of the window is 18:45Z the previous UTC day.
    await createAttendance(member.id, {
      checkinAt: new Date(`${addDays(today, -11)}T18:45:00.000Z`)
    });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts.inactive_members).toBe(0);
  });

  it("lists open tasks and keeps contact data out of the response", async () => {
    const member = await createClient();
    const task = await createTask({
      title: "Call the electrician",
      kind: "Facility",
      body: "Ask about the broken treadmill."
    });
    await createTask({ title: "Done task", kind: "Facility", status: "done" });

    const res = await desk.get("/api/v1/ai/today").expect(200);
    expect(res.body.tasks).toEqual([
      {
        id: task.id,
        title: "Call the electrician",
        kind: "Facility",
        due_date: null,
        body: "Ask about the broken treadmill."
      }
    ]);
    const serialized = JSON.stringify(res.body);
    expect(member.phone).toBeTruthy();
    expect(member.email).toBeTruthy();
    expect(member.address1).toBeTruthy();
    expect(member.notes).toBeTruthy();
    expect(serialized).not.toContain(member.phone);
    expect(serialized).not.toContain(member.email);
    expect(serialized).not.toContain(member.address1);
    expect(serialized).not.toContain(member.notes);
  });

  it("returns zeros for an empty branch", async () => {
    const res = await ownerB.get("/api/v1/ai/today").expect(200);
    expect(res.body.counts).toEqual({
      expiring: 0,
      overdue_balance: 0,
      followups_due: 0,
      unanswered_enquiries: 0,
      inactive_members: 0
    });
    expect(Object.values(res.body.buckets).every((rows) => Array.isArray(rows) && rows.length === 0)).toBe(true);
    expect(res.body.tasks).toEqual([]);
    expect(res.body.briefing).toBeNull();
  });

  it("streams a briefing, caches it, and logs one run", async () => {
    const plan = await createPlan();
    const member = await createClient();
    await createSubscription(member.id, plan.id, {
      startDate: dateOnly(addDays(today, -2)),
      endDate: dateOnly(addDays(today, 2))
    });

    const first = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({})
      .expect(200);

    const firstEvents = events(first);
    const text = firstEvents
      .filter((event) => event.type === "delta")
      .map((event) => event.text)
      .join("");
    expect(text).toBe(
      "Today: 1 expiring, 0 balances overdue, 0 follow-up due, 0 unanswered enquiries, 0 inactive members."
    );
    expect(firstEvents.at(-1)).toMatchObject({ type: "done", cached: false });
    expect(typeof firstEvents.at(-1)?.run_id).toBe("number");

    const runs = await ctx.prisma.aiRun.findMany();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      kind: "briefing",
      status: "ok",
      promptTokens: 120,
      completionTokens: 60
    });
    expect(await ctx.prisma.aiInsight.count()).toBe(1);

    const todayRes = await owner.get("/api/v1/ai/today").expect(200);
    expect(todayRes.body.briefing).toMatchObject({ text });

    const second = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({})
      .expect(200);
    const secondEvents = events(second);
    expect(secondEvents.filter((event) => event.type === "delta")).toHaveLength(1);
    expect(secondEvents[0]).toEqual({ type: "delta", text });
    expect(secondEvents.at(-1)).toMatchObject({ type: "done", cached: true, run_id: null });
    expect(await ctx.prisma.aiRun.count()).toBe(1);
  });

  it("regenerates when refresh is true", async () => {
    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);
    const res = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({ refresh: true })
      .expect(200);
    expect(events(res).at(-1)).toMatchObject({ type: "done", cached: false });
    expect(await ctx.prisma.aiRun.count()).toBe(2);
  });

  it("does not serve yesterday's insight", async () => {
    await ctx.prisma.aiInsight.create({
      data: {
        branchId,
        kind: "briefing",
        forDate: dateOnly(addDays(today, -1)),
        payload: { text: "Yesterday", generated_at: new Date().toISOString() }
      }
    });

    const res = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({})
      .expect(200);
    const output = events(res)
      .filter((event) => event.type === "delta")
      .map((event) => event.text)
      .join("");
    expect(output).not.toBe("Yesterday");
    expect(output).toContain("Today:");
    const todayRes = await owner.get("/api/v1/ai/today").expect(200);
    expect(todayRes.body.briefing).toMatchObject({ text: output });
  });

  it("keeps contact data out of the stored context", async () => {
    const plan = await createPlan();
    const member = await createClient();
    await createSubscription(member.id, plan.id, { endDate: dateOnly(addDays(today, 2)) });

    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);
    const run = await ctx.prisma.aiRun.findFirstOrThrow();
    const serialized = JSON.stringify(run.context);
    expect(member.phone).toBeTruthy();
    expect(member.email).toBeTruthy();
    expect(member.address1).toBeTruthy();
    expect(member.notes).toBeTruthy();
    expect(serialized).not.toContain(member.phone);
    expect(serialized).not.toContain(member.email);
    expect(serialized).not.toContain(member.address1);
    expect(serialized).not.toContain(member.notes);
  });

  it("blocks front desk and trainer from briefing", async () => {
    await desk.post("/api/v1/ai/briefing").set("x-csrf-token", deskCsrf).send({}).expect(403);
    await trainer.post("/api/v1/ai/briefing").set("x-csrf-token", trainerCsrf).send({}).expect(403);
  });

  it("returns 503 when the provider is not configured", async () => {
    process.env.AI_PROVIDER = "anthropic";
    const res = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({})
      .expect(503);
    expect(res.body.error.code).toBe("AI_NOT_CONFIGURED");
  });

  it("allows the limit-th briefing and blocks the next", async () => {
    process.env.AI_DAILY_QUOTA = "1";
    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);

    const res = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({ refresh: true })
      .expect(429);
    expect(res.body.error.code).toBe("AI_QUOTA_EXCEEDED");

    const blocked = await ctx.prisma.aiRun.findFirstOrThrow({
      where: { status: "quota_blocked" }
    });
    expect(blocked.promptTokens).toBe(0);
    expect(blocked.completionTokens).toBe(0);
  });

  it("does not charge quota for a cache hit", async () => {
    process.env.AI_DAILY_QUOTA = "1";
    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);
    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);
    expect(await ctx.prisma.aiRun.count()).toBe(1);
  });

  it("stops at the monthly branch budget", async () => {
    process.env.AI_MONTHLY_BUDGET_PAISE = "1";
    process.env.AI_INPUT_PRICE_PAISE_PER_1K = "1000";
    process.env.AI_OUTPUT_PRICE_PAISE_PER_1K = "1000";

    await owner.post("/api/v1/ai/briefing").set("x-csrf-token", ownerCsrf).send({}).expect(200);
    const res = await owner
      .post("/api/v1/ai/briefing")
      .set("x-csrf-token", ownerCsrf)
      .send({ refresh: true })
      .expect(429);
    expect(res.body.error.code).toBe("AI_QUOTA_EXCEEDED");
  });

  it("drafts renewal, payment, and winback messages", async () => {
    const plan = await createPlan();
    const member = await createClient();
    await createSubscription(member.id, plan.id, {
      startDate: dateOnly(addDays(today, -20)),
      endDate: dateOnly(addDays(today, 5))
    });

    for (const kind of ["renewal", "payment", "winback"] as const) {
      const res = await owner
        .post("/api/v1/ai/draft-message")
        .set("x-csrf-token", ownerCsrf)
        .send({ clientId: member.id, kind })
        .expect(201);
      expect(typeof res.body.text).toBe("string");
      expect(res.body.text.length).toBeGreaterThan(0);
    }

    const runs = await ctx.prisma.aiRun.findMany({ where: { kind: "draft" } });
    expect(runs).toHaveLength(3);
    expect(runs.every((run) => run.status === "ok")).toBe(true);
    const serialized = JSON.stringify(runs[0].context);
    expect(member.phone).toBeTruthy();
    expect(serialized).not.toContain(member.phone);
  });

  it("falls back to the latest subscription for a paid-up payment draft", async () => {
    const plan = await createPlan();
    const member = await createClient();
    const subscription = await createSubscription(member.id, plan.id, {
      totalAmountPaise: 100000
    });
    await createPayment(member.id, {
      subscriptionId: subscription.id,
      amountPaise: 100000
    });

    const res = await owner
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", ownerCsrf)
      .send({ clientId: member.id, kind: "payment" })
      .expect(201);
    expect(typeof res.body.text).toBe("string");
    expect(res.body.text.length).toBeGreaterThan(0);
  });

  it("validates the draft kind and scopes the client", async () => {
    const member = await createClient();
    await owner
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", ownerCsrf)
      .send({ clientId: member.id, kind: "spam" })
      .expect(400);

    const other = await createClient(otherBranchId);
    await owner
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", ownerCsrf)
      .send({ clientId: other.id, kind: "renewal" })
      .expect(404);
  });

  it("returns AI_NO_SUBSCRIPTION when the member has no subscription", async () => {
    const member = await createClient();
    const res = await owner
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", ownerCsrf)
      .send({ clientId: member.id, kind: "renewal" })
      .expect(400);
    expect(res.body.error.code).toBe("AI_NO_SUBSCRIPTION");
  });

  it("lets front desk draft and blocks trainers and a spent quota", async () => {
    const plan = await createPlan();
    const member = await createClient();
    await createSubscription(member.id, plan.id, { endDate: dateOnly(addDays(today, 5)) });

    await desk
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: member.id, kind: "renewal" })
      .expect(201);

    await trainer
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", trainerCsrf)
      .send({ clientId: member.id, kind: "renewal" })
      .expect(403);

    process.env.AI_DAILY_QUOTA = "1";
    await desk
      .post("/api/v1/ai/draft-message")
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: member.id, kind: "payment" })
      .expect(429);
  });
});

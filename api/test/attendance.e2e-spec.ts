import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("attendance", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let plan: { id: number };
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;
  let trainerAgent: Agent;
  let trainerCsrf: string;
  let trainer: { id: number };
  let deskUser: { id: number };
  let seq = 0;

  const today = todayISO();

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 0;
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    deskUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk Staff"
    });
    trainer = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer A"
    });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "owner", email: "owner-b@example.com" });
    plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId: branchA.id,
        name: "Gold",
        tenureValue: 1,
        tenureUnit: "months",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000
      }
    });

    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
    ({ agent: trainerAgent, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  async function makeClient(branchId = branchA.id, overrides: Record<string, unknown> = {}) {
    const suffix = ++seq;
    return ctx.prisma.client.create({
      data: {
        branchId,
        code: `YDL-${100000000 + suffix}`,
        firstName: `Member${suffix}`,
        lastName: "Test",
        phone: `98765${String(suffix).padStart(5, "0")}`,
        gender: suffix % 2 === 0 ? "Female" : "Male",
        ...overrides
      }
    });
  }

  async function subscribe(clientId: number, overrides: Record<string, unknown> = {}) {
    return ctx.prisma.subscription.create({
      data: {
        branchId: branchA.id,
        code: `SUB-T-${++seq}`,
        clientId,
        planId: plan.id,
        startDate: dateOnly(addDays(today, -1)),
        endDate: dateOnly(addDays(today, 30)),
        status: "active",
        ...overrides
      }
    });
  }

  function checkIn(body: Record<string, unknown>, agent = deskAgent, csrfToken = deskCsrf) {
    return agent.post("/api/v1/attendance/check-in").set("x-csrf-token", csrfToken).send(body);
  }

  it("creates one open row under concurrent check-ins", async () => {
    const client = await makeClient();
    const subscription = await subscribe(client.id);
    const [first, second] = await Promise.all([
      checkIn({ clientId: client.id }),
      checkIn({ clientId: client.id })
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const failed = first.status === 409 ? first : second;
    expect(failed.body.error.code).toBe("ALREADY_CHECKED_IN");
    expect(failed.body.error.fields.attendanceId).toBeTruthy();
    expect(await ctx.prisma.attendance.count({ where: { clientId: client.id, checkoutAt: null } })).toBe(1);

    const ok = first.status === 201 ? first : second;
    expect(ok.body.attendance).toMatchObject({
      branch_id: branchA.id,
      client_id: client.id,
      subscription_id: subscription.id,
      source: "manual",
      created_by: deskUser.id,
      client_code: client.code,
      first_name: client.firstName,
      phone: client.phone,
      plan_name: "Gold",
      batch_name: null,
      checkout_at: null
    });
    expect(ok.body.attendance.checkin_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(ok.body.attendance.end_date).toBe(addDays(today, 30));
    expect(
      await ctx.prisma.auditLog.count({
        where: { action: "attendance.checkin", entityId: ok.body.attendance.id }
      })
    ).toBe(1);
  });

  it("rejects a check-in without an active subscription and cross-branch clients", async () => {
    const noPlan = await makeClient();
    const noPlanRes = await checkIn({ clientId: noPlan.id }).expect(400);
    expect(noPlanRes.body.error.code).toBe("NO_ACTIVE_SUBSCRIPTION");

    const expired = await makeClient();
    await subscribe(expired.id, {
      status: "expired",
      startDate: dateOnly(addDays(today, -40)),
      endDate: dateOnly(addDays(today, -10))
    });
    const expiredRes = await checkIn({ clientId: expired.id }).expect(400);
    expect(expiredRes.body.error.code).toBe("NO_ACTIVE_SUBSCRIPTION");

    const other = await makeClient(branchB.id);
    const cross = await checkIn({ clientId: other.id }).expect(404);
    expect(cross.body.error.code).toBe("NOT_FOUND");

    const otherBatch = await ctx.prisma.batch.create({
      data: { branchId: branchB.id, name: "Other batch" }
    });
    const client = await makeClient();
    await subscribe(client.id);
    const badBatch = await checkIn({ clientId: client.id, batchId: otherBatch.id }).expect(400);
    expect(badBatch.body.error.fields.batchId).toBeTruthy();

    const trainerDenied = await checkIn({ clientId: client.id }, trainerAgent, trainerCsrf).expect(403);
    expect(trainerDenied.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("checks out once and scopes the row to the branch", async () => {
    const client = await makeClient();
    await subscribe(client.id);
    const batch = await ctx.prisma.batch.create({
      data: { branchId: branchA.id, name: "Morning" }
    });
    const created = await checkIn({ clientId: client.id, batchId: batch.id }).expect(201);
    const id = created.body.attendance.id as number;
    expect(created.body.attendance.batch_name).toBe("Morning");

    const cross = await ownerBAgent
      .post(`/api/v1/attendance/${id}/check-out`)
      .set("x-csrf-token", ownerBCsrf)
      .expect(404);
    expect(cross.body.error.code).toBe("NOT_FOUND");

    const out = await deskAgent
      .post(`/api/v1/attendance/${id}/check-out`)
      .set("x-csrf-token", deskCsrf)
      .expect(201);
    expect(out.body.attendance.checkout_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const again = await deskAgent
      .post(`/api/v1/attendance/${id}/check-out`)
      .set("x-csrf-token", deskCsrf)
      .expect(409);
    expect(again.body.error.code).toBe("ALREADY_CHECKED_OUT");
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "attendance.checkout", entityId: id } })
    ).toBe(1);
  });

  it("uses Kolkata day boundaries for traffic", async () => {
    const client = await makeClient();
    const other = await makeClient();
    await ctx.prisma.attendance.create({
      data: { branchId: branchA.id, clientId: client.id, checkinAt: new Date("2026-11-09T18:29:59Z") }
    });
    await ctx.prisma.attendance.create({
      data: { branchId: branchA.id, clientId: other.id, checkinAt: new Date("2026-11-09T18:30:00Z") }
    });
    const first = await deskAgent
      .get("/api/v1/attendance/traffic?from=2026-11-09&to=2026-11-09")
      .expect(200);
    expect(first.body.rows).toHaveLength(1);
    expect(first.body.rows[0].client_id).toBe(client.id);
    expect(first.body.from).toBe("2026-11-09");
    expect(first.body.to).toBe("2026-11-09");
    const second = await deskAgent
      .get("/api/v1/attendance/traffic?from=2026-11-10&to=2026-11-10")
      .expect(200);
    expect(second.body.rows).toHaveLength(1);
    expect(second.body.rows[0].client_id).toBe(other.id);

    const invalid = await deskAgent
      .get("/api/v1/attendance/traffic?from=2026-11-10&to=2026-11-09")
      .expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("filters traffic and summarizes the range by gender", async () => {
    const male = await makeClient(branchA.id, { gender: "Male", status: "active" });
    const female = await makeClient(branchA.id, { gender: "Female", status: "active" });
    const expired = await makeClient(branchA.id, { gender: "Female", status: "expired" });
    const otherBranch = await makeClient(branchB.id);
    const at = new Date(`${today}T04:00:00Z`);
    const rows = [
      { clientId: male.id, checkoutAt: null, gender: "male" },
      { clientId: female.id, checkoutAt: null, gender: "female" },
      { clientId: expired.id, checkoutAt: new Date(`${today}T05:00:00Z`), gender: "female" },
      { clientId: otherBranch.id, checkoutAt: null, gender: "female" }
    ];
    for (const row of rows) {
      await ctx.prisma.attendance.create({
        data: {
          branchId: row.clientId === otherBranch.id ? branchB.id : branchA.id,
          clientId: row.clientId,
          checkinAt: at,
          checkoutAt: row.checkoutAt
        }
      });
    }

    const range = await deskAgent
      .get(`/api/v1/attendance/traffic?from=${today}&to=${today}`)
      .expect(200);
    expect(range.body.rows).toHaveLength(3);
    expect(range.body.summary).toEqual({ checkins: 3, current: 2, men: 1, women: 1, other: 0 });

    const current = await deskAgent
      .get(`/api/v1/attendance/traffic?from=${today}&to=${today}&current=1`)
      .expect(200);
    expect(current.body.rows).toHaveLength(2);
    expect(current.body.rows.every((row: { checkout_at: string | null }) => !row.checkout_at)).toBe(
      true
    );

    const search = await deskAgent
      .get(`/api/v1/attendance/traffic?from=${today}&to=${today}&q=${female.code}`)
      .expect(200);
    expect(search.body.rows).toHaveLength(1);
    expect(search.body.rows[0].client_id).toBe(female.id);
    expect(search.body.summary.checkins).toBe(3);

    const expiredOnly = await deskAgent
      .get(`/api/v1/attendance/traffic?from=${today}&to=${today}&status=expired`)
      .expect(200);
    expect(expiredOnly.body.rows.map((row: { client_id: number }) => row.client_id)).toEqual([
      expired.id
    ]);

    const defaultRange = await deskAgent.get("/api/v1/attendance/traffic").expect(200);
    expect(defaultRange.body.from).toBe(addDays(today, -6));
    expect(defaultRange.body.to).toBe(today);
  });

  it("builds the 30-day check-in leaderboard", async () => {
    const busy = await makeClient();
    const quiet = await makeClient();
    const outside = await makeClient();
    const base = { branchId: branchA.id };
    await ctx.prisma.attendance.create({
      data: { ...base, clientId: busy.id, checkinAt: new Date(`${addDays(today, -2)}T04:00:00Z`) }
    });
    await ctx.prisma.attendance.create({
      data: {
        ...base,
        clientId: busy.id,
        checkinAt: new Date(`${addDays(today, -1)}T04:00:00Z`),
        checkoutAt: new Date(`${addDays(today, -1)}T05:00:00Z`)
      }
    });
    await ctx.prisma.attendance.create({
      data: { ...base, clientId: quiet.id, checkinAt: new Date(`${today}T04:00:00Z`) }
    });
    await ctx.prisma.attendance.create({
      data: { ...base, clientId: outside.id, checkinAt: new Date(`${addDays(today, -40)}T04:00:00Z`) }
    });

    const res = await deskAgent.get("/api/v1/attendance/leaderboard").expect(200);
    expect(res.body.from).toBe(addDays(today, -29));
    expect(res.body.to).toBe(today);
    expect(res.body.rows.map((row: { id: number }) => row.id)).toEqual([busy.id, quiet.id]);
    expect(res.body.rows[0]).toMatchObject({
      code: busy.code,
      visits: 2,
      open_visits: 1
    });
    expect(res.body.rows[0].last_visit).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const limited = await deskAgent
      .get(`/api/v1/attendance/leaderboard?from=${addDays(today, -3)}&to=${today}`)
      .expect(200);
    expect(limited.body.rows.map((row: { visits: number }) => row.visits)).toEqual([2, 1]);
  });

  it("returns a member's current visit and recent history", async () => {
    const client = await makeClient();
    const closed = await ctx.prisma.attendance.create({
      data: {
        branchId: branchA.id,
        clientId: client.id,
        checkinAt: new Date(`${addDays(today, -1)}T04:00:00Z`),
        checkoutAt: new Date(`${addDays(today, -1)}T05:00:00Z`)
      }
    });
    const open = await ctx.prisma.attendance.create({
      data: { branchId: branchA.id, clientId: client.id, checkinAt: new Date(`${today}T04:00:00Z`) }
    });

    const res = await deskAgent.get(`/api/v1/attendance/members/${client.id}`).expect(200);
    expect(res.body.current.id).toBe(open.id);
    expect(res.body.rows.map((row: { id: number }) => row.id)).toEqual([open.id, closed.id]);
    expect(res.body.rows[1].checkout_at).toBeTruthy();

    const missing = await ownerBAgent
      .get(`/api/v1/attendance/members/${client.id}`)
      .expect(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");
  });

  it("marks and upserts staff attendance and summarizes the month", async () => {
    const otherStaff = await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "trainer",
      email: "b-trainer@example.com"
    });
    const date = today;
    const present = await deskAgent
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", deskCsrf)
      .send({ date, status: "present", userIds: [trainer.id, deskUser.id] })
      .expect(201);
    expect(present.body.saved).toBe(2);

    const upsert = await deskAgent
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", deskCsrf)
      .send({ date, status: "absent", userIds: [trainer.id] })
      .expect(201);
    expect(upsert.body.saved).toBe(1);
    expect(
      await ctx.prisma.staffAttendance.count({ where: { date: dateOnly(date) } })
    ).toBe(2);
    const trainerRow = await ctx.prisma.staffAttendance.findUniqueOrThrow({
      where: { userId_date: { userId: trainer.id, date: dateOnly(date) } }
    });
    expect(trainerRow.status).toBe("absent");
    expect(trainerRow.checkinAt).toBeNull();

    const month = await deskAgent
      .get(`/api/v1/attendance/staff?month=${date.slice(0, 7)}`)
      .expect(200);
    expect(month.body.month).toBe(date.slice(0, 7));
    expect(month.body.rows).toHaveLength(2);
    expect(
      month.body.rows.find((row: { user_id: number }) => row.user_id === trainer.id)
    ).toMatchObject({ status: "absent" });
    const summary = Object.fromEntries(
      month.body.summary.map((row: { id: number }) => [row.id, row])
    );
    expect(summary[trainer.id]).toMatchObject({ records: 1, present: 0, absent: 1, leave: 0 });
    expect(summary[deskUser.id]).toMatchObject({ records: 1, present: 1, absent: 0 });

    const empty = await deskAgent
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", deskCsrf)
      .send({ status: "present", userIds: [] })
      .expect(400);
    expect(empty.body.error.code).toBe("VALIDATION_FAILED");

    const foreign = await deskAgent
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", deskCsrf)
      .send({ status: "present", userIds: [otherStaff.id] })
      .expect(400);
    expect(foreign.body.error.fields.userIds).toBeTruthy();

    const badStatus = await deskAgent
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", deskCsrf)
      .send({ status: "sick", userIds: [trainer.id] })
      .expect(400);
    expect(badStatus.body.error.code).toBe("VALIDATION_FAILED");

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "staff_attendance.mark" } })
    ).toBe(2);
  });
});

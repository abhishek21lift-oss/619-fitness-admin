import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("class bookings", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerAgent: Agent;
  let managerCsrf: string;
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;
  let batchId: number;
  let sessionId: number;
  let clientA: { id: number; code: string; firstName: string; phone: string };
  let clientB: { id: number; code: string; firstName: string; phone: string };
  let noPlanClientId: number;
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
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "owner",
      email: "owner@example.com",
      name: "Owner"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk Staff"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com",
      name: "Owner B"
    });

    ({ agent: managerAgent, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));

    clientA = await makeClient(branchA.id, { firstName: "Aarav" });
    clientB = await makeClient(branchA.id, { firstName: "Bela" });
    const noPlan = await makeClient(branchA.id, { firstName: "NoPlan" });
    noPlanClientId = noPlan.id;
    await makeClient(branchB.id, { firstName: "Foreign" });

    const plan = await ctx.prisma.membershipPlan.create({
      data: { branchId: branchA.id, name: "Monthly" }
    });
    await ctx.prisma.subscription.create({
      data: {
        branchId: branchA.id,
        code: "SUB-1",
        clientId: clientA.id,
        planId: plan.id,
        startDate: dateOnly(addDays(today, -1)),
        endDate: dateOnly(addDays(today, 30)),
        status: "active"
      }
    });

    const batch = await ctx.prisma.batch.create({
      data: { branchId: branchA.id, name: "Morning batch", capacity: 1 }
    });
    batchId = batch.id;
    const session = await ctx.prisma.classSession.create({
      data: {
        batchId,
        date: dateOnly(today),
        startTime: "06:00",
        endTime: "07:00",
        capacity: 1,
        status: "scheduled"
      }
    });
    sessionId = session.id;
  });

  async function makeClient(
    branchId: number,
    overrides: Record<string, unknown> = {}
  ): Promise<{ id: number; code: string; firstName: string; phone: string }> {
    const suffix = ++seq;
    return ctx.prisma.client.create({
      data: {
        branchId,
        code: `YDL-${800000000 + suffix}`,
        firstName: `Client${suffix}`,
        lastName: "Test",
        phone: `98765${String(suffix).padStart(5, "0")}`,
        status: "active",
        ...overrides
      }
    });
  }

  function book(clientId: number, id = sessionId, agent = managerAgent, csrf = managerCsrf) {
    return agent
      .post(`/api/v1/class-sessions/${id}/bookings`)
      .set("x-csrf-token", csrf)
      .send({ clientId });
  }

  function setStatus(bookingId: number, status: string, agent = managerAgent, csrf = managerCsrf) {
    return agent
      .post(`/api/v1/bookings/${bookingId}/status`)
      .set("x-csrf-token", csrf)
      .send({ status });
  }

  it("gives the last seat to one of two simultaneous bookings", async () => {
    const [first, second] = await Promise.all([book(clientA.id), book(clientB.id)]);
    expect([first.status, second.status]).toEqual([201, 201]);

    const rows = await ctx.prisma.classBooking.findMany({ where: { sessionId } });
    expect(rows.map((row) => row.status).sort()).toEqual(["booked", "waiting"]);
    expect([first.body.booking.status, second.body.booking.status].sort()).toEqual([
      "booked",
      "waiting"
    ]);
  });

  it("treats capacity zero as unlimited and keeps duplicate bookings", async () => {
    const unlimited = await managerAgent
      .post("/api/v1/class-sessions")
      .set("x-csrf-token", managerCsrf)
      .send({ batchId, date: today, capacity: 0 })
      .expect(201);
    const unlimitedId = unlimited.body.session.id as number;

    const first = await book(clientA.id, unlimitedId).expect(201);
    expect(first.body.booking.status).toBe("booked");
    const second = await book(clientB.id, unlimitedId).expect(201);
    expect(second.body.booking.status).toBe("booked");

    const duplicate = await book(clientA.id, unlimitedId).expect(201);
    expect(duplicate.body.booking).toMatchObject({
      id: first.body.booking.id,
      status: "booked"
    });
    expect(await ctx.prisma.classBooking.count({ where: { sessionId: unlimitedId } })).toBe(2);
  });

  it("recalculates a waiting or cancelled booking when seats free up", async () => {
    const first = await book(clientA.id).expect(201);
    expect(first.body.booking.status).toBe("booked");
    const second = await book(clientB.id).expect(201);
    expect(second.body.booking.status).toBe("waiting");

    await setStatus(first.body.booking.id, "cancelled").expect(201);
    const promoted = await book(clientB.id).expect(201);
    expect(promoted.body.booking).toMatchObject({
      id: second.body.booking.id,
      status: "booked"
    });

    await setStatus(second.body.booking.id, "no_show").expect(201);
    const rebooked = await book(clientB.id).expect(201);
    expect(rebooked.body.booking).toMatchObject({
      id: second.body.booking.id,
      status: "booked"
    });
  });

  it("checks in an attended member with an active subscription", async () => {
    const booking = await book(clientA.id).expect(201);
    const attended = await setStatus(booking.body.booking.id, "attended").expect(201);
    expect(attended.body.booking.status).toBe("attended");

    const rows = await ctx.prisma.attendance.findMany({
      where: { clientId: clientA.id }
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      branchId: branchA.id,
      clientId: clientA.id,
      batchId,
      source: "class"
    });

    const again = await setStatus(booking.body.booking.id, "attended").expect(201);
    expect(again.body.booking.status).toBe("attended");
    expect(await ctx.prisma.attendance.count({ where: { clientId: clientA.id } })).toBe(1);
  });

  it("marks attended without a subscription and does not fail the booking", async () => {
    const booking = await book(noPlanClientId).expect(201);
    const attended = await setStatus(booking.body.booking.id, "attended").expect(201);
    expect(attended.body.booking.status).toBe("attended");
    expect(await ctx.prisma.attendance.count({ where: { clientId: noPlanClientId } })).toBe(0);
  });

  it("rejects unavailable sessions and foreign ids", async () => {
    const foreignClient = await ctx.prisma.client.findFirstOrThrow({
      where: { branchId: branchB.id }
    });
    const crossClient = await book(foreignClient.id).expect(404);
    expect(crossClient.body.error.code).toBe("NOT_FOUND");

    const foreignBatch = await ctx.prisma.batch.create({
      data: { branchId: branchB.id, name: "Foreign batch" }
    });
    const foreignSession = await ctx.prisma.classSession.create({
      data: {
        batchId: foreignBatch.id,
        date: dateOnly(today),
        startTime: "06:00",
        endTime: "07:00",
        capacity: 1
      }
    });
    await book(clientA.id, foreignSession.id).expect(404);

    const foreignBooking = await ctx.prisma.classBooking.create({
      data: { sessionId: foreignSession.id, clientId: clientA.id, status: "booked" }
    });
    await setStatus(foreignBooking.id, "attended").expect(404);

    await managerAgent
      .post(`/api/v1/class-sessions/${sessionId}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "cancelled" })
      .expect(201);

    const cancelled = await book(clientA.id).expect(400);
    expect(cancelled.body.error.code).toBe("SESSION_NOT_AVAILABLE");

    await ownerBAgent
      .post(`/api/v1/class-sessions/${sessionId}/bookings`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ clientId: clientA.id })
      .expect(404);
  });

  it("lists waiting bookings with client and session details", async () => {
    await book(clientA.id).expect(201);
    const waiting = await book(clientB.id).expect(201);

    const list = await managerAgent.get("/api/v1/bookings/waiting").expect(200);
    expect(list.body.rows).toHaveLength(1);
    expect(list.body.rows[0]).toMatchObject({
      id: waiting.body.booking.id,
      session_id: sessionId,
      client_id: clientB.id,
      status: "waiting",
      client_code: clientB.code,
      first_name: clientB.firstName,
      phone: clientB.phone,
      date: today,
      start_time: "06:00",
      end_time: "07:00",
      batch_name: "Morning batch"
    });
    expect(list.body.rows[0].booked_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await setStatus(waiting.body.booking.id, "booked").expect(201);
    const empty = await managerAgent.get("/api/v1/bookings/waiting").expect(200);
    expect(empty.body.rows).toEqual([]);
  });

  it("returns register counts and batch attendance", async () => {
    await ctx.prisma.batchMember.createMany({
      data: [
        { batchId, clientId: clientA.id },
        { batchId, clientId: clientB.id }
      ]
    });

    const first = await book(clientA.id).expect(201);
    const second = await book(clientB.id).expect(201);
    await setStatus(first.body.booking.id, "attended").expect(201);
    await setStatus(second.body.booking.id, "no_show").expect(201);

    const register = await managerAgent
      .get(`/api/v1/class-sessions/${sessionId}`)
      .expect(200);
    expect(register.body.session).toMatchObject({
      id: sessionId,
      booked: 1,
      waiting: 0,
      attended: 1,
      no_show: 1
    });
    expect(register.body.bookings.map((row: { status: string }) => row.status).sort()).toEqual([
      "attended",
      "no_show"
    ]);
    expect(register.body.bookings[0]).toMatchObject({
      session_id: sessionId,
      date: today,
      start_time: "06:00",
      end_time: "07:00",
      batch_name: "Morning batch"
    });

    const attendance = await managerAgent
      .get(`/api/v1/batches/attendance?from=${today}&to=${today}`)
      .expect(200);
    expect(attendance.body).toMatchObject({ from: today, to: today });
    expect(attendance.body.rows).toEqual([
      {
        batch_id: batchId,
        name: "Morning batch",
        members: 2,
        checkins: 1,
        unique_visitors: 1
      }
    ]);

    const backwards = await managerAgent
      .get(`/api/v1/batches/attendance?from=${today}&to=${addDays(today, -1)}`)
      .expect(400);
    expect(backwards.body.error.code).toBe("VALIDATION_FAILED");

    const foreign = await ownerBAgent
      .get(`/api/v1/batches/attendance?from=${today}&to=${today}`)
      .expect(200);
    expect(foreign.body.rows).toEqual([]);
  });

  it("keeps front desk out of bookings and audits changes", async () => {
    await deskAgent.get("/api/v1/bookings/waiting").expect(403);
    await deskAgent
      .post(`/api/v1/class-sessions/${sessionId}/bookings`)
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: clientA.id })
      .expect(403);

    const booking = await book(clientA.id).expect(201);
    await setStatus(booking.body.booking.id, "attended").expect(201);
    await setStatus(booking.body.booking.id, "sick").expect(400);

    expect(await ctx.prisma.auditLog.count({ where: { action: "class_booking.create" } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "class_booking.status" } })).toBe(1);
  });
});

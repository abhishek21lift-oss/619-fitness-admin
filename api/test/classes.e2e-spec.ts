import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("classes", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let trainer: { id: number };
  let ownerB: { id: number };
  let serviceA: { id: number };
  let serviceB: { id: number };
  let managerAgent: Agent;
  let managerCsrf: string;
  let deskAgent: Agent;
  let deskCsrf: string;
  let trainerAgent: Agent;
  let trainerCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;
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
    trainer = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer A"
    });
    ownerB = await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com",
      name: "Owner B"
    });
    serviceA = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Yoga" }
    });
    serviceB = await ctx.prisma.service.create({
      data: { branchId: branchB.id, name: "Other" }
    });

    ({ agent: managerAgent, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainerAgent, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
  });

  async function makeClient(
    branchId: number,
    overrides: Record<string, unknown> = {}
  ): Promise<{ id: number; code: string; firstName: string; status: string }> {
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

  function createBatch(body: Record<string, unknown>) {
    return managerAgent
      .post("/api/v1/batches")
      .set("x-csrf-token", managerCsrf)
      .send(body);
  }

  function createSession(body: Record<string, unknown>) {
    return managerAgent
      .post("/api/v1/class-sessions")
      .set("x-csrf-token", managerCsrf)
      .send(body);
  }

  it("keeps front desk out of classes and lets trainers manage them", async () => {
    await deskAgent.get("/api/v1/batches").expect(403);
    await deskAgent
      .post("/api/v1/batches")
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Nope" })
      .expect(403);

    await trainerAgent.get("/api/v1/batches").expect(200);
    await trainerAgent
      .post("/api/v1/batches")
      .set("x-csrf-token", trainerCsrf)
      .send({ name: "Trainer Batch" })
      .expect(201);
  });

  it("creates a batch with slots and lists it", async () => {
    const created = await createBatch({
      name: " Morning Strength ",
      info: "Strength work",
      capacity: 12,
      room: "Studio A",
      trainerId: trainer.id,
      serviceId: serviceA.id,
      startDate: today,
      endDate: addDays(today, 30),
      gender: "unisex",
      slots: [
        { weekday: 1, startTime: "06:00", endTime: "07:00" },
        { weekday: 3, startTime: "06:00", endTime: "07:00", gender: "female" }
      ]
    }).expect(201);

    expect(created.body.batch).toMatchObject({
      branch_id: branchA.id,
      name: "Morning Strength",
      info: "Strength work",
      capacity: 12,
      room: "Studio A",
      trainer_id: trainer.id,
      service_id: serviceA.id,
      start_date: today,
      end_date: addDays(today, 30),
      gender: "unisex",
      active: true,
      trainer_name: "Trainer A",
      service_name: "Yoga",
      members: 0
    });
    expect(created.body.batch.slots).toHaveLength(2);
    expect(created.body.batch.slots[0]).toMatchObject({
      weekday: 1,
      start_time: "06:00",
      end_time: "07:00",
      gender: "unisex"
    });
    expect(created.body.batch.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const list = await managerAgent.get("/api/v1/batches").expect(200);
    expect(list.body.rows.map((row: { name: string }) => row.name)).toEqual(["Morning Strength"]);

    const one = await managerAgent
      .get(`/api/v1/batches/${created.body.batch.id}`)
      .expect(200);
    expect(one.body.batch.slots).toHaveLength(2);
    await managerAgent.get("/api/v1/batches/999999").expect(404);
    await ownerBAgent.get(`/api/v1/batches/${created.body.batch.id}`).expect(404);
  });

  it("rejects invalid batch slots, dates and cross-branch references", async () => {
    const duplicate = await createBatch({
      name: "Duplicate days",
      slots: [
        { weekday: 1, startTime: "06:00", endTime: "07:00" },
        { weekday: 1, startTime: "08:00", endTime: "09:00" }
      ]
    }).expect(400);
    expect(duplicate.body.error.code).toBe("VALIDATION_FAILED");

    await createBatch({
      name: "Backwards slot",
      slots: [{ weekday: 2, startTime: "08:00", endTime: "07:00" }]
    }).expect(400);

    await createBatch({
      name: "Backwards dates",
      startDate: today,
      endDate: addDays(today, -1)
    }).expect(400);

    await createBatch({ name: "Negative", capacity: -1 }).expect(400);
    await createBatch({ name: "Bad time", slots: [{ weekday: 1, startTime: "6pm", endTime: "19:00" }] }).expect(400);

    const foreignTrainer = await createBatch({
      name: "Foreign trainer",
      trainerId: ownerB.id
    }).expect(404);
    expect(foreignTrainer.body.error.code).toBe("NOT_FOUND");

    const foreignService = await createBatch({
      name: "Foreign service",
      serviceId: serviceB.id
    }).expect(404);
    expect(foreignService.body.error.code).toBe("NOT_FOUND");
  });

  it("replaces slots on update and toggles the batch", async () => {
    const created = await createBatch({
      name: "Replace me",
      capacity: 8,
      slots: [
        { weekday: 1, startTime: "06:00", endTime: "07:00" },
        { weekday: 3, startTime: "06:00", endTime: "07:00" }
      ]
    }).expect(201);
    const id = created.body.batch.id as number;

    const updated = await managerAgent
      .patch(`/api/v1/batches/${id}`)
      .set("x-csrf-token", managerCsrf)
      .send({
        name: "Replaced",
        capacity: 0,
        slots: [{ weekday: 5, startTime: "18:00", endTime: "19:00" }]
      })
      .expect(200);
    expect(updated.body.batch).toMatchObject({ id, name: "Replaced", capacity: 0 });
    expect(updated.body.batch.slots).toHaveLength(1);
    expect(updated.body.batch.slots[0].weekday).toBe(5);
    expect(await ctx.prisma.batchSlot.count({ where: { batchId: id } })).toBe(1);

    await ownerBAgent
      .patch(`/api/v1/batches/${id}`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ name: "Hijacked" })
      .expect(404);

    const toggled = await managerAgent
      .post(`/api/v1/batches/${id}/toggle`)
      .set("x-csrf-token", managerCsrf)
      .expect(201);
    expect(toggled.body.batch.active).toBe(false);

    const inactive = await managerAgent.get("/api/v1/batches?active=0").expect(200);
    expect(inactive.body.rows.map((row: { id: number }) => row.id)).toEqual([id]);

    expect(await ctx.prisma.auditLog.count({ where: { action: "batch.update" } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "batch.toggle" } })).toBe(1);
  });

  it("adds and removes batch members with duplicates ignored", async () => {
    const first = await makeClient(branchA.id, { firstName: "Aarav" });
    const second = await makeClient(branchA.id, { firstName: "Bela" });
    const deleted = await makeClient(branchA.id, {
      firstName: "Deleted",
      status: "deleted"
    });
    const foreign = await makeClient(branchB.id, { firstName: "Foreign" });

    const created = await createBatch({ name: "Members batch" }).expect(201);
    const id = created.body.batch.id as number;

    const before = await managerAgent
      .get(`/api/v1/batches/${id}/members`)
      .expect(200);
    expect(before.body.members).toEqual([]);
    expect(before.body.available.map((row: { id: number }) => row.id).sort((a: number, b: number) => a - b)).toEqual(
      [first.id, second.id].sort((a, b) => a - b)
    );

    const added = await managerAgent
      .post(`/api/v1/batches/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [first.id, second.id, first.id] })
      .expect(201);
    expect(added.body).toEqual({ added: 2 });

    const again = await managerAgent
      .post(`/api/v1/batches/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [first.id] })
      .expect(201);
    expect(again.body).toEqual({ added: 0 });

    const after = await managerAgent
      .get(`/api/v1/batches/${id}/members`)
      .expect(200);
    expect(after.body.members).toHaveLength(2);
    expect(after.body.members[0]).toMatchObject({ first_name: "Aarav", status: "active" });
    expect(after.body.members[0].joined_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(after.body.available).toEqual([]);

    const removed = await managerAgent
      .delete(`/api/v1/batches/${id}/members/${first.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(200);
    expect(removed.body).toEqual({ removed: true });

    await managerAgent
      .delete(`/api/v1/batches/${id}/members/${foreign.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);

    await managerAgent
      .post(`/api/v1/batches/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [foreign.id] })
      .expect(404);

    await managerAgent
      .post(`/api/v1/batches/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [deleted.id] })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "batch.members.add" } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "batch.members.remove" } })).toBe(1);
  });

  it("creates sessions from batch defaults and lists them", async () => {
    const batch = await createBatch({
      name: "Default batch",
      capacity: 12,
      room: "Studio A",
      trainerId: trainer.id,
      slots: [{ weekday: 1, startTime: "06:00", endTime: "07:00" }]
    }).expect(201);
    const batchId = batch.body.batch.id as number;

    const session = await createSession({ batchId, date: today }).expect(201);
    expect(session.body.session).toMatchObject({
      batch_id: batchId,
      batch_name: "Default batch",
      batch_capacity: 12,
      date: today,
      start_time: "06:00",
      end_time: "07:00",
      capacity: 12,
      room: "Studio A",
      trainer_id: trainer.id,
      trainer_name: "Trainer A",
      status: "scheduled",
      booked: 0,
      waiting: 0,
      attended: 0,
      no_show: 0
    });
    expect(session.body.session.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const explicit = await createSession({
      batchId,
      date: addDays(today, 1),
      startTime: "18:30",
      endTime: "19:30",
      capacity: 5,
      room: "Studio B"
    }).expect(201);
    expect(explicit.body.session).toMatchObject({
      start_time: "18:30",
      end_time: "19:30",
      capacity: 5,
      room: "Studio B",
      trainer_id: trainer.id
    });

    await createSession({ batchId, date: addDays(today, 40) }).expect(201);

    const list = await managerAgent.get("/api/v1/class-sessions").expect(200);
    expect(list.body.from).toBe(addDays(today, -7));
    expect(list.body.to).toBe(addDays(today, 21));
    expect(list.body.rows).toHaveLength(2);

    const filtered = await managerAgent
      .get(`/api/v1/class-sessions?from=${today}&to=${addDays(today, 1)}&batchId=${batchId}&status=scheduled`)
      .expect(200);
    expect(filtered.body.rows).toHaveLength(2);

    const cancelledFilter = await managerAgent
      .get(`/api/v1/class-sessions?from=${today}&to=${addDays(today, 1)}&status=completed`)
      .expect(200);
    expect(cancelledFilter.body.rows).toEqual([]);

    await createSession({ batchId, startTime: "20:00", endTime: "19:00" }).expect(400);
    await createSession({ batchId, capacity: -1 }).expect(400);

    const foreignBatch = await ctx.prisma.batch.create({
      data: { branchId: branchB.id, name: "Foreign batch" }
    });
    const foreign = await createSession({ batchId: foreignBatch.id }).expect(404);
    expect(foreign.body.error.code).toBe("NOT_FOUND");

    const ownerBSession = await ownerBAgent
      .get(`/api/v1/class-sessions/${session.body.session.id}`)
      .expect(404);
    expect(ownerBSession.body.error.code).toBe("NOT_FOUND");
  });

  it("returns a session with booked clients and changes status", async () => {
    const amy = await makeClient(branchA.id, { firstName: "Amy" });
    const zed = await makeClient(branchA.id, { firstName: "Zed" });
    const batch = await createBatch({ name: "Booked batch" }).expect(201);
    const session = await createSession({
      batchId: batch.body.batch.id,
      date: today
    }).expect(201);
    const sessionId = session.body.session.id as number;

    await ctx.prisma.classBooking.create({
      data: { sessionId, clientId: zed.id, status: "booked" }
    });
    await ctx.prisma.classBooking.create({
      data: { sessionId, clientId: amy.id, status: "attended" }
    });

    const detail = await managerAgent
      .get(`/api/v1/class-sessions/${sessionId}`)
      .expect(200);
    expect(detail.body.session).toMatchObject({ id: sessionId, booked: 2, attended: 1 });
    expect(detail.body.bookings.map((row: { first_name: string }) => row.first_name)).toEqual([
      "Amy",
      "Zed"
    ]);
    expect(detail.body.bookings[0]).toMatchObject({
      session_id: sessionId,
      client_id: amy.id,
      status: "attended",
      client_code: amy.code,
      phone: amy.phone
    });

    const completed = await managerAgent
      .post(`/api/v1/class-sessions/${sessionId}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "completed" })
      .expect(201);
    expect(completed.body.session.status).toBe("completed");

    await managerAgent
      .post(`/api/v1/class-sessions/${sessionId}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "sick" })
      .expect(400);

    await ownerBAgent
      .post(`/api/v1/class-sessions/${sessionId}/status`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ status: "cancelled" })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "class_session.status" } })).toBe(1);
  });
});

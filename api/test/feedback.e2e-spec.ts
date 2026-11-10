import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("feedback", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let trainer: { id: number };
  let managerAgent: Agent;
  let trainerAgent: Agent;
  let trainerCsrf: string;
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let sessionId: number;
  let clientA: { id: number; code: string; firstName: string; lastName: string };
  let clientB: { id: number; code: string; firstName: string; lastName: string };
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
    trainer = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer A"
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

    ({ agent: managerAgent } = await loginAgent(app, "manager@example.com"));
    ({ agent: trainerAgent, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent } = await loginAgent(app, "owner-b@example.com"));

    clientA = await makeClient(branchA.id, { firstName: "Aarav" });
    clientB = await makeClient(branchA.id, { firstName: "Bela" });
    await makeClient(branchB.id, { firstName: "Foreign" });

    const batch = await ctx.prisma.batch.create({
      data: { branchId: branchA.id, name: "Morning batch" }
    });
    const session = await ctx.prisma.classSession.create({
      data: {
        batchId: batch.id,
        date: dateOnly(today),
        startTime: "06:00",
        endTime: "07:00",
        capacity: 10,
        status: "scheduled"
      }
    });
    sessionId = session.id;
  });

  async function makeClient(
    branchId: number,
    overrides: Record<string, unknown> = {}
  ): Promise<{ id: number; code: string; firstName: string; lastName: string }> {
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

  it("keeps front desk out and lets managers read feedback", async () => {
    await deskAgent.get("/api/v1/class-feedback").expect(403);
    await deskAgent.get("/api/v1/session-feedback").expect(403);
    await deskAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", deskCsrf)
      .send({ sessionId, clientId: clientA.id })
      .expect(403);

    await managerAgent.get("/api/v1/class-feedback").expect(200);
    await managerAgent.get("/api/v1/session-feedback").expect(200);
    await trainerAgent.get("/api/v1/class-feedback").expect(200);
  });

  it("records class feedback with client and batch details", async () => {
    const created = await trainerAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId, clientId: clientA.id, rating: 4, comments: "Good pace" })
      .expect(201);
    expect(created.body.feedback).toMatchObject({
      session_id: sessionId,
      client_id: clientA.id,
      rating: 4,
      comments: "Good pace",
      client_code: clientA.code,
      first_name: "Aarav",
      last_name: "Test",
      session_date: today,
      batch_name: "Morning batch"
    });
    expect(created.body.feedback.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await trainerAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId, clientId: clientB.id })
      .expect(201);

    const bySession = await managerAgent
      .get(`/api/v1/class-feedback?sessionId=${sessionId}`)
      .expect(200);
    expect(bySession.body.from).toBe(addDays(today, -30));
    expect(bySession.body.to).toBe(today);
    expect(bySession.body.rows).toHaveLength(2);
    expect(bySession.body.rows.map((row: { rating: number }) => row.rating).sort()).toEqual([
      4,
      5
    ]);

    const byClient = await managerAgent
      .get(`/api/v1/class-feedback?clientId=${clientA.id}`)
      .expect(200);
    expect(byClient.body.rows.map((row: { client_id: number }) => row.client_id)).toEqual([
      clientA.id
    ]);

    const future = await managerAgent
      .get(`/api/v1/class-feedback?from=${addDays(today, 1)}&to=${addDays(today, 2)}`)
      .expect(200);
    expect(future.body.rows).toEqual([]);

    await trainerAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId, clientId: clientA.id, rating: 6 })
      .expect(400);

    const foreignClient = await ctx.prisma.client.findFirstOrThrow({
      where: { branchId: branchB.id }
    });
    await trainerAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId, clientId: foreignClient.id })
      .expect(404);

    const foreignBatch = await ctx.prisma.batch.create({
      data: { branchId: branchB.id, name: "Foreign batch" }
    });
    const foreignSession = await ctx.prisma.classSession.create({
      data: {
        batchId: foreignBatch.id,
        date: dateOnly(today),
        startTime: "06:00",
        endTime: "07:00",
        capacity: 10
      }
    });
    await trainerAgent
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId: foreignSession.id, clientId: clientA.id })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "class_feedback.create" } })).toBe(2);
  });

  it("records, lists and closes session feedback", async () => {
    const first = await trainerAgent
      .post("/api/v1/session-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({
        clientId: clientA.id,
        trainerId: trainer.id,
        rating: 5,
        comments: "Need a PT slot"
      })
      .expect(201);
    expect(first.body.feedback).toMatchObject({
      client_id: clientA.id,
      trainer_id: trainer.id,
      rating: 5,
      comments: "Need a PT slot",
      status: "open",
      client_code: clientA.code,
      first_name: "Aarav",
      trainer_name: "Trainer A"
    });
    expect(first.body.feedback.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const second = await trainerAgent
      .post("/api/v1/session-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ clientId: clientB.id, trainerId: trainer.id })
      .expect(201);

    const list = await managerAgent.get("/api/v1/session-feedback").expect(200);
    expect(list.body.from).toBe(addDays(today, -30));
    expect(list.body.to).toBe(today);
    expect(list.body.rows).toHaveLength(2);

    const open = await managerAgent.get("/api/v1/session-feedback?status=open").expect(200);
    expect(open.body.rows).toHaveLength(2);

    const closed = await trainerAgent
      .post(`/api/v1/session-feedback/${first.body.feedback.id}/status`)
      .set("x-csrf-token", trainerCsrf)
      .send({ status: "closed" })
      .expect(201);
    expect(closed.body.feedback.status).toBe("closed");

    const closedList = await managerAgent
      .get("/api/v1/session-feedback?status=closed")
      .expect(200);
    expect(closedList.body.rows.map((row: { id: number }) => row.id)).toEqual([
      first.body.feedback.id
    ]);

    const deleted = await trainerAgent
      .post(`/api/v1/session-feedback/${second.body.feedback.id}/status`)
      .set("x-csrf-token", trainerCsrf)
      .send({ status: "deleted" })
      .expect(201);
    expect(deleted.body.feedback.status).toBe("deleted");

    const everything = await managerAgent.get("/api/v1/session-feedback").expect(200);
    expect(everything.body.rows).toHaveLength(2);
    const onlyDeleted = await managerAgent
      .get("/api/v1/session-feedback?status=deleted")
      .expect(200);
    expect(onlyDeleted.body.rows).toHaveLength(1);

    await trainerAgent
      .post(`/api/v1/session-feedback/${first.body.feedback.id}/status`)
      .set("x-csrf-token", trainerCsrf)
      .send({ status: "sick" })
      .expect(400);

    const foreignClient = await ctx.prisma.client.findFirstOrThrow({
      where: { branchId: branchB.id }
    });
    await trainerAgent
      .post("/api/v1/session-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ clientId: foreignClient.id })
      .expect(404);

    const foreignFeedback = await ctx.prisma.sessionFeedback.create({
      data: { clientId: foreignClient.id, rating: 4, status: "open" }
    });
    await trainerAgent
      .post(`/api/v1/session-feedback/${foreignFeedback.id}/status`)
      .set("x-csrf-token", trainerCsrf)
      .send({ status: "closed" })
      .expect(404);

    const foreignList = await ownerBAgent.get("/api/v1/session-feedback").expect(200);
    expect(foreignList.body.rows.map((row: { id: number }) => row.id)).toEqual([foreignFeedback.id]);

    expect(await ctx.prisma.auditLog.count({ where: { action: "session_feedback.create" } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "session_feedback.status" } })).toBe(2);
  });
});

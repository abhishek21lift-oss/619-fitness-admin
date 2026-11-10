import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, kolkataDayStart, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("programs", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let trainer: { id: number };
  let managerAgent: Agent;
  let managerCsrf: string;
  let trainerAgent: Agent;
  let trainerCsrf: string;
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;
  let clientA: { id: number; code: string; firstName: string; phone: string };
  let clientB: { id: number; code: string; firstName: string; phone: string };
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

    ({ agent: managerAgent, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: trainerAgent, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));

    clientA = await makeClient(branchA.id, { firstName: "Aarav" });
    clientB = await makeClient(branchA.id, { firstName: "Bela" });
    await makeClient(branchB.id, { firstName: "Foreign" });

    await ctx.prisma.attendance.create({
      data: {
        branchId: branchA.id,
        clientId: clientA.id,
        checkinAt: new Date(),
        source: "manual"
      }
    });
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

  function createProgram(body: Record<string, unknown>, agent = managerAgent, csrf = managerCsrf) {
    return agent.post("/api/v1/programs").set("x-csrf-token", csrf).send(body);
  }

  it("lets trainers manage programs and keeps front desk out", async () => {
    await deskAgent.get("/api/v1/programs").expect(403);
    await deskAgent
      .post("/api/v1/programs")
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Nope" })
      .expect(403);

    await trainerAgent.get("/api/v1/programs").expect(200);
    const created = await trainerAgent
      .post("/api/v1/programs")
      .set("x-csrf-token", trainerCsrf)
      .send({ name: "Trainer program" })
      .expect(201);
    expect(created.body.program.trainer_id).toBeNull();
  });

  it("creates, lists, updates and toggles programs", async () => {
    const created = await createProgram({
      name: " 12-Week Transformation ",
      description: "Strength and conditioning",
      schedule: "Mon/Wed/Fri",
      startDate: today,
      endDate: addDays(today, 30),
      capacity: 20,
      trainerId: trainer.id,
      pricePaise: 500000
    }).expect(201);

    expect(created.body.program).toMatchObject({
      branch_id: branchA.id,
      name: "12-Week Transformation",
      description: "Strength and conditioning",
      schedule: "Mon/Wed/Fri",
      start_date: today,
      end_date: addDays(today, 30),
      capacity: 20,
      trainer_id: trainer.id,
      trainer_name: "Trainer A",
      price_paise: 500000,
      active: true,
      enrolled: 0
    });
    expect(created.body.program.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const id = created.body.program.id as number;

    const minimal = await createProgram({ name: "Open program" }).expect(201);
    expect(minimal.body.program).toMatchObject({
      capacity: 0,
      price_paise: 0,
      start_date: null,
      end_date: null,
      trainer_id: null,
      active: true
    });

    const search = await managerAgent.get("/api/v1/programs?q=strength").expect(200);
    expect(search.body.rows.map((row: { id: number }) => row.id)).toEqual([id]);
    const emptySearch = await managerAgent.get("/api/v1/programs?q=missing").expect(200);
    expect(emptySearch.body.rows).toEqual([]);

    const updated = await managerAgent
      .patch(`/api/v1/programs/${id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Transformation", capacity: 30, pricePaise: 600000 })
      .expect(200);
    expect(updated.body.program).toMatchObject({
      id,
      name: "Transformation",
      capacity: 30,
      price_paise: 600000
    });

    await managerAgent
      .patch(`/api/v1/programs/${id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ endDate: addDays(today, -1) })
      .expect(400);
    await createProgram({ name: "Bad dates", startDate: today, endDate: addDays(today, -1) }).expect(400);
    await createProgram({ name: "Negative capacity", capacity: -1 }).expect(400);
    await createProgram({ name: "Negative price", pricePaise: -1 }).expect(400);

    const foreignTrainer = await createProgram({
      name: "Foreign trainer",
      trainerId: 999999
    }).expect(404);
    expect(foreignTrainer.body.error.code).toBe("NOT_FOUND");

    const toggled = await managerAgent
      .post(`/api/v1/programs/${id}/toggle`)
      .set("x-csrf-token", managerCsrf)
      .expect(201);
    expect(toggled.body.program.active).toBe(false);

    const inactive = await managerAgent.get("/api/v1/programs?active=0").expect(200);
    expect(inactive.body.rows.map((row: { id: number }) => row.id)).toEqual([id]);

    await ownerBAgent.get(`/api/v1/programs/${id}`).expect(404);
    await ownerBAgent
      .patch(`/api/v1/programs/${id}`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ name: "Hijacked" })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "program.create" } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "program.update" } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "program.toggle" } })).toBe(1);
  });

  it("enrolls and unenrolls members", async () => {
    const created = await createProgram({ name: "Members program" }).expect(201);
    const id = created.body.program.id as number;

    const before = await managerAgent.get(`/api/v1/programs/${id}/members`).expect(200);
    expect(before.body.members).toEqual([]);
    expect(
      before.body.available.map((row: { id: number }) => row.id).sort((a: number, b: number) => a - b)
    ).toEqual([clientA.id, clientB.id].sort((a, b) => a - b));

    const added = await managerAgent
      .post(`/api/v1/programs/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [clientA.id, clientB.id, clientA.id] })
      .expect(201);
    expect(added.body).toEqual({ added: 2 });

    const again = await managerAgent
      .post(`/api/v1/programs/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [clientA.id] })
      .expect(201);
    expect(again.body).toEqual({ added: 0 });

    const after = await managerAgent.get(`/api/v1/programs/${id}/members`).expect(200);
    expect(after.body.members).toHaveLength(2);
    expect(after.body.members[0]).toMatchObject({
      id: clientA.id,
      first_name: "Aarav",
      status: "active",
      visits: 1
    });
    expect(after.body.members[0].joined_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(after.body.available).toEqual([]);

    const removed = await managerAgent
      .delete(`/api/v1/programs/${id}/members/${clientA.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(200);
    expect(removed.body).toEqual({ removed: true });

    const foreignClient = await ctx.prisma.client.findFirstOrThrow({
      where: { branchId: branchB.id }
    });
    await managerAgent
      .delete(`/api/v1/programs/${id}/members/${foreignClient.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);
    await managerAgent
      .post(`/api/v1/programs/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [foreignClient.id] })
      .expect(404);

    const deleted = await makeClient(branchA.id, { status: "deleted" });
    await managerAgent
      .post(`/api/v1/programs/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [deleted.id] })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "program.members.add" } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "program.members.remove" } })).toBe(1);
  });

  it("counts visits inside the program window", async () => {
    const created = await createProgram({
      name: "12-Week Transformation",
      capacity: 20,
      pricePaise: 500000,
      startDate: today,
      endDate: today
    }).expect(201);
    const id = created.body.program.id as number;

    await managerAgent
      .post(`/api/v1/programs/${id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [clientA.id, clientB.id] })
      .expect(201);

    await ctx.prisma.attendance.create({
      data: {
        branchId: branchA.id,
        clientId: clientA.id,
        checkinAt: new Date(kolkataDayStart(today).getTime() - 86400000),
        checkoutAt: new Date(kolkataDayStart(today).getTime() - 86400000 + 3600000),
        source: "manual"
      }
    });

    const attendance = await managerAgent
      .get(`/api/v1/programs/attendance?programId=${id}`)
      .expect(200);
    expect(attendance.body.from).toBe(today);
    expect(attendance.body.to).toBe(today);
    expect(attendance.body.programs.map((row: { id: number }) => row.id)).toContain(id);
    expect(attendance.body.program).toMatchObject({ id, name: "12-Week Transformation" });
    expect(attendance.body.members).toHaveLength(2);
    expect(attendance.body.members[0]).toMatchObject({
      first_name: "Aarav",
      visits: 1
    });
    expect(attendance.body.members[1]).toMatchObject({
      first_name: "Bela",
      visits: 0
    });

    await ownerBAgent
      .get(`/api/v1/programs/attendance?programId=${id}`)
      .expect(404);
  });
});

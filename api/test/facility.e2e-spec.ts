import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, kolkataDateTime, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("facility records", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
  let managerBCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;

  const today = todayISO();

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(
    path: string,
    body: Record<string, unknown>,
    agent = manager,
    csrf = managerCsrf
  ) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  it("creates, lists, searches, updates and deletes equipment", async () => {
    const created = await post("/facility/equipment", {
      name: "Treadmill",
      serialNumber: "TR-1",
      purchaseDate: "2026-01-15",
      status: "Working"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      name: "Treadmill",
      serial_number: "TR-1",
      purchase_date: "2026-01-15",
      status: "Working"
    });
    expect(created.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const list = await manager.get("/api/v1/facility/equipment").expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, limit: 25 });
    expect(list.body.rows).toHaveLength(1);

    const found = await manager.get("/api/v1/facility/equipment?q=treadmill").expect(200);
    expect(found.body.total).toBe(1);
    const missing = await manager.get("/api/v1/facility/equipment?q=crossfit").expect(200);
    expect(missing.body.total).toBe(0);

    const updated = await patch(`/facility/equipment/${created.body.id}`, {
      name: "Treadmill 2",
      status: "Faulty"
    }).expect(200);
    expect(updated.body).toMatchObject({
      id: created.body.id,
      name: "Treadmill 2",
      serial_number: "TR-1",
      status: "Faulty"
    });

    const deleted = await remove(`/facility/equipment/${created.body.id}`).expect(200);
    expect(deleted.body).toEqual({ deleted: true });
    expect((await manager.get("/api/v1/facility/equipment").expect(200)).body.total).toBe(0);

    for (const action of ["equipment.create", "equipment.update", "equipment.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("creates, updates and deletes notices, rules and events", async () => {
    const notice = await post("/facility/notices", {
      title: "Holiday hours",
      description: "We close at 2 pm.",
      audience: "Trainer",
      active: false
    }).expect(201);
    expect(notice.body).toMatchObject({
      branch_id: branchA.id,
      title: "Holiday hours",
      description: "We close at 2 pm.",
      audience: "Trainer",
      active: false
    });
    const noticeUpdate = await patch(`/facility/notices/${notice.body.id}`, {
      audience: "All",
      active: true
    }).expect(200);
    expect(noticeUpdate.body).toMatchObject({ audience: "All", active: true });
    expect((await remove(`/facility/notices/${notice.body.id}`).expect(200)).body).toEqual({
      deleted: true
    });

    const rule = await post("/facility/rules", {
      title: "Carry a towel",
      description: "Please wipe equipment after use."
    }).expect(201);
    expect(rule.body).toMatchObject({
      branch_id: branchA.id,
      title: "Carry a towel",
      description: "Please wipe equipment after use.",
      active: true
    });
    const ruleUpdate = await patch(`/facility/rules/${rule.body.id}`, { active: false }).expect(200);
    expect(ruleUpdate.body.active).toBe(false);
    expect((await remove(`/facility/rules/${rule.body.id}`).expect(200)).body).toEqual({
      deleted: true
    });

    const event = await post("/facility/events", {
      title: "Diwali",
      eventDate: "2026-11-08",
      type: "Public Holiday",
      wishText: "Happy Diwali!",
      description: "The gym is closed."
    }).expect(201);
    expect(event.body).toMatchObject({
      branch_id: branchA.id,
      title: "Diwali",
      event_date: "2026-11-08",
      type: "Public Holiday",
      wish_text: "Happy Diwali!",
      description: "The gym is closed.",
      active: true
    });
    const eventUpdate = await patch(`/facility/events/${event.body.id}`, {
      type: "Gym Holiday",
      active: false
    }).expect(200);
    expect(eventUpdate.body).toMatchObject({ type: "Gym Holiday", active: false });
    expect((await remove(`/facility/events/${event.body.id}`).expect(200)).body).toEqual({
      deleted: true
    });

    for (const action of [
      "notice.create",
      "notice.update",
      "notice.delete",
      "rule.create",
      "rule.update",
      "rule.delete",
      "event.create",
      "event.update",
      "event.delete"
    ]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("searches legacy columns and paginates with a total", async () => {
    for (const name of ["Alpha", "Beta", "Gamma"]) {
      await post("/facility/equipment", { name }).expect(201);
    }

    const search = await manager.get("/api/v1/facility/equipment?q=bet").expect(200);
    expect(search.body.total).toBe(1);
    expect(search.body.rows[0].name).toBe("Beta");

    const byStatus = await manager.get("/api/v1/facility/equipment?q=faulty").expect(200);
    expect(byStatus.body.total).toBe(0);
    await post("/facility/equipment", { name: "Rower", status: "Faulty" }).expect(201);
    expect((await manager.get("/api/v1/facility/equipment?q=faulty").expect(200)).body.total).toBe(1);

    for (const title of ["One", "Two", "Three"]) {
      await post("/facility/notices", { title, description: `${title} notice` }).expect(201);
    }
    const firstPage = await manager.get("/api/v1/facility/notices?page=1&limit=2").expect(200);
    expect(firstPage.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(firstPage.body.rows.map((row: { title: string }) => row.title)).toEqual([
      "Three",
      "Two"
    ]);
    const secondPage = await manager.get("/api/v1/facility/notices?page=2&limit=2").expect(200);
    expect(secondPage.body.rows.map((row: { title: string }) => row.title)).toEqual(["One"]);
  });

  it("isolates branches and returns 404 for foreign ids", async () => {
    const foreign = await ctx.prisma.equipment.create({
      data: { branchId: branchB.id, name: "Foreign bike" }
    });

    expect((await manager.get("/api/v1/facility/equipment").expect(200)).body.total).toBe(0);

    const update = await patch(`/facility/equipment/${foreign.id}`, { name: "Hijacked" }).expect(404);
    expect(update.body.error.code).toBe("NOT_FOUND");
    await remove(`/facility/equipment/${foreign.id}`).expect(404);
    await expect(
      ctx.prisma.equipment.findUniqueOrThrow({ where: { id: foreign.id } })
    ).resolves.toMatchObject({ name: "Foreign bike" });

    const own = await post("/facility/equipment", { name: "Own bike" }).expect(201);
    const managerBList = await managerB.get("/api/v1/facility/equipment").expect(200);
    expect(managerBList.body.rows.map((row: { id: number }) => row.id)).not.toContain(own.body.id);

    const foreignDelete = await managerB
      .delete(`/api/v1/facility/notices/99999`)
      .set("x-csrf-token", managerBCsrf)
      .expect(404);
    expect(foreignDelete.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects invalid bodies, unknown keys and empty updates", async () => {
    await post("/facility/equipment", {}).expect(400);
    await post("/facility/equipment", { name: "" }).expect(400);
    await post("/facility/equipment", { name: "Bike", status: "Broken" }).expect(400);
    await post("/facility/equipment", { name: "Bike", bogus: true }).expect(400);
    await post("/facility/equipment", { name: "Bike", purchaseDate: "15-01-2026" }).expect(400);

    await post("/facility/notices", { title: "Hi", audience: "Everyone" }).expect(400);
    await post("/facility/notices", { title: "Hi", unknown: 1 }).expect(400);
    await post("/facility/rules", { description: "No title" }).expect(400);

    await post("/facility/events", { title: "No date" }).expect(400);
    await post("/facility/events", { title: "Party", eventDate: today, type: "Party" }).expect(400);
    await post("/facility/events", { title: "Bad date", eventDate: "today" }).expect(400);

    const created = await post("/facility/equipment", { name: "Bike" }).expect(201);
    await patch(`/facility/equipment/${created.body.id}`, {}).expect(400);
    await patch(`/facility/equipment/${created.body.id}`, { bogus: true }).expect(400);
  });

  async function makeClient(firstName: string, lastName: string, email: string) {
    const count = await ctx.prisma.client.count();
    return ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: `YDL-${String(count + 1).padStart(4, "0")}`,
        firstName,
        lastName,
        phone: `98765${String(count + 1).padStart(5, "0")}`,
        email,
        status: "active"
      }
    });
  }

  it("reports feedback in the Kolkata day range with an average rating", async () => {
    const client = await makeClient("Aarav", "Sharma", "aarav@example.com");
    await ctx.prisma.feedback.create({
      data: {
        branchId: branchA.id,
        clientId: client.id,
        rating: 4,
        body: "Good equipment.",
        createdAt: kolkataDateTime(addDays(today, -1), "10:00")
      }
    });
    await ctx.prisma.feedback.create({
      data: {
        branchId: branchA.id,
        clientId: client.id,
        rating: 5,
        body: "Loved the trainers.",
        createdAt: kolkataDateTime(today, "09:00")
      }
    });
    await ctx.prisma.feedback.create({
      data: {
        branchId: branchA.id,
        clientId: client.id,
        rating: 1,
        body: "Old feedback.",
        createdAt: kolkataDateTime(addDays(today, -120), "09:00")
      }
    });

    const res = await manager.get("/api/v1/facility/feedback").expect(200);
    expect(res.body.from).toBe(addDays(today, -89));
    expect(res.body.to).toBe(today);
    expect(res.body.total).toBe(2);
    expect(res.body.rows).toHaveLength(2);
    expect(res.body.summary).toEqual({ count: 2, average: 4.5 });
    expect(res.body.rows[0]).toMatchObject({
      client_id: client.id,
      client_code: client.code,
      first_name: "Aarav",
      last_name: "Sharma",
      phone: client.phone,
      email: "aarav@example.com",
      rating: 5,
      body: "Loved the trainers."
    });
    expect(res.body.rows[0].created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const todayOnly = await manager
      .get(`/api/v1/facility/feedback?from=${today}&to=${today}`)
      .expect(200);
    expect(todayOnly.body.total).toBe(1);
    expect(todayOnly.body.summary).toEqual({ count: 1, average: 5 });

    const invalid = await manager
      .get(`/api/v1/facility/feedback?from=${today}&to=${addDays(today, -1)}`)
      .expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("exports feedback as guarded CSV", async () => {
    const client = await makeClient("Diya", "Patel", "diya@example.com");
    await ctx.prisma.feedback.create({
      data: {
        branchId: branchA.id,
        clientId: client.id,
        rating: 3,
        body: "=SUM(1,2)",
        createdAt: kolkataDateTime(today, "11:00")
      }
    });

    const res = await manager
      .get("/api/v1/facility/feedback/csv")
      .buffer(true)
      .parse((response, done) => {
        let text = "";
        response.on("data", (chunk) => {
          text += chunk.toString();
        });
        response.on("end", () => done(null, text));
      })
      .expect(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="feedback.csv"');

    const csv = String(res.body);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\r\n");
    expect(csv.split("\r\n")[0]).toBe(
      '\uFEFF"Feedback No.","Customer","Date & Time","Customer Email","Rating","Feedback"'
    );
    expect(csv).toContain('"Diya Patel"');
    expect(csv).toContain('"diya@example.com"');
    expect(csv).toContain(`"'=SUM(1,2)"`);
  });

  it("returns an empty feedback summary with a null average", async () => {
    const res = await manager.get("/api/v1/facility/feedback").expect(200);
    expect(res.body).toMatchObject({ total: 0, rows: [], summary: { count: 0, average: null } });
  });

  it("forbids front desk and trainers from every facility route", async () => {
    for (const [agent, csrf] of [
      [desk, deskCsrf],
      [trainer, trainerCsrf]
    ] as Array<[Agent, string]>) {
      await agent.get("/api/v1/facility/equipment").expect(403);
      await agent.get("/api/v1/facility/notices").expect(403);
      await agent.get("/api/v1/facility/rules").expect(403);
      await agent.get("/api/v1/facility/events").expect(403);
      await agent.get("/api/v1/facility/feedback").expect(403);
      await agent.get("/api/v1/facility/feedback/csv").expect(403);
      await agent
        .post("/api/v1/facility/equipment")
        .set("x-csrf-token", csrf)
        .send({ name: "Nope" })
        .expect(403);
      await agent
        .post("/api/v1/facility/notices")
        .set("x-csrf-token", csrf)
        .send({ title: "Nope" })
        .expect(403);
    }
  });
});

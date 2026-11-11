import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("appointments", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let clientA: { id: number; code: string; firstName: string };
  let clientB: { id: number };
  let desk: { id: number };
  let trainer: { id: number };
  let ownerB: { id: number };
  let deskAgent: Agent;
  let deskCsrf: string;
  let trainerAgent: Agent;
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
    desk = await createUser(ctx.prisma, {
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
    clientA = await makeClient(branchA.id);
    clientB = await makeClient(branchB.id);

    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainerAgent } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
  });

  async function makeClient(branchId: number, overrides: Record<string, unknown> = {}) {
    const suffix = ++seq;
    return ctx.prisma.client.create({
      data: {
        branchId,
        code: `YDL-${900000000 + suffix}`,
        firstName: `Client${suffix}`,
        lastName: "Test",
        phone: `98765${String(suffix).padStart(5, "0")}`,
        ...overrides
      }
    });
  }

  function createAppointment(body: Record<string, unknown>, agent = deskAgent, csrf = deskCsrf) {
    return agent.post("/api/v1/appointments").set("x-csrf-token", csrf).send(body);
  }

  it("returns branch lookups", async () => {
    const res = await deskAgent.get("/api/v1/appointments/lookups").expect(200);
    expect(res.body.staff.map((row: { id: number }) => row.id).sort((a: number, b: number) => a - b)).toEqual(
      [desk.id, trainer.id].sort((a, b) => a - b)
    );
    expect(res.body.clients.map((row: { id: number }) => row.id)).toEqual([clientA.id]);
    expect(res.body.clients[0]).toMatchObject({
      id: clientA.id,
      code: clientA.code,
      first_name: clientA.firstName,
      last_name: "Test",
      phone: clientA.phone
    });
    expect(res.body.statuses).toEqual([
      "open",
      "no_action",
      "attended",
      "no_show",
      "cancelled",
      "confirmed",
      "wait_list",
      "other"
    ]);
    expect(res.body.purposes).toContain("PT Session");

    await trainerAgent.get("/api/v1/appointments/lookups").expect(200);
  });

  it("validates the time range and queues a WhatsApp message when requested", async () => {
    const badRange = await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "18:00",
      endTime: "17:00"
    }).expect(400);
    expect(badRange.body.error.code).toBe("VALIDATION_FAILED");
    expect(badRange.body.error.fields.endTime).toBeTruthy();

    await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "18:00",
      endTime: "18:00"
    }).expect(400);
    await createAppointment({
      clientId: clientA.id,
      purpose: "",
      date: today,
      startTime: "18:00",
      endTime: "19:00"
    }).expect(400);
    await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "6pm",
      endTime: "19:00"
    }).expect(400);
    await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "18:00",
      endTime: "19:00",
      status: "sick"
    }).expect(400);

    const created = await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "18:00",
      endTime: "19:00",
      handledBy: trainer.id,
      room: "Floor 1",
      comments: "First session",
      notifyClient: true
    }).expect(201);
    expect(created.body.appointment).toMatchObject({
      branch_id: branchA.id,
      client_id: clientA.id,
      purpose: "PT Session",
      comments: "First session",
      date: today,
      start_time: "18:00",
      end_time: "19:00",
      handled_by: trainer.id,
      room: "Floor 1",
      status: "open",
      notify_client: true,
      created_by: desk.id,
      client_code: clientA.code,
      first_name: clientA.firstName,
      last_name: "Test",
      phone: clientA.phone,
      staff_name: "Trainer A"
    });
    expect(created.body.appointment.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const queued = await ctx.prisma.message.findFirstOrThrow({
      where: { relatedType: "appointment", relatedId: created.body.appointment.id }
    });
    expect(queued).toMatchObject({
      branchId: branchA.id,
      channel: "whatsapp",
      clientId: clientA.id,
      recipient: clientA.phone,
      subject: "Appointment scheduled",
      body: `Hello ${clientA.firstName}, your PT Session appointment is booked for ${today} at 18:00.`,
      status: "queued",
      provider: "local-outbox",
      relatedType: "appointment",
      relatedId: created.body.appointment.id,
      createdBy: desk.id
    });
    expect(
      await ctx.prisma.auditLog.count({
        where: { action: "appointment.create", entityId: created.body.appointment.id }
      })
    ).toBe(1);
  });

  it("rejects cross-branch clients and staff and unknown body keys", async () => {
    const foreignClient = await createAppointment({
      clientId: clientB.id,
      purpose: "Meeting",
      date: today,
      startTime: "10:00",
      endTime: "10:30"
    }).expect(404);
    expect(foreignClient.body.error.code).toBe("NOT_FOUND");

    const foreignStaff = await createAppointment({
      clientId: clientA.id,
      purpose: "Meeting",
      date: today,
      startTime: "10:00",
      endTime: "10:30",
      handledBy: ownerB.id
    }).expect(404);
    expect(foreignStaff.body.error.code).toBe("NOT_FOUND");

    await createAppointment({
      clientId: clientA.id,
      purpose: "Meeting",
      date: today,
      startTime: "10:00",
      endTime: "10:30",
      notify_client: true
    }).expect(400);
  });

  it("lists the day view with filters and ordering", async () => {
    const second = await makeClient(branchA.id);
    const first = await createAppointment({
      clientId: clientA.id,
      purpose: "PT Session",
      date: today,
      startTime: "09:00",
      endTime: "10:00",
      handledBy: trainer.id
    }).expect(201);
    const nextDay = await createAppointment({
      clientId: second.id,
      purpose: "Meeting",
      date: addDays(today, 1),
      startTime: "08:00",
      endTime: "09:00",
      handledBy: desk.id
    }).expect(201);
    await createAppointment({
      clientId: clientA.id,
      purpose: "Meeting",
      date: today,
      startTime: "11:00",
      endTime: "12:00",
      handledBy: desk.id
    }).expect(201);
    await ctx.prisma.appointment.create({
      data: {
        branchId: branchB.id,
        clientId: clientB.id,
        purpose: "Meeting",
        date: new Date(`${today}T00:00:00Z`),
        startTime: "07:00",
        endTime: "08:00"
      }
    });

    const day = await deskAgent
      .get(`/api/v1/appointments?from=${today}&to=${today}`)
      .expect(200);
    expect(day.body.from).toBe(today);
    expect(day.body.to).toBe(today);
    expect(day.body.rows).toHaveLength(2);
    expect(day.body.rows.map((row: { purpose: string }) => row.purpose)).toEqual([
      "PT Session",
      "Meeting"
    ]);
    expect(day.body.rows[0].id).toBe(first.body.appointment.id);

    const todayDefault = await deskAgent.get("/api/v1/appointments").expect(200);
    expect(todayDefault.body.from).toBe(today);
    expect(todayDefault.body.to).toBe(today);

    const filtered = await deskAgent
      .get(`/api/v1/appointments?from=${addDays(today, -1)}&to=${addDays(today, 2)}&status=open&purpose=Meeting&staffId=${desk.id}`)
      .expect(200);
    expect(filtered.body.rows).toHaveLength(2);
    expect(filtered.body.rows[1].id).toBe(nextDay.body.appointment.id);

    const trainerView = await trainerAgent
      .get(`/api/v1/appointments?from=${today}&to=${today}`)
      .expect(200);
    expect(trainerView.body.rows.length).toBe(2);

    const invalid = await deskAgent
      .get(`/api/v1/appointments?from=${today}&to=${addDays(today, -1)}`)
      .expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("updates and hard-deletes an appointment", async () => {
    const created = await createAppointment({
      clientId: clientA.id,
      purpose: "Meeting",
      date: today,
      startTime: "10:00",
      endTime: "10:30"
    }).expect(201);
    const id = created.body.appointment.id as number;
    expect(await ctx.prisma.message.count({ where: { relatedType: "appointment" } })).toBe(0);

    const updated = await deskAgent
      .patch(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", deskCsrf)
      .send({
        purpose: "Diet Consultation",
        startTime: "11:00",
        endTime: "12:00",
        handledBy: trainer.id,
        notifyClient: false
      })
      .expect(200);
    expect(updated.body.appointment).toMatchObject({
      id,
      purpose: "Diet Consultation",
      start_time: "11:00",
      end_time: "12:00",
      handled_by: trainer.id,
      notify_client: false,
      date: today,
      client_id: clientA.id
    });

    expect(await ctx.prisma.message.count({ where: { relatedType: "appointment" } })).toBe(0);

    const other = await makeClient(branchA.id, { firstName: "Other" });
    await deskAgent
      .patch(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: other.id, notifyClient: true })
      .expect(200);
    const notified = await ctx.prisma.message.findFirstOrThrow({
      where: { relatedType: "appointment", relatedId: id }
    });
    expect(notified).toMatchObject({
      channel: "whatsapp",
      clientId: other.id,
      recipient: other.phone,
      subject: "Appointment scheduled",
      body: `Hello ${other.firstName}, your Diet Consultation appointment is booked for ${today} at 11:00.`,
      status: "queued",
      provider: "local-outbox",
      createdBy: desk.id
    });

    const invalid = await deskAgent
      .patch(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", deskCsrf)
      .send({ endTime: "10:00" })
      .expect(400);
    expect(invalid.body.error.fields.endTime).toBeTruthy();

    const duplicateTime = await deskAgent
      .patch(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", deskCsrf)
      .send({ clientId: clientB.id })
      .expect(404);
    expect(duplicateTime.body.error.code).toBe("NOT_FOUND");

    await ownerBAgent
      .patch(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ purpose: "Meeting" })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "appointment.update" } })).toBe(2);

    const removed = await deskAgent
      .delete(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", deskCsrf)
      .expect(200);
    expect(removed.body).toEqual({ deleted: true });
    expect(await ctx.prisma.appointment.findUnique({ where: { id } })).toBeNull();
    expect(await ctx.prisma.auditLog.count({ where: { action: "appointment.delete" } })).toBe(1);

    await ownerBAgent
      .delete(`/api/v1/appointments/${id}`)
      .set("x-csrf-token", ownerBCsrf)
      .expect(404);
  });

  it("updates status and enforces the schema", async () => {
    const created = await createAppointment({
      clientId: clientA.id,
      purpose: "Telephonic appointment",
      date: today,
      startTime: "15:00",
      endTime: "15:30"
    }).expect(201);
    const id = created.body.appointment.id as number;

    const attended = await deskAgent
      .post(`/api/v1/appointments/${id}/status`)
      .set("x-csrf-token", deskCsrf)
      .send({ status: "attended" })
      .expect(201);
    expect(attended.body.appointment.status).toBe("attended");
    expect(
      (await ctx.prisma.appointment.findUniqueOrThrow({ where: { id } })).status
    ).toBe("attended");

    await deskAgent
      .post(`/api/v1/appointments/${id}/status`)
      .set("x-csrf-token", deskCsrf)
      .send({ status: "sick" })
      .expect(400);

    await ownerBAgent
      .post(`/api/v1/appointments/${id}/status`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ status: "cancelled" })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "appointment.status" } })).toBe(1);
  });
});

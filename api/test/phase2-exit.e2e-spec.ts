import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("Phase 2 exit scenario", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let planId: number;
  let trainerId: number;
  let deskId: number;
  let desk: Agent;
  let csrf: string;
  let manager: Agent;
  let managerCsrf: string;
  let owner: Agent;
  let ownerCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let today: string;
  let otherClientId: number;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    today = todayISO();

    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    const branchId = branch.id;

    await createUser(ctx.prisma, {
      branchId,
      role: "owner",
      email: "owner@example.com",
      name: "Owner"
    });
    await createUser(ctx.prisma, {
      branchId,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    const deskUser = await createUser(ctx.prisma, {
      branchId,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk Staff"
    });
    deskId = deskUser.id;
    const trainerUser = await createUser(ctx.prisma, {
      branchId,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer"
    });
    trainerId = trainerUser.id;

    ({ agent: desk, csrfToken: csrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(
      app,
      "manager@example.com"
    ));
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(
      app,
      "trainer@example.com"
    ));

    const plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId,
        name: "Monthly",
        pricePaise: 210000,
        discountPricePaise: 210000,
        totalPricePaise: 210000,
        tenureValue: 1,
        tenureUnit: "months"
      }
    });
    planId = plan.id;

    const other = await desk
      .post("/api/v1/members")
      .set("x-csrf-token", csrf)
      .send({ firstName: "Bela", phone: "9000000002" })
      .expect(201);
    otherClientId = other.body.member.id as number;
  });

  it("runs one front-desk day from enquiry to feedback", async () => {
    // Enquiry → follow-up → conversion
    const enquiry = await desk
      .post("/api/v1/enquiries")
      .set("x-csrf-token", csrf)
      .send({
        firstName: "Asha",
        phone: "9000000001",
        sourcePromo: "Walk In",
        interestedServiceIds: [],
        expectedValuePaise: 210000,
        followUp: { response: "Follow up Again", convertibility: "Hot", dueDate: today }
      })
      .expect(201);
    const clientId = enquiry.body.client.id as number;

    const followups = await desk.get("/api/v1/followups?tab=due").expect(200);
    expect(followups.body.rows).toHaveLength(1);
    await desk
      .post(`/api/v1/followups/${followups.body.rows[0].id}/complete`)
      .set("x-csrf-token", csrf)
      .send({ outcome: "done", response: "Interested" })
      .expect(201);

    const sale = await desk
      .post("/api/v1/subscriptions")
      .set("x-csrf-token", csrf)
      .send({
        clientId,
        planId,
        enquiryId: enquiry.body.enquiry.id,
        receivedAmountPaise: 210000
      })
      .expect(201);
    expect(sale.body.subscription.status).toBe("active");
    expect(
      await ctx.prisma.enquiry.findUniqueOrThrow({ where: { id: enquiry.body.enquiry.id } })
    ).toMatchObject({ status: "converted", stage: "successful" });

    // Check-in → traffic → check-out
    const checkin = await desk
      .post("/api/v1/attendance/check-in")
      .set("x-csrf-token", csrf)
      .send({ clientId })
      .expect(201);
    expect(
      (await desk.get("/api/v1/attendance/traffic?current=1").expect(200)).body.summary.current
    ).toBe(1);
    await desk
      .post(`/api/v1/attendance/${checkin.body.attendance.id}/check-out`)
      .set("x-csrf-token", csrf)
      .expect(201);
    expect(
      (await desk.get("/api/v1/attendance/traffic?current=1").expect(200)).body.rows
    ).toHaveLength(0);

    // Batch, session, last seat, class attendance
    const batch = await manager
      .post("/api/v1/batches")
      .set("x-csrf-token", managerCsrf)
      .send({
        name: "Evening Strength",
        capacity: 1,
        trainerId,
        slots: [{ weekday: 1, startTime: "18:00", endTime: "19:00" }]
      })
      .expect(201);
    const session = await manager
      .post("/api/v1/class-sessions")
      .set("x-csrf-token", managerCsrf)
      .send({ batchId: batch.body.batch.id, date: today })
      .expect(201);
    const first = await manager
      .post(`/api/v1/class-sessions/${session.body.session.id}/bookings`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientId })
      .expect(201);
    const second = await manager
      .post(`/api/v1/class-sessions/${session.body.session.id}/bookings`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientId: otherClientId })
      .expect(201);
    expect([first.body.booking.status, second.body.booking.status].sort()).toEqual([
      "booked",
      "waiting"
    ]);

    await manager
      .post(`/api/v1/bookings/${first.body.booking.id}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "attended" })
      .expect(201);
    const classRow = await ctx.prisma.attendance.findFirstOrThrow({
      where: { clientId, source: "class" },
      orderBy: { id: "desc" }
    });
    expect(classRow.batchId).toBe(batch.body.batch.id);

    // Appointment
    const appointment = await desk
      .post("/api/v1/appointments")
      .set("x-csrf-token", csrf)
      .send({
        clientId,
        purpose: "PT Session",
        date: today,
        startTime: "18:00",
        endTime: "19:00",
        handledBy: trainerId,
        notifyClient: true
      })
      .expect(201);
    await desk
      .post(`/api/v1/appointments/${appointment.body.appointment.id}/status`)
      .set("x-csrf-token", csrf)
      .send({ status: "attended" })
      .expect(201);

    // Staff attendance, target, leave
    await desk
      .post("/api/v1/attendance/staff/mark")
      .set("x-csrf-token", csrf)
      .send({ date: today, status: "present", userIds: [trainerId] })
      .expect(201);
    await manager
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({
        period: today.slice(0, 7),
        rows: [{ userId: trainerId, targetPaise: 500000, achievedPaise: 0 }]
      })
      .expect(200);
    const leave = await manager
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", managerCsrf)
      .send({ userId: trainerId, fromDate: today, toDate: today, reason: "Personal" })
      .expect(201);
    await manager
      .post(`/api/v1/staff/leave-requests/${leave.body.leave.id}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "approved" })
      .expect(201);

    // Program, enrollment, visits, feedback
    const program = await manager
      .post("/api/v1/programs")
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Foundation", startDate: today, endDate: today, pricePaise: 100000 })
      .expect(201);
    await manager
      .post(`/api/v1/programs/${program.body.program.id}/members`)
      .set("x-csrf-token", managerCsrf)
      .send({ clientIds: [clientId] })
      .expect(201);
    const attendance = await manager
      .get(`/api/v1/programs/attendance?programId=${program.body.program.id}`)
      .expect(200);
    expect(attendance.body.members[0].visits).toBe(2);

    await trainer
      .post("/api/v1/class-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ sessionId: session.body.session.id, clientId, rating: 5, comments: "Strong session" })
      .expect(201);
    const feedback = await trainer
      .post("/api/v1/session-feedback")
      .set("x-csrf-token", trainerCsrf)
      .send({ clientId, trainerId, rating: 4 })
      .expect(201);
    await trainer
      .post(`/api/v1/session-feedback/${feedback.body.feedback.id}/status`)
      .set("x-csrf-token", trainerCsrf)
      .send({ status: "closed" })
      .expect(201);
  });

  it("enforces the Phase 2 permission boundaries", async () => {
    await desk.get("/api/v1/staff").expect(403);
    await desk.get("/api/v1/staff/access-control").expect(403);
    await desk.get("/api/v1/batches").expect(403);
    await desk.get("/api/v1/class-feedback").expect(403);
    await desk
      .post("/api/v1/programs")
      .set("x-csrf-token", csrf)
      .send({ name: "Nope" })
      .expect(403);
    await trainer
      .post("/api/v1/enquiries")
      .set("x-csrf-token", trainerCsrf)
      .send({ firstName: "Nope", phone: "9000000009" })
      .expect(403);
    await manager.get("/api/v1/staff/access-control").expect(403);
    await manager
      .patch(`/api/v1/staff/${deskId}/access`)
      .set("x-csrf-token", managerCsrf)
      .send({ role: "manager", permissions: [] })
      .expect(403);
    await owner
      .patch(`/api/v1/staff/${deskId}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "front_desk", permissions: ["staff:access"] })
      .expect(400);
  });
});

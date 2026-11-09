import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { resetDb } from "./helpers/db.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("members", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let trainerA: { id: number };
  let trainerB: { id: number };
  let ownerAgent: Agent;
  let ownerCsrf: string;
  let ownerBAgent: Agent;
  let activePlan: { id: number };

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchB = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "owner",
      email: "owner@example.com"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com"
    });
    trainerA = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer-a@example.com",
      name: "Trainer A"
    });
    trainerB = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer-b@example.com",
      name: "Trainer B"
    });
    activePlan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId: branchA.id,
        name: "Gold Membership",
        tenureValue: 1,
        tenureUnit: "months",
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000,
        sequence: 1
      }
    });
    await ctx.prisma.membershipPlan.create({
      data: {
        branchId: branchA.id,
        name: "Retired Plan",
        active: false,
        sequence: 2
      }
    });
    await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Personal Training" }
    });
    await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Retired Service", active: false }
    });
    await ctx.prisma.service.create({ data: { branchId: null, name: "Global Service" } });

    ({ agent: ownerAgent, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: ownerBAgent } = await loginAgent(app, "owner-b@example.com"));
  });

  function createMember(
    body: Record<string, unknown> = {},
    agent = ownerAgent,
    csrf = ownerCsrf
  ) {
    return agent
      .post("/api/v1/members")
      .set("x-csrf-token", csrf)
      .send({ firstName: "Test", phone: "9876543210", ...body });
  }

  it("creates an enquiry member with a generated code", async () => {
    const res = await createMember({
      lastName: "Member",
      email: "test@example.com",
      emergencyName: "Next of kin",
      emergencyPhone: "99999 88888"
    }).expect(201);

    expect(res.body.member.code).toMatch(/^YDL-\d+$/);
    expect(res.body.member.status).toBe("enquiry");
    expect(res.body.member.phone).toBe("9876543210");
    expect(res.body.member.email).toBe("test@example.com");
    expect(res.body.member.source_promo).toBe("Unknown");
    expect(res.body.member.emergency.phone).toBe("9999988888");

    const audit = await ctx.prisma.auditLog.findFirst({ where: { action: "client.create" } });
    expect(audit?.entityId).toBe(res.body.member.id);
  });

  it("rejects unknown fields, missing required values and a missing CSRF token", async () => {
    const unknown = await createMember({ branchId: 2 }).expect(400);
    expect(unknown.body.error.code).toBe("VALIDATION_FAILED");
    expect(unknown.body.error.fields.branchId).toBeTruthy();

    const missing = await createMember({ firstName: "" }).expect(400);
    expect(missing.body.error.code).toBe("VALIDATION_FAILED");
    expect(missing.body.error.fields.firstName).toBeTruthy();

    const noToken = await ownerAgent
      .post("/api/v1/members")
      .send({ firstName: "No token", phone: "9876543211" })
      .expect(403);
    expect(noToken.body.error.code).toBe("CSRF_INVALID");
  });

  it("returns 409 DUPLICATE_PHONE with the existing member id", async () => {
    const first = await createMember({ phone: "98765-43210" }).expect(201);
    const duplicate = await createMember({ firstName: "Again", phone: "9876543210" }).expect(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_PHONE");
    expect(duplicate.body.error.fields.existingId).toBe(String(first.body.member.id));
  });

  it("lists only the session branch and filters by search, status and page", async () => {
    const asha = await createMember({ firstName: "Asha", phone: "9000000001" }).expect(201);
    const ravi = await createMember({ firstName: "Ravi", phone: "9000000002" }).expect(201);
    await ctx.prisma.client.update({
      where: { id: ravi.body.member.id },
      data: { status: "active" }
    });
    await ctx.prisma.client.create({
      data: {
        branchId: branchB.id,
        code: "YDL-900000001",
        firstName: "Other branch",
        phone: "9000000003"
      }
    });

    const all = await ownerAgent.get("/api/v1/members?page=1&limit=25").expect(200);
    expect(all.body.total).toBe(2);
    expect(all.body.rows.map((row: { id: number }) => row.id).sort()).toEqual(
      [asha.body.member.id, ravi.body.member.id].sort()
    );

    const search = await ownerAgent.get("/api/v1/members?q=Ravi").expect(200);
    expect(search.body.total).toBe(1);
    expect(search.body.rows[0].id).toBe(ravi.body.member.id);

    const enquiry = await ownerAgent.get("/api/v1/members?status=enquiry").expect(200);
    expect(enquiry.body.total).toBe(1);
    expect(enquiry.body.rows[0].id).toBe(asha.body.member.id);

    const everyStatus = await ownerAgent.get("/api/v1/members?status=all").expect(200);
    expect(everyStatus.body.total).toBe(2);

    const secondPage = await ownerAgent.get("/api/v1/members?page=2&limit=1").expect(200);
    expect(secondPage.body.rows).toHaveLength(1);
    expect(secondPage.body.page).toBe(2);
  });

  it("returns member detail with subscriptions and balances", async () => {
    const created = await createMember({
      phone: "9010000001",
      assignedTrainerId: trainerA.id
    }).expect(201);
    const clientId = created.body.member.id;
    const subscription = await ctx.prisma.subscription.create({
      data: {
        branchId: branchA.id,
        code: "SUB-100000001",
        clientId,
        planId: activePlan.id,
        trainerId: trainerA.id,
        startDate: new Date("2026-11-05T00:00:00.000Z"),
        endDate: new Date("2026-12-04T00:00:00.000Z"),
        totalAmountPaise: 200000,
        status: "active"
      }
    });
    await ctx.prisma.payment.create({
      data: {
        branchId: branchA.id,
        receiptNo: "RCPT-000001",
        clientId,
        subscriptionId: subscription.id,
        amountPaise: 100000,
        totalPaise: 200000,
        paidAt: new Date("2026-11-05T00:00:00.000Z")
      }
    });
    await ctx.prisma.payment.create({
      data: {
        branchId: branchA.id,
        receiptNo: "RCPT-000002",
        clientId,
        subscriptionId: subscription.id,
        amountPaise: 50000,
        totalPaise: 200000,
        status: "cancelled",
        paidAt: new Date("2026-11-05T00:00:00.000Z")
      }
    });
    await ctx.prisma.writeOff.create({
      data: {
        branchId: branchA.id,
        clientId,
        subscriptionId: subscription.id,
        amountPaise: 25000,
        date: new Date("2026-11-05T00:00:00.000Z")
      }
    });

    const detail = await ownerAgent.get(`/api/v1/members/${clientId}`).expect(200);
    expect(detail.body.member.id).toBe(clientId);
    expect(detail.body.member.membership_end).toBe("2026-12-04");
    expect(detail.body.member.membership_status).toBe("active");
    expect(detail.body.member.trainer).toEqual({
      id: trainerA.id,
      name: "Trainer A",
      phone: null
    });
    expect(detail.body.subscriptions).toHaveLength(1);
    expect(detail.body.subscriptions[0]).toMatchObject({
      plan_name: "Gold Membership",
      trainer_name: "Trainer A",
      start_date: "2026-11-05",
      end_date: "2026-12-04",
      total_amount_paise: 200000,
      paid_paise: 100000,
      written_off_paise: 25000,
      balance_paise: 75000
    });
  });

  it("updates only supplied fields and keeps the emergency contact when it is omitted", async () => {
    const created = await createMember({
      phone: "9020000001",
      email: "before@example.com",
      emergencyName: "Kin",
      emergencyPhone: "9999988888"
    }).expect(201);
    const id = created.body.member.id;

    const updated = await ownerAgent
      .patch(`/api/v1/members/${id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ email: "after@example.com", assignedTrainerId: trainerA.id })
      .expect(200);
    expect(updated.body.member.first_name).toBe("Test");
    expect(updated.body.member.email).toBe("after@example.com");
    expect(updated.body.member.assigned_trainer_id).toBe(trainerA.id);
    expect(updated.body.member.emergency).toMatchObject({
      name: "Kin",
      phone: "9999988888"
    });

    const partialEmergency = await ownerAgent
      .patch(`/api/v1/members/${id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ emergencyPhone: "9111111111" })
      .expect(200);
    expect(partialEmergency.body.member.emergency).toMatchObject({
      name: "Kin",
      phone: "9111111111"
    });

    const clearedName = await ownerAgent
      .patch(`/api/v1/members/${id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ firstName: "" })
      .expect(400);
    expect(clearedName.body.error.code).toBe("VALIDATION_FAILED");
    expect(clearedName.body.error.fields.firstName).toBeTruthy();

    const clearedPhone = await ownerAgent
      .patch(`/api/v1/members/${id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ phone: "" })
      .expect(400);
    expect(clearedPhone.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("limits a trainer to assigned members", async () => {
    const mine = await createMember(
      { firstName: "Mine", phone: "9030000001", assignedTrainerId: trainerA.id },
      ownerAgent,
      ownerCsrf
    ).expect(201);
    const theirs = await createMember(
      { firstName: "Theirs", phone: "9030000002", assignedTrainerId: trainerB.id },
      ownerAgent,
      ownerCsrf
    ).expect(201);

    const { agent: trainerAgent, csrfToken: trainerCsrf } = await loginAgent(
      app,
      "trainer-a@example.com"
    );

    const list = await trainerAgent.get("/api/v1/members").expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.rows[0].id).toBe(mine.body.member.id);

    await trainerAgent.get(`/api/v1/members/${theirs.body.member.id}`).expect(404);

    const denied = await trainerAgent
      .post("/api/v1/members")
      .set("x-csrf-token", trainerCsrf)
      .send({ firstName: "Nope", phone: "9030000003" })
      .expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("returns 404 for another branch's member", async () => {
    const mine = await createMember({ phone: "9040000001" }).expect(201);
    const theirs = await ctx.prisma.client.create({
      data: {
        branchId: branchB.id,
        code: "YDL-900000002",
        firstName: "Other branch",
        phone: "9040000002"
      }
    });

    await ownerAgent.get(`/api/v1/members/${theirs.id}`).expect(404);
    await ownerBAgent.get(`/api/v1/members/${mine.body.member.id}`).expect(404);
    await ownerBAgent.get(`/api/v1/members/${theirs.id}`).expect(200);
  });

  it("lists birthdays for the requested month", async () => {
    const march = await createMember({ phone: "9050000001", dob: "1990-03-15" }).expect(201);
    await createMember({ phone: "9050000002", dob: "1992-04-02" }).expect(201);
    await createMember({ phone: "9050000003" }).expect(201);

    const result = await ownerAgent.get("/api/v1/members/birthdays?month=03").expect(200);
    expect(result.body.month).toBe("03");
    expect(result.body.rows).toHaveLength(1);
    expect(result.body.rows[0].id).toBe(march.body.member.id);

    const shortMonth = await ownerAgent.get("/api/v1/members/birthdays?month=3").expect(200);
    expect(shortMonth.body.rows).toHaveLength(1);

    const invalid = await ownerAgent.get("/api/v1/members/birthdays?month=13").expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("returns active plans, services and trainers in lookups", async () => {
    const inactiveTrainer = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "inactive-trainer@example.com",
      name: "Inactive Trainer"
    });
    await ctx.prisma.user.update({
      where: { id: inactiveTrainer.id },
      data: { isActive: false }
    });

    const lookups = await ownerAgent.get("/api/v1/lookups").expect(200);
    expect(lookups.body.plans.map((plan: { name: string }) => plan.name)).toEqual([
      "Gold Membership"
    ]);
    expect(lookups.body.plans[0].total_price_paise).toBe(200000);
    expect(lookups.body.services.map((service: { name: string }) => service.name)).toEqual([
      "Global Service",
      "Personal Training"
    ]);
    expect(lookups.body.trainers.map((trainer: { name: string }) => trainer.name).sort()).toEqual([
      "Trainer A",
      "Trainer B"
    ]);
    expect(
      lookups.body.users.map((user: { name: string }) => user.name).sort()
    ).toEqual(["Trainer A", "Trainer B", "owner@example.com"]);
  });
});

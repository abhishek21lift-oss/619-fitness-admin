import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { INestApplication } from "@nestjs/common";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("staff", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let owner: { id: number };
  let manager: { id: number };
  let desk: { id: number };
  let trainer: { id: number };
  let ownerB: { id: number };
  let ownerAgent: Agent;
  let ownerCsrf: string;
  let managerAgent: Agent;
  let managerCsrf: string;
  let deskAgent: Agent;
  let deskCsrf: string;
  let ownerBAgent: Agent;
  let ownerBCsrf: string;

  const today = todayISO();
  const period = today.slice(0, 7);

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    owner = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "owner",
      email: "owner@example.com",
      name: "Owner"
    });
    manager = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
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

    ({ agent: ownerAgent, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: managerAgent, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: deskAgent, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: ownerBAgent, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
  });

  it("lists branch staff with filters, client counts and upcoming classes", async () => {
    await ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: "YDL-900001",
        firstName: "Assigned",
        phone: "9999900001",
        assignedTrainerId: trainer.id
      }
    });
    await ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: "YDL-900002",
        firstName: "Deleted",
        phone: "9999900002",
        assignedTrainerId: trainer.id,
        status: "deleted"
      }
    });
    const batch = await ctx.prisma.batch.create({
      data: { branchId: branchA.id, name: "Morning" }
    });
    await ctx.prisma.classSession.create({
      data: {
        batchId: batch.id,
        date: dateOnly(addDays(today, 1)),
        startTime: "06:00",
        endTime: "07:00",
        trainerId: trainer.id
      }
    });
    await ctx.prisma.classSession.create({
      data: {
        batchId: batch.id,
        date: dateOnly(addDays(today, -1)),
        startTime: "06:00",
        endTime: "07:00",
        trainerId: trainer.id
      }
    });

    const all = await managerAgent.get("/api/v1/staff").expect(200);
    expect(all.body.rows).toHaveLength(4);
    const trainerRow = all.body.rows.find((row: { id: number }) => row.id === trainer.id);
    expect(trainerRow).toMatchObject({
      id: trainer.id,
      branch_id: branchA.id,
      role: "trainer",
      name: "Trainer A",
      is_active: true,
      clients: 1,
      upcoming_classes: 1
    });
    expect(trainerRow).not.toHaveProperty("password_hash");
    expect(trainerRow).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(all.body)).not.toContain("scrypt$");
    expect(all.body.rows.at(-1).name).toBe("Trainer A");

    const trainers = await managerAgent.get("/api/v1/staff?role=trainer").expect(200);
    expect(trainers.body.rows.map((row: { id: number }) => row.id)).toEqual([trainer.id]);

    const search = await managerAgent.get("/api/v1/staff?q=desk@example").expect(200);
    expect(search.body.rows.map((row: { id: number }) => row.id)).toEqual([desk.id]);

    const denied = await deskAgent.get("/api/v1/staff").expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");

    await ctx.prisma.user.update({ where: { id: desk.id }, data: { isActive: false } });
    const inactive = await managerAgent.get("/api/v1/staff?active=0").expect(200);
    expect(inactive.body.rows.map((row: { id: number }) => row.id)).toEqual([desk.id]);
    const active = await managerAgent.get("/api/v1/staff?active=1").expect(200);
    expect(active.body.rows.map((row: { id: number }) => row.id)).not.toContain(desk.id);
    expect(active.body.rows.at(-1).name).toBe("Trainer A");

    const otherBranch = await ownerBAgent.get("/api/v1/staff").expect(200);
    expect(otherBranch.body.rows.map((row: { id: number }) => row.id)).toEqual([ownerB.id]);
  });

  it("creates front-desk and trainer accounts and audits them", async () => {
    const created = await ownerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "New Desk",
        email: " New.Desk@Example.COM ",
        password: "secret123",
        role: "front_desk",
        phone: "9876500001",
        designation: "Receptionist",
        salaryPaise: 2500000
      })
      .expect(201);
    expect(created.body.staff).toMatchObject({
      name: "New Desk",
      email: "new.desk@example.com",
      role: "front_desk",
      branch_id: branchA.id,
      is_active: true,
      phone: "9876500001",
      designation: "Receptionist",
      salary_paise: 2500000,
      clients: 0,
      upcoming_classes: 0
    });
    expect(created.body.staff).not.toHaveProperty("password_hash");
    expect(JSON.stringify(created.body)).not.toContain("argon2");

    const { agent, csrfToken } = await loginAgent(app, "new.desk@example.com", "secret123");
    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.user).toMatchObject({ role: "front_desk", branch_id: branchA.id });
    expect(csrfToken).toBeTruthy();

    await managerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", managerCsrf)
      .send({
        name: "New Trainer",
        email: "trainer2@example.com",
        password: "secret123",
        role: "trainer"
      })
      .expect(201);

    const managerRole = await ownerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Sneaky",
        email: "sneaky@example.com",
        password: "secret123",
        role: "manager"
      })
      .expect(400);
    expect(managerRole.body.error.code).toBe("VALIDATION_FAILED");
    await ownerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Sneaky",
        email: "sneaky@example.com",
        password: "secret123",
        role: "owner"
      })
      .expect(400);

    const shortPassword = await ownerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Short",
        email: "short@example.com",
        password: "short",
        role: "front_desk"
      })
      .expect(400);
    expect(shortPassword.body.error.fields.password).toBeTruthy();

    const duplicate = await ownerAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Duplicate",
        email: "NEW.DESK@example.com",
        password: "secret123",
        role: "front_desk"
      })
      .expect(409);
    expect(duplicate.body.error.code).toBe("EMAIL_TAKEN");

    await deskAgent
      .post("/api/v1/staff")
      .set("x-csrf-token", deskCsrf)
      .send({
        name: "Denied",
        email: "denied@example.com",
        password: "secret123",
        role: "trainer"
      })
      .expect(403);

    expect(await ctx.prisma.auditLog.count({ where: { action: "user.create" } })).toBe(2);
  });

  it("updates staff without allowing role changes", async () => {
    const updated = await managerAgent
      .patch(`/api/v1/staff/${trainer.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({
        phone: "9000000000",
        designation: "Senior Trainer",
        salaryPaise: 3000000,
        salaryPeriod: "month"
      })
      .expect(200);
    expect(updated.body.staff).toMatchObject({
      id: trainer.id,
      phone: "9000000000",
      designation: "Senior Trainer",
      salary_paise: 3000000,
      role: "trainer"
    });

    await managerAgent
      .patch(`/api/v1/staff/${trainer.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ role: "manager" })
      .expect(400);
    expect(
      (await ctx.prisma.user.findUniqueOrThrow({ where: { id: trainer.id } })).role
    ).toBe("trainer");

    const duplicate = await managerAgent
      .patch(`/api/v1/staff/${trainer.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ email: "desk@example.com" })
      .expect(409);
    expect(duplicate.body.error.code).toBe("EMAIL_TAKEN");

    await ownerAgent
      .patch(`/api/v1/staff/${trainer.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ password: "newsecret1" })
      .expect(200);
    await loginAgent(app, "trainer@example.com", "newsecret1");

    const crossBranch = await ownerBAgent
      .patch(`/api/v1/staff/${trainer.id}`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ phone: "1111111111" })
      .expect(404);
    expect(crossBranch.body.error.code).toBe("NOT_FOUND");

    expect(await ctx.prisma.auditLog.count({ where: { action: "user.update" } })).toBe(2);
  });

  it("toggles staff active state but refuses self-disable", async () => {
    const disabled = await ownerAgent
      .post(`/api/v1/staff/${desk.id}/toggle`)
      .set("x-csrf-token", ownerCsrf)
      .expect(201);
    expect(disabled.body.staff).toMatchObject({ id: desk.id, is_active: false });

    const self = await ownerAgent
      .post(`/api/v1/staff/${owner.id}/toggle`)
      .set("x-csrf-token", ownerCsrf)
      .expect(400);
    expect(self.body.error.code).toBe("CANNOT_DISABLE_SELF");

    await ownerBAgent
      .post(`/api/v1/staff/${desk.id}/toggle`)
      .set("x-csrf-token", ownerBCsrf)
      .expect(404);

    const enabled = await ownerAgent
      .post(`/api/v1/staff/${desk.id}/toggle`)
      .set("x-csrf-token", ownerCsrf)
      .expect(201);
    expect(enabled.body.staff.is_active).toBe(true);

    expect(await ctx.prisma.auditLog.count({ where: { action: "user.toggle" } })).toBe(2);
  });

  it("prevents access-control escalation", async () => {
    await deskAgent.get("/api/v1/staff/access-control").expect(403);
    await managerAgent.get("/api/v1/staff/access-control").expect(403);
    await managerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", managerCsrf)
      .send({ role: "manager", permissions: [] })
      .expect(403);

    const notGrantable = await ownerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "manager", permissions: ["staff:access"] })
      .expect(400);
    expect(notGrantable.body.error.code).toBe("VALIDATION_FAILED");

    await ownerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "front_desk", permissions: ["everything"] })
      .expect(400);

    const ownAccount = await ownerAgent
      .patch(`/api/v1/staff/${owner.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "front_desk", permissions: [] })
      .expect(400);
    expect(ownAccount.body.error.code).toBe("VALIDATION_FAILED");

    await ownerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "owner", permissions: [] })
      .expect(400);

    await ownerBAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerBCsrf)
      .send({ role: "trainer", permissions: [] })
      .expect(404);

    expect(await ctx.prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).toMatchObject({
      role: "owner"
    });
  });

  it("keeps role defaults when overrides are replaced", async () => {
    await ownerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "front_desk", permissions: ["reports:read", "payments:edit"] })
      .expect(200);

    const me = await deskAgent.get("/api/v1/auth/me").expect(200);
    expect(me.body.user.permissions).toContain("members:*");
    expect(me.body.user.permissions).toContain("reports:read");
    expect(me.body.user.permissions).toContain("payments:edit");
    expect(me.body.user.permissions).not.toContain("staff:access");

    const access = await ownerAgent.get("/api/v1/staff/access-control").expect(200);
    expect(access.body.roles).toEqual(["manager", "front_desk", "trainer"]);
    expect(access.body.permissions).toContain("reports:read");
    expect(access.body.permissions).toContain("feedback:write");
    expect(access.body.permissions).not.toContain("staff:access");
    const deskRow = access.body.rows.find((row: { id: number }) => row.id === desk.id);
    expect(deskRow.extra_permissions).toEqual(["reports:read", "payments:edit"]);
    expect(deskRow.default_permissions).toContain("members:*");
    expect(deskRow.effective_permissions).toContain("reports:read");
    expect(deskRow.effective_permissions).not.toContain("staff:access");

    await ownerAgent
      .patch(`/api/v1/staff/${desk.id}/access`)
      .set("x-csrf-token", ownerCsrf)
      .send({ role: "manager", permissions: ["reports:read"] })
      .expect(200);

    const promoted = await deskAgent.get("/api/v1/auth/me").expect(200);
    expect(promoted.body.user.role).toBe("manager");
    expect(promoted.body.user.permissions).toContain("staff:write");
    expect(promoted.body.user.permissions).toContain("reports:read");
    expect(promoted.body.user.permissions).not.toContain("payments:edit");
    expect(promoted.body.user.permissions).not.toContain("staff:access");

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "user.permissions" } })
    ).toBe(2);
  });

  it("lists and upserts monthly targets", async () => {
    const initial = await managerAgent
      .get(`/api/v1/staff/targets?period=${period}`)
      .expect(200);
    expect(initial.body.period).toBe(period);
    expect(initial.body.rows).toHaveLength(4);
    expect(
      initial.body.rows.map((row: { user_id: number }) => row.user_id).sort((a: number, b: number) => a - b)
    ).toEqual([owner.id, manager.id, desk.id, trainer.id].sort((a, b) => a - b));
    expect(
      initial.body.rows.find((row: { user_id: number }) => row.user_id === trainer.id)
    ).toMatchObject({ target_paise: 0, achieved_paise: 0 });

    const saved = await managerAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({
        period,
        rows: [
          { userId: trainer.id, targetPaise: 500000, achievedPaise: 125000 },
          { userId: desk.id, targetPaise: 250000, achievedPaise: 0 }
        ]
      })
      .expect(200);
    expect(
      saved.body.rows.find((row: { user_id: number }) => row.user_id === trainer.id)
    ).toMatchObject({
      name: "Trainer A",
      role: "trainer",
      period,
      target_paise: 500000,
      achieved_paise: 125000
    });
    expect(await ctx.prisma.target.count()).toBe(2);

    await managerAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({
        period,
        rows: [{ userId: trainer.id, targetPaise: 600000, achievedPaise: 200000 }]
      })
      .expect(200);
    expect(await ctx.prisma.target.count({ where: { period } })).toBe(2);
    expect(
      (
        await ctx.prisma.target.findUniqueOrThrow({
          where: { userId_period: { userId: trainer.id, period } }
        })
      ).targetPaise
    ).toBe(600000);

    await managerAgent.get("/api/v1/staff/targets?period=2026-13").expect(400);
    await managerAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({ period: "2026-1", rows: [] })
      .expect(400);
    const negative = await managerAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({ period, rows: [{ userId: trainer.id, targetPaise: -1, achievedPaise: 0 }] })
      .expect(400);
    expect(negative.body.error.fields).toBeTruthy();
    const foreign = await managerAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", managerCsrf)
      .send({ period, rows: [{ userId: ownerB.id, targetPaise: 1, achievedPaise: 0 }] })
      .expect(400);
    expect(foreign.body.error.fields).toBeTruthy();

    await deskAgent
      .put("/api/v1/staff/targets")
      .set("x-csrf-token", deskCsrf)
      .send({ period, rows: [] })
      .expect(403);

    expect(await ctx.prisma.auditLog.count({ where: { action: "target.save" } })).toBe(2);
  });

  it("creates and decides leave requests", async () => {
    const denied = await deskAgent
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", deskCsrf)
      .send({ userId: desk.id, fromDate: today, toDate: today })
      .expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");

    const created = await managerAgent
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", managerCsrf)
      .send({
        userId: desk.id,
        fromDate: today,
        toDate: addDays(today, 2),
        reason: "Family function"
      })
      .expect(201);
    expect(created.body.leave).toMatchObject({
      user_id: desk.id,
      from_date: today,
      to_date: addDays(today, 2),
      reason: "Family function",
      status: "pending",
      decided_by: null,
      name: "Desk Staff",
      role: "front_desk"
    });
    const leaveId = created.body.leave.id as number;

    const invalidRange = await managerAgent
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", managerCsrf)
      .send({ userId: desk.id, fromDate: addDays(today, 2), toDate: today })
      .expect(400);
    expect(invalidRange.body.error.fields.toDate).toBeTruthy();

    const foreignUser = await managerAgent
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", managerCsrf)
      .send({ userId: ownerB.id, fromDate: today, toDate: today })
      .expect(400);
    expect(foreignUser.body.error.fields.userId).toBeTruthy();

    const approved = await managerAgent
      .post(`/api/v1/staff/leave-requests/${leaveId}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "approved" })
      .expect(201);
    expect(approved.body.leave).toMatchObject({
      id: leaveId,
      status: "approved",
      decided_by: manager.id
    });

    const second = await managerAgent
      .post("/api/v1/staff/leave-requests")
      .set("x-csrf-token", managerCsrf)
      .send({
        userId: trainer.id,
        fromDate: addDays(today, 5),
        toDate: addDays(today, 6),
        reason: "Travel"
      })
      .expect(201);
    const rejected = await managerAgent
      .post(`/api/v1/staff/leave-requests/${second.body.leave.id}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "rejected" })
      .expect(201);
    expect(rejected.body.leave).toMatchObject({ status: "rejected", decided_by: manager.id });

    await managerAgent
      .post(`/api/v1/staff/leave-requests/${leaveId}/status`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "maybe" })
      .expect(400);

    const list = await managerAgent.get("/api/v1/staff/leave-requests").expect(200);
    expect(list.body.rows).toHaveLength(2);
    expect(list.body.rows[0].id).toBe(second.body.leave.id);
    expect(list.body.rows[1].id).toBe(leaveId);

    const foreignLeave = await ctx.prisma.leaveRequest.create({
      data: { userId: ownerB.id, fromDate: dateOnly(today), toDate: dateOnly(today) }
    });
    await ownerAgent
      .post(`/api/v1/staff/leave-requests/${foreignLeave.id}/status`)
      .set("x-csrf-token", ownerCsrf)
      .send({ status: "approved" })
      .expect(404);

    expect(await ctx.prisma.auditLog.count({ where: { action: "leave.create" } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "leave.decide" } })).toBe(2);
  });
});

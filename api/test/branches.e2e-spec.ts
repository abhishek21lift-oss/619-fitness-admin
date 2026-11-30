import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("multi-branch", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let ownerUser: { id: number };
  let managerUser: { id: number };
  let deskUser: { id: number };
  let owner: Agent;
  let ownerCsrf: string;
  let manager: Agent;
  let managerCsrf: string;
  let desk: Agent;
  let deskCsrf: string;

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
    ownerUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    managerUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    deskUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", phone: "9000000001" }
    });
    await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", phone: "9000000002" }
    });
    const day = new Date(`${todayISO()}T00:00:00.000Z`);
    await ctx.prisma.expense.create({
      data: { branchId: branchA.id, category: "Rent", amountPaise: 10000, date: day }
    });
    await ctx.prisma.expense.create({
      data: { branchId: branchB.id, category: "Power", amountPaise: 5000, date: day }
    });
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
  });

  it("returns accessible branches and the selected branch", async () => {
    await ctx.prisma.userBranch.create({
      data: { userId: managerUser.id, branchId: branchB.id }
    });

    const selected = await manager
      .get("/api/v1/auth/me")
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(selected.body.user.branch_id).toBe(branchB.id);
    expect(selected.body.branch.id).toBe(branchB.id);
    expect(selected.body.branches.map((branch: { id: number }) => branch.id)).toEqual([
      branchA.id,
      branchB.id
    ]);

    const home = await manager.get("/api/v1/auth/me").expect(200);
    expect(home.body.user.branch_id).toBe(branchA.id);
    expect(home.body.branch.id).toBe(branchA.id);

    const ownerMe = await owner.get("/api/v1/auth/me").expect(200);
    expect(ownerMe.body.branches.map((branch: { id: number }) => branch.id)).toEqual([
      branchA.id,
      branchB.id
    ]);
  });

  it("scopes reports to the active branch except Branch Analysis", async () => {
    await ctx.prisma.userBranch.create({
      data: { userId: managerUser.id, branchId: branchB.id }
    });
    const day = todayISO();

    const scoped = await manager
      .get("/api/v1/reports/gym-expense-analysis")
      .query({ from: day, to: day })
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(scoped.body.rows.map((row: { category: string }) => row.category)).toEqual(["Power"]);

    const crossBranch = await manager
      .get("/api/v1/reports/multi-branch-analysis")
      .query({ from: day, to: day })
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(crossBranch.body.rows.map((row: { name: string }) => row.name)).toEqual([
      "Branch A",
      "Branch B"
    ]);
  });

  it("rejects a branch the user cannot access and me falls back home", async () => {
    const denied = await desk
      .get("/api/v1/members")
      .set("x-branch-id", String(branchB.id))
      .expect(403);
    expect(denied.body.error.code).toBe("BRANCH_FORBIDDEN");

    const me = await desk
      .get("/api/v1/auth/me")
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(me.body.user.branch_id).toBe(branchA.id);
    expect(me.body.branch.id).toBe(branchA.id);
    expect(me.body.branches.map((branch: { id: number }) => branch.id)).toEqual([branchA.id]);
  });

  it("lists accessible branches and lets an owner create one", async () => {
    const ownerRows = await owner.get("/api/v1/branches").expect(200);
    expect(ownerRows.body.rows.map((branch: { name: string }) => branch.name)).toEqual([
      "Branch A",
      "Branch B"
    ]);

    const managerRows = await manager.get("/api/v1/branches").expect(200);
    expect(managerRows.body.rows.map((branch: { id: number }) => branch.id)).toEqual([branchA.id]);

    await desk.get("/api/v1/branches").expect(403);

    const created = await owner
      .post("/api/v1/branches")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Branch C", code: "branch-c", city: "Pune", currency: "INR" })
      .expect(201);
    expect(created.body.branch).toMatchObject({
      name: "Branch C",
      code: "BRANCH-C",
      city: "Pune",
      currency: "INR",
      country: "India",
      created_at: expect.any(String)
    });

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "branch.create", entity: "branch", entityId: created.body.branch.id }
    });
    expect(audit.userId).toBe(ownerUser.id);
    expect(audit.branchId).toBe(created.body.branch.id);
  });

  it("updates branches, rejects duplicate codes, and exposes no delete", async () => {
    const updated = await owner
      .patch(`/api/v1/branches/${branchB.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Branch B Updated", phone: "020-1234" })
      .expect(200);
    expect(updated.body.branch).toMatchObject({
      id: branchB.id,
      name: "Branch B Updated",
      phone: "020-1234"
    });

    const collision = await owner
      .patch(`/api/v1/branches/${branchB.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "branch-a" })
      .expect(400);
    expect(collision.body.error.fields.code).toBeTruthy();

    await owner
      .patch("/api/v1/branches/999999")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Missing" })
      .expect(404);

    await manager
      .patch(`/api/v1/branches/${branchA.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Nope" })
      .expect(403);

    await owner
      .post("/api/v1/branches")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Dup", code: "BRANCH-A" })
      .expect(400);

    await owner
      .post("/api/v1/branches")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Bad timezone", code: "BAD-TZ", timezone: "Nowhere/Zone" })
      .expect(400);

    await owner.delete(`/api/v1/branches/${branchA.id}`).expect(404);
  });

  it("lets an owner manage staff branch links while keeping the home branch", async () => {
    const created = await owner
      .post("/api/v1/staff")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Multi Desk",
        email: "multi.desk@example.com",
        password: "secret123",
        role: "front_desk",
        branchIds: [branchA.id, branchB.id]
      })
      .expect(201);
    expect(created.body.staff.branch_ids).toEqual([branchA.id, branchB.id]);

    const links = await ctx.prisma.userBranch.findMany({
      where: { userId: created.body.staff.id }
    });
    expect(links.map((link) => link.branchId).sort()).toEqual([branchA.id, branchB.id].sort());

    const denied = await manager
      .patch(`/api/v1/staff/${deskUser.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ branchIds: [branchB.id] })
      .expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");

    const updated = await owner
      .patch(`/api/v1/staff/${managerUser.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ branchIds: [branchB.id] })
      .expect(200);
    expect(updated.body.staff.branch_ids).toEqual([branchA.id, branchB.id]);

    const reset = await owner
      .patch(`/api/v1/staff/${managerUser.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ branchIds: [] })
      .expect(200);
    expect(reset.body.staff.branch_ids).toEqual([branchA.id]);

    const invalid = await owner
      .patch(`/api/v1/staff/${managerUser.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ branchIds: [999999] })
      .expect(400);
    expect(invalid.body.error.fields.branchIds).toBeTruthy();
  });

  it("runs the multi-branch exit scenario", async () => {
    const created = await owner
      .post("/api/v1/branches")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Branch C", code: "BRANCH-C" })
      .expect(201);
    const branchC = created.body.branch as { id: number };

    await owner
      .patch(`/api/v1/staff/${managerUser.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({ branchIds: [branchC.id] })
      .expect(200);

    const member = await manager
      .post("/api/v1/members")
      .set("x-csrf-token", managerCsrf)
      .set("x-branch-id", String(branchC.id))
      .send({ firstName: "Cara", phone: "9000000003" })
      .expect(201);
    expect(member.body.member.branch_id).toBe(branchC.id);

    const expense = await manager
      .post("/api/v1/expenses")
      .set("x-csrf-token", managerCsrf)
      .set("x-branch-id", String(branchC.id))
      .send({ category: "Power", amountPaise: 5000, date: todayISO() })
      .expect(201);
    expect(expense.body.branch_id).toBe(branchC.id);

    const membersC = await manager
      .get("/api/v1/members")
      .set("x-branch-id", String(branchC.id))
      .expect(200);
    expect(membersC.body.rows.map((row: { code: string }) => row.code)).toEqual([
      member.body.member.code
    ]);

    const membersA = await manager
      .get("/api/v1/members")
      .set("x-branch-id", String(branchA.id))
      .expect(200);
    expect(membersA.body.rows.map((row: { code: string }) => row.code)).toEqual(["A-1"]);

    const expensesC = await manager
      .get("/api/v1/expenses")
      .set("x-branch-id", String(branchC.id))
      .expect(200);
    expect(expensesC.body.rows.map((row: { category: string }) => row.category)).toEqual(["Power"]);

    const expensesA = await manager
      .get("/api/v1/expenses")
      .set("x-branch-id", String(branchA.id))
      .expect(200);
    expect(expensesA.body.rows.map((row: { category: string }) => row.category)).toEqual(["Rent"]);

    const deniedMembers = await desk
      .get("/api/v1/members")
      .set("x-branch-id", String(branchC.id))
      .expect(403);
    expect(deniedMembers.body.error.code).toBe("BRANCH_FORBIDDEN");
    await desk
      .get("/api/v1/expenses")
      .set("x-branch-id", String(branchC.id))
      .expect(403);

    const branchAnalysis = await owner
      .get("/api/v1/reports/multi-branch-analysis")
      .query({ from: todayISO(), to: todayISO() })
      .expect(200);
    expect(branchAnalysis.body.rows.map((row: { name: string }) => row.name)).toEqual([
      "Branch A",
      "Branch B",
      "Branch C"
    ]);
    expect(
      branchAnalysis.body.rows.find((row: { name: string }) => row.name === "Branch C").members
    ).toBe(1);

    const scopedReport = await manager
      .get("/api/v1/reports/gym-expense-analysis")
      .query({ from: todayISO(), to: todayISO() })
      .set("x-branch-id", String(branchC.id))
      .expect(200);
    expect(scopedReport.body.rows.map((row: { category: string }) => row.category)).toEqual([
      "Power"
    ]);
  });

  it("downloads a document for a member in the active branch", async () => {
    await ctx.prisma.userBranch.create({
      data: { userId: managerUser.id, branchId: branchB.id }
    });
    const created = await manager
      .post("/api/v1/members")
      .set("x-csrf-token", managerCsrf)
      .set("x-branch-id", String(branchB.id))
      .send({ firstName: "Bela", phone: "9000000009" })
      .expect(201);
    const memberId = created.body.member.id as number;

    const uploaded = await manager
      .post(`/api/v1/members/${memberId}/documents`)
      .set("x-csrf-token", managerCsrf)
      .set("x-branch-id", String(branchB.id))
      .attach("file", Buffer.from("%PDF-1.4 test"), {
        filename: "scan.pdf",
        contentType: "application/pdf"
      })
      .expect(201);
    const documentId = uploaded.body.document.id as number;

    await manager
      .get(`/api/v1/members/${memberId}/documents/${documentId}/download`)
      .set("x-branch-id", String(branchB.id))
      .expect(200);

    await manager
      .get(`/api/v1/members/${memberId}/documents/${documentId}/download`)
      .expect(404);
  });

  it("logs out even when the active branch header is inaccessible", async () => {
    await desk
      .post("/api/v1/auth/logout")
      .set("x-csrf-token", deskCsrf)
      .set("x-branch-id", String(branchB.id))
      .expect(204);

    const me = await desk.get("/api/v1/auth/me").expect(200);
    expect(me.body.user).toBeNull();
  });
});

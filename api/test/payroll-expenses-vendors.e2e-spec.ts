import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("payroll, expenses and vendors", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerUser: { id: number };
  let trainerUser: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
  let managerBCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;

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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    trainerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com"
    });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  it("creates, lists and updates branch and global vendors", async () => {
    const created = await post("/vendors", {
      name: "Metro Power",
      phone: "9999999999",
      email: "billing@metro.example",
      address: "12 Market Road",
      gstNo: "27ABCDE1234F1Z5"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      name: "Metro Power",
      phone: "9999999999",
      email: "billing@metro.example",
      address: "12 Market Road",
      gst_no: "27ABCDE1234F1Z5"
    });
    expect(created.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const other = await post("/vendors", { name: "Branch B supplies" }, managerB, managerBCsrf).expect(201);
    await ctx.prisma.vendor.create({ data: { name: "Global supplies", branchId: null } });

    const list = await manager.get("/api/v1/vendors").expect(200);
    expect(list.body).toMatchObject({ total: 2, page: 1, limit: 25 });
    expect(list.body.rows.map((row) => row.name)).toEqual(["Global supplies", "Metro Power"]);
    expect(list.body.rows.map((row) => row.id)).not.toContain(other.body.id);

    const found = await manager.get("/api/v1/vendors?q=metro").expect(200);
    expect(found.body.rows.map((row) => row.id)).toEqual([created.body.id]);

    const updated = await patch(`/vendors/${created.body.id}`, { phone: "8888888888" }).expect(200);
    expect(updated.body).toMatchObject({
      id: created.body.id,
      name: "Metro Power",
      phone: "8888888888"
    });

    await patch(`/vendors/${created.body.id}`, { name: "Nope" }, managerB, managerBCsrf).expect(404);
    await remove(`/vendors/${created.body.id}`, managerB, managerBCsrf).expect(404);

    const deleted = await remove(`/vendors/${created.body.id}`).expect(200);
    expect(deleted.body).toEqual({ deleted: true });

    for (const action of ["vendor.create", "vendor.update", "vendor.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("records expenses with vendor names and keeps branch scope", async () => {
    const vendor = await post("/vendors", { name: "Metro Power" }).expect(201);
    const global = await ctx.prisma.vendor.create({ data: { name: "Global supplies", branchId: null } });
    const foreign = await post("/vendors", { name: "Other branch" }, managerB, managerBCsrf).expect(201);

    const created = await post("/expenses", {
      category: "Electricity Bills",
      vendorId: vendor.body.id,
      amountPaise: 125050,
      date: "2026-01-15",
      mode: "Online",
      notes: "January bill"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      category: "Electricity Bills",
      vendor_id: vendor.body.id,
      vendor_name: "Metro Power",
      amount_paise: 125050,
      date: "2026-01-15",
      mode: "Online",
      notes: "January bill",
      created_by: managerUser.id
    });

    await post("/expenses", {
      category: "Stationery",
      vendorId: global.id,
      amountPaise: 5000,
      date: "2026-01-16"
    }).expect(201);
    await post("/expenses", {
      category: "Bad vendor",
      vendorId: foreign.body.id,
      amountPaise: 5000,
      date: "2026-01-16"
    }).expect(400);

    const list = await manager.get("/api/v1/expenses").expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.rows[0]).toMatchObject({ category: "Stationery", vendor_name: "Global supplies" });

    const found = await manager.get("/api/v1/expenses?q=electricity").expect(200);
    expect(found.body.rows.map((row) => row.id)).toEqual([created.body.id]);
    const byVendor = await manager.get("/api/v1/expenses?q=metro").expect(200);
    expect(byVendor.body.rows.map((row) => row.id)).toEqual([created.body.id]);

    const updated = await patch(`/expenses/${created.body.id}`, {
      amountPaise: 130000,
      mode: "Cash",
      notes: null
    }).expect(200);
    expect(updated.body).toMatchObject({ amount_paise: 130000, mode: "Cash", notes: null });

    expect((await managerB.get("/api/v1/expenses").expect(200)).body.total).toBe(0);
    await patch(`/expenses/${created.body.id}`, { notes: "Nope" }, managerB, managerBCsrf).expect(404);
    await remove(`/expenses/${created.body.id}`, managerB, managerBCsrf).expect(404);

    await remove(`/vendors/${vendor.body.id}`).expect(200);
    const afterVendorDelete = await manager.get("/api/v1/expenses?q=electricity").expect(200);
    expect(afterVendorDelete.body.rows[0]).toMatchObject({ vendor_id: null, vendor_name: null });

    await remove(`/expenses/${created.body.id}`).expect(200);
    expect(await ctx.prisma.auditLog.count({ where: { action: "expense.create", branchId: branchA.id } })).toBe(2);
    for (const action of ["expense.update", "expense.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("generates monthly payroll with converted weekly and daily salaries", async () => {
    const weekly = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "weekly@example.com"
    });
    const daily = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "daily@example.com"
    });
    await ctx.prisma.user.update({
      where: { id: managerUser.id },
      data: { salaryPaise: 5_000_000, salaryPeriod: "month" }
    });
    await ctx.prisma.user.update({
      where: { id: weekly.id },
      data: { salaryPaise: 1_000_001, salaryPeriod: "week" }
    });
    await ctx.prisma.user.update({
      where: { id: daily.id },
      data: { salaryPaise: 300_000, salaryPeriod: "day" }
    });

    const generated = await post("/payroll/generate", { month: "2026-01" }).expect(200);
    const rowFor = (userId: number) =>
      generated.body.rows.find((row: { user_id: number }) => row.user_id === userId);
    expect(rowFor(managerUser.id)).toMatchObject({
      base_paise: 5_000_000,
      incentives_paise: 0,
      deductions_paise: 0,
      net_paise: 5_000_000,
      status: "pending",
      paid_at: null
    });
    expect(rowFor(weekly.id)).toMatchObject({ base_paise: 4_333_338, net_paise: 4_333_338 });
    expect(rowFor(daily.id)).toMatchObject({ base_paise: 9_000_000, net_paise: 9_000_000 });
    expect(generated.body.summary).toEqual({
      base_paise: 18_333_338,
      incentives_paise: 0,
      deductions_paise: 0,
      net_paise: 18_333_338
    });

    const second = await post("/payroll/generate", { month: "2026-01" }).expect(200);
    expect(second.body.rows.map((row: { id: number }) => row.id).sort()).toEqual(
      generated.body.rows.map((row: { id: number }) => row.id).sort()
    );
    expect(await ctx.prisma.payroll.count({ where: { month: "2026-01" } })).toBe(6);
  });

  it("deducts absent days inside the month only", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000, salaryPeriod: "month", deductAbsent: true }
    });
    for (const date of ["2026-02-01", "2026-02-15", "2026-02-28", "2026-03-01"]) {
      await ctx.prisma.staffAttendance.create({
        data: { branchId: branchA.id, userId: trainerUser.id, date: dateOnly(date), status: "absent" }
      });
    }
    await ctx.prisma.staffAttendance.create({
      data: {
        branchId: branchA.id,
        userId: trainerUser.id,
        date: dateOnly("2026-02-10"),
        status: "leave"
      }
    });

    const generated = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );
    expect(row).toMatchObject({
      base_paise: 300_000,
      deductions_paise: 30_000,
      net_paise: 270_000
    });
  });

  it("edits pending payroll, pays it, and leaves paid rows immutable", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000, salaryPeriod: "month", deductAbsent: true }
    });
    await ctx.prisma.staffAttendance.create({
      data: {
        branchId: branchA.id,
        userId: trainerUser.id,
        date: dateOnly("2026-02-05"),
        status: "absent"
      }
    });
    const generated = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );

    const updated = await patch(`/payroll/${row.id}`, {
      incentivesPaise: 50_000,
      deductionsPaise: 40_000
    }).expect(200);
    expect(updated.body).toMatchObject({
      base_paise: 300_000,
      incentives_paise: 50_000,
      deductions_paise: 40_000,
      net_paise: 310_000,
      status: "pending"
    });

    const paid = await post(`/payroll/${row.id}/pay`, {}).expect(200);
    expect(paid.body).toMatchObject({ status: "paid", paid_at: todayISO() });

    const refused = await patch(`/payroll/${row.id}`, { incentivesPaise: 1 }).expect(409);
    expect(refused.body.error.code).toBe("PAYROLL_PAID");
    const refusedPay = await post(`/payroll/${row.id}/pay`, {}).expect(409);
    expect(refusedPay.body.error.code).toBe("PAYROLL_PAID");

    const again = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    expect(
      again.body.rows.find((entry: { user_id: number }) => entry.user_id === trainerUser.id)
    ).toMatchObject({
      id: row.id,
      base_paise: 300_000,
      incentives_paise: 50_000,
      deductions_paise: 40_000,
      net_paise: 310_000,
      status: "paid",
      paid_at: todayISO()
    });

    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.generate", branchId: branchA.id } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.update", branchId: branchA.id } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.pay", branchId: branchA.id } })).toBe(1);
  });

  it("enforces payroll, expense and vendor permissions and branch scope", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000 }
    });
    const generated = await post("/payroll/generate", { month: "2026-03" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );
    await post("/vendors", { name: "Metro Power" }).expect(201);

    for (const agent of [desk, trainer]) {
      await agent.get("/api/v1/payroll").expect(403);
      await agent.get("/api/v1/expenses").expect(403);
      await agent.get("/api/v1/vendors").expect(403);
    }
    await desk
      .post("/api/v1/payroll/generate")
      .set("x-csrf-token", deskCsrf)
      .send({ month: "2026-03" })
      .expect(403);
    await desk
      .post("/api/v1/expenses")
      .set("x-csrf-token", deskCsrf)
      .send({ category: "X", amountPaise: 1, date: "2026-03-01" })
      .expect(403);
    await trainer
      .post("/api/v1/vendors")
      .set("x-csrf-token", trainerCsrf)
      .send({ name: "X" })
      .expect(403);
    await trainer
      .patch(`/api/v1/payroll/${row.id}`)
      .set("x-csrf-token", trainerCsrf)
      .send({ incentivesPaise: 1 })
      .expect(403);

    const branchBView = await managerB.get("/api/v1/payroll?month=2026-03").expect(200);
    expect(branchBView.body.rows).toEqual([]);
    await patch(`/payroll/${row.id}`, { incentivesPaise: 1 }, managerB, managerBCsrf).expect(404);
    await post(`/payroll/${row.id}/pay`, {}, managerB, managerBCsrf).expect(404);

    expect((await manager.get("/api/v1/payroll?month=2026-03").expect(200)).body.rows).toHaveLength(4);
  });
});

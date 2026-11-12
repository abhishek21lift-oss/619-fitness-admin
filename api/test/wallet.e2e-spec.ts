import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("wallet", () => {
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
  let clientA: { id: number };
  let clientB: { id: number };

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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    clientA = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", lastName: "Rao", phone: "9000000001" }
    });
    clientB = await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", lastName: "Shah", phone: "9000000002" }
    });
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

  it("manages branch categories and activities and blocks destructive deletes", async () => {
    const category = await post("/wallet/categories", { name: "Personal training" }).expect(201);
    expect(category.body).toMatchObject({
      branch_id: branchA.id,
      name: "Personal training",
      active: true
    });

    const foreign = await post(
      "/wallet/categories",
      { name: "Branch B category" },
      managerB,
      managerBCsrf
    ).expect(201);
    await ctx.prisma.walletCategory.create({ data: { name: "Global category", branchId: null } });

    const categories = await manager.get("/api/v1/wallet/categories").expect(200);
    expect(categories.body.rows.map((row: { id: number }) => row.id)).toEqual([category.body.id]);

    const activity = await post("/wallet/activities", {
      categoryId: category.body.id,
      name: "PT session",
      pricePaise: 150000,
      sessions: 1
    }).expect(201);
    expect(activity.body).toMatchObject({
      category_id: category.body.id,
      category_name: "Personal training",
      name: "PT session",
      price_paise: 150000,
      sessions: 1,
      active: true
    });

    await post("/wallet/activities", {
      categoryId: foreign.body.id,
      name: "Foreign activity",
      pricePaise: 100
    }).expect(400);

    const updated = await patch(`/wallet/activities/${activity.body.id}`, {
      pricePaise: 160000,
      sessions: null,
      active: false
    }).expect(200);
    expect(updated.body).toMatchObject({ price_paise: 160000, sessions: null, active: false });

    await patch(`/wallet/categories/${category.body.id}`, { name: "Nope" }, managerB, managerBCsrf).expect(404);

    const blockedCategory = await remove(`/wallet/categories/${category.body.id}`).expect(409);
    expect(blockedCategory.body.error.code).toBe("CATEGORY_IN_USE");

    await remove(`/wallet/activities/${activity.body.id}`).expect(200);
    await remove(`/wallet/categories/${category.body.id}`).expect(200);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.category.create", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.category.delete", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.create", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.update", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.delete", branchId: branchA.id } })
    ).toBe(1);
  });

  it("records append-only credits and debits and returns the client register", async () => {
    const category = await post("/wallet/categories", { name: "PT" }).expect(201);
    const activity = await post("/wallet/activities", {
      categoryId: category.body.id,
      name: "PT session",
      pricePaise: 150000
    }).expect(201);

    const credit = await post("/wallet/transactions", {
      clientId: clientA.id,
      activityId: activity.body.id,
      amountPaise: 100000,
      type: "credit",
      date: "2026-02-10",
      notes: "Wallet top-up"
    }).expect(201);
    expect(credit.body).toMatchObject({
      client_id: clientA.id,
      client_name: "Asha Rao",
      client_code: "A-1",
      activity_id: activity.body.id,
      activity_name: "PT session",
      category_name: "PT",
      amount_paise: 100000,
      type: "credit",
      date: "2026-02-10",
      notes: "Wallet top-up"
    });

    const debit = await post("/wallet/transactions", {
      clientId: clientA.id,
      amountPaise: 30000,
      type: "debit",
      date: "2026-02-11"
    }).expect(201);
    expect(debit.body.activity_id).toBeNull();

    const list = await manager.get("/api/v1/wallet/transactions").expect(200);
    expect(list.body).toMatchObject({ total: 2, page: 1, limit: 25 });
    expect(list.body.rows.map((row: { id: number }) => row.id)).toEqual([debit.body.id, credit.body.id]);

    const filtered = await manager
      .get(`/api/v1/wallet/transactions?clientId=${clientA.id}`)
      .expect(200);
    expect(filtered.body.total).toBe(2);

    const register = await manager
      .get(`/api/v1/wallet/register?clientId=${clientA.id}`)
      .expect(200);
    expect(register.body).toMatchObject({
      client: { id: clientA.id, code: "A-1", name: "Asha Rao", phone: "9000000001" },
      credit_paise: 100000,
      debit_paise: 30000,
      balance_paise: 70000
    });
    expect(register.body.rows.map((row: { id: number }) => row.id)).toEqual([
      debit.body.id,
      credit.body.id
    ]);

    await post("/wallet/transactions", {
      clientId: clientA.id,
      amountPaise: 100000,
      type: "debit",
      date: "2026-02-12",
      notes: "Reverse credit"
    }).expect(201);
    const afterReverse = await manager
      .get(`/api/v1/wallet/register?clientId=${clientA.id}`)
      .expect(200);
    expect(afterReverse.body).toMatchObject({
      credit_paise: 100000,
      debit_paise: 130000,
      balance_paise: -30000
    });

    const before = await ctx.prisma.walletTransaction.count();
    await manager
      .patch(`/api/v1/wallet/transactions/${credit.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ notes: "Nope" })
      .expect(404);
    await manager
      .delete(`/api/v1/wallet/transactions/${credit.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);
    expect(await ctx.prisma.walletTransaction.count()).toBe(before);

    const blockedActivity = await remove(`/wallet/activities/${activity.body.id}`).expect(409);
    expect(blockedActivity.body.error.code).toBe("ACTIVITY_IN_USE");
    const blockedCategory = await remove(`/wallet/categories/${category.body.id}`).expect(409);
    expect(blockedCategory.body.error.code).toBe("CATEGORY_IN_USE");

    await post("/wallet/transactions", {
      clientId: clientB.id,
      amountPaise: 100,
      type: "debit",
      date: "2026-02-10"
    }).expect(400);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.transaction.create", branchId: branchA.id } })
    ).toBe(3);
  });

  it("keeps wallet permissions, client scope and activity scope", async () => {
    const foreignCategory = await post(
      "/wallet/categories",
      { name: "Branch B category" },
      managerB,
      managerBCsrf
    ).expect(201);
    const foreignActivity = await post(
      "/wallet/activities",
      { categoryId: foreignCategory.body.id, name: "Branch B activity", pricePaise: 100 },
      managerB,
      managerBCsrf
    ).expect(201);

    await post("/wallet/transactions", {
      clientId: clientA.id,
      activityId: foreignActivity.body.id,
      amountPaise: 100,
      type: "debit",
      date: "2026-02-10"
    }).expect(400);

    const branchBView = await managerB.get("/api/v1/wallet/transactions").expect(200);
    expect(branchBView.body.total).toBe(0);
    await managerB.get(`/api/v1/wallet/register?clientId=${clientA.id}`).expect(404);

    for (const agent of [desk, trainer]) {
      await agent.get("/api/v1/wallet/categories").expect(403);
      await agent.get("/api/v1/wallet/activities").expect(403);
      await agent.get("/api/v1/wallet/transactions").expect(403);
      await agent.get(`/api/v1/wallet/register?clientId=${clientA.id}`).expect(403);
    }
    await desk
      .post("/api/v1/wallet/categories")
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Nope" })
      .expect(403);
  });
});

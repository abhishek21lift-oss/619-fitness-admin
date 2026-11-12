import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, kolkataDayStart, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("store", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let clientA: { id: number };
  let storeA: { id: number };
  let storeB: { id: number };
  let productA: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let desk: Agent;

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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    clientA = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", lastName: "Rao", phone: "9000000001" }
    });
    storeA = await ctx.prisma.store.create({ data: { branchId: branchA.id, name: "Main Store" } });
    storeB = await ctx.prisma.store.create({ data: { branchId: branchB.id, name: "Other Store" } });
    productA = await ctx.prisma.product.create({
      data: { storeId: storeA.id, name: "Shaker", pricePaise: 50000, stock: 10 }
    });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk } = await loginAgent(app, "desk@example.com"));
  });

  describe("stores", () => {
    it("creates a store with a virtual code and audits it", async () => {
      const created = await manager
        .post("/api/v1/stores")
        .set("x-csrf-token", managerCsrf)
        .send({ name: "Annex", description: "Upstairs counter", phone: "9000000010", active: true })
        .expect(201);
      expect(created.body.name).toBe("Annex");
      expect(created.body.code).toBe(`Store-${String(created.body.id).padStart(3, "0")}`);
      expect(created.body.branch_id).toBe(branchA.id);
      expect(await ctx.prisma.auditLog.count({ where: { action: "store.create" } })).toBe(1);
    });

    it("rejects a blank name", async () => {
      const failed = await manager
        .post("/api/v1/stores")
        .set("x-csrf-token", managerCsrf)
        .send({ name: "   " })
        .expect(400);
      expect(failed.body.error.code).toBe("VALIDATION_FAILED");
    });

    it("lists only the active branch's stores", async () => {
      const listed = await manager.get("/api/v1/stores").expect(200);
      expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([storeA.id]);
    });

    it("updates a store, rejects another branch's store, and exposes no delete", async () => {
      const updated = await manager
        .patch(`/api/v1/stores/${storeA.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ phone: "9000000020", active: false })
        .expect(200);
      expect(updated.body.phone).toBe("9000000020");
      expect(updated.body.active).toBe(false);
      expect(await ctx.prisma.auditLog.count({ where: { action: "store.update" } })).toBe(1);

      await manager
        .patch(`/api/v1/stores/${storeB.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ phone: "9000000030" })
        .expect(404);

      await manager
        .delete(`/api/v1/stores/${storeA.id}`)
        .set("x-csrf-token", managerCsrf)
        .expect(404);
    });

    it("denies front desk", async () => {
      await desk.get("/api/v1/stores").expect(403);
      await desk.post("/api/v1/stores").set("x-csrf-token", "unused").send({ name: "Nope" }).expect(403);
    });
  });

  describe("products", () => {
    it("lists products for one store in the branch", async () => {
      const listed = await manager.get(`/api/v1/stores/${storeA.id}/products`).expect(200);
      expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([productA.id]);
    });

    it("creates and updates a product", async () => {
      const created = await manager
        .post(`/api/v1/stores/${storeA.id}/products`)
        .set("x-csrf-token", managerCsrf)
        .send({ name: "Belt", pricePaise: 75000, stock: 4 })
        .expect(201);
      expect(created.body.price_paise).toBe(75000);
      expect(await ctx.prisma.auditLog.count({ where: { action: "product.create" } })).toBe(1);

      const updated = await manager
        .patch(`/api/v1/stores/${storeA.id}/products/${created.body.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ stock: 2, active: false })
        .expect(200);
      expect(updated.body.stock).toBe(2);
      expect(updated.body.active).toBe(false);
      expect(await ctx.prisma.auditLog.count({ where: { action: "product.update" } })).toBe(1);
    });

    it("rejects negative money and stock", async () => {
      await manager
        .post(`/api/v1/stores/${storeA.id}/products`)
        .set("x-csrf-token", managerCsrf)
        .send({ name: "Bad", pricePaise: -1, stock: -2 })
        .expect(400);
    });

    it("hides another branch's store and exposes no delete", async () => {
      await manager.get(`/api/v1/stores/${storeB.id}/products`).expect(404);
      await manager
        .post(`/api/v1/stores/${storeB.id}/products`)
        .set("x-csrf-token", managerCsrf)
        .send({ name: "Nope" })
        .expect(404);
      await manager
        .delete(`/api/v1/stores/${storeA.id}/products/${productA.id}`)
        .set("x-csrf-token", managerCsrf)
        .expect(404);
    });

    it("denies front desk", async () => {
      await desk.get(`/api/v1/stores/${storeA.id}/products`).expect(403);
    });
  });
});

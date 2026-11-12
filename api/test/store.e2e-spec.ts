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
  let orderA: { id: number };
  let orderB: { id: number };
  let orderNoStore: { id: number };
  let programPaid: { id: number };
  let programFree: { id: number };
  let enrollmentPaid: { id: number };
  let enrollmentFree: { id: number };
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
    const today = todayISO();
    orderA = await ctx.prisma.order.create({
      data: {
        storeId: storeA.id,
        clientId: clientA.id,
        totalPaise: 100000,
        receivedPaise: 40000,
        status: "pending",
        paymentStatus: "pending",
        paymentType: "Cash",
        createdAt: kolkataDayStart(today),
        items: { create: [{ productId: productA.id, qty: 2, pricePaise: 50000 }] }
      }
    });
    orderB = await ctx.prisma.order.create({
      data: {
        storeId: storeB.id,
        totalPaise: 25000,
        status: "confirmed",
        paymentStatus: "paid",
        receivedPaise: 25000,
        createdAt: kolkataDayStart(today)
      }
    });
    orderNoStore = await ctx.prisma.order.create({
      data: {
        totalPaise: 15000,
        status: "pending",
        paymentStatus: "pending",
        createdAt: kolkataDayStart(today)
      }
    });
    programPaid = await ctx.prisma.program.create({
      data: { branchId: branchA.id, name: "Yoga Camp", pricePaise: 150000 }
    });
    programFree = await ctx.prisma.program.create({
      data: { branchId: branchA.id, name: "Intro Session", pricePaise: 0 }
    });
    const programOther = await ctx.prisma.program.create({
      data: { branchId: branchB.id, name: "Other Camp", pricePaise: 50000 }
    });
    const otherClient = await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", phone: "9000000002" }
    });
    enrollmentPaid = await ctx.prisma.programMember.create({
      data: { programId: programPaid.id, clientId: clientA.id, joinedAt: kolkataDayStart(today) }
    });
    enrollmentFree = await ctx.prisma.programMember.create({
      data: { programId: programFree.id, clientId: clientA.id, joinedAt: kolkataDayStart(today) }
    });
    await ctx.prisma.programMember.create({
      data: { programId: programOther.id, clientId: otherClient.id, joinedAt: kolkataDayStart(today) }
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

  describe("orders", () => {
    it("lists branch orders with client, store, item count and totals", async () => {
      const listed = await manager
        .get("/api/v1/orders")
        .query({ from: todayISO(), to: todayISO() })
        .expect(200);
      expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);
      expect(listed.body.rows[0]).toMatchObject({
        store_name: "Main Store",
        client_name: "Asha Rao",
        item_count: 2,
        total_paise: 100000,
        received_paise: 40000,
        balance_paise: 60000
      });
      expect(listed.body.totals).toEqual({
        total_paise: 100000,
        received_paise: 40000,
        balance_paise: 60000
      });
    });

    it("filters by status, payment status, search and date", async () => {
      const byStatus = await manager
        .get("/api/v1/orders")
        .query({ from: todayISO(), to: todayISO(), status: "pending", paymentStatus: "pending" })
        .expect(200);
      expect(byStatus.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);

      const bySearch = await manager
        .get("/api/v1/orders")
        .query({ from: todayISO(), to: todayISO(), q: "Asha" })
        .expect(200);
      expect(bySearch.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);

      const old = await manager
        .get("/api/v1/orders")
        .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
        .expect(200);
      expect(old.body.rows).toEqual([]);
    });

    it("returns an order with items and product names", async () => {
      const detail = await manager.get(`/api/v1/orders/${orderA.id}`).expect(200);
      expect(detail.body.order.id).toBe(orderA.id);
      expect(detail.body.order.client_name).toBe("Asha Rao");
      expect(detail.body.items).toEqual([
        expect.objectContaining({ product_name: "Shaker", qty: 2, price_paise: 50000, line_total_paise: 100000 })
      ]);
      await manager.get(`/api/v1/orders/${orderB.id}`).expect(404);
      await manager.get(`/api/v1/orders/${orderNoStore.id}`).expect(404);
    });

    it("updates an order and audits it", async () => {
      const updated = await manager
        .patch(`/api/v1/orders/${orderA.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ status: "collected", paymentStatus: "paid", paymentType: "UPI", receivedPaise: 100000 })
        .expect(200);
      expect(updated.body.order).toMatchObject({
        status: "collected",
        payment_status: "paid",
        payment_type: "UPI",
        received_paise: 100000,
        balance_paise: 0
      });
      expect(await ctx.prisma.auditLog.count({ where: { action: "order.update" } })).toBe(1);
      await manager
        .patch(`/api/v1/orders/${orderB.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ status: "collected" })
        .expect(404);
    });

    it("rejects invalid values and denies front desk", async () => {
      await manager
        .patch(`/api/v1/orders/${orderA.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ status: "shipped" })
        .expect(400);
      await manager
        .patch(`/api/v1/orders/${orderA.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ receivedPaise: -1 })
        .expect(400);
      await desk.get("/api/v1/orders").expect(403);
      await desk.patch(`/api/v1/orders/${orderA.id}`).set("x-csrf-token", "unused").send({}).expect(403);
    });
  });

  describe("course orders", () => {
    it("lists branch enrolments with fee status and summary", async () => {
      const listed = await manager
        .get("/api/v1/store/course-orders")
        .query({ from: todayISO(), to: todayISO() })
        .expect(200);
      expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([
        enrollmentFree.id,
        enrollmentPaid.id
      ]);
      expect(listed.body.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ program_name: "Yoga Camp", client_name: "Asha Rao", fee_status: "not_collected" }),
          expect.objectContaining({ program_name: "Intro Session", fee_status: "free" })
        ])
      );
      expect(listed.body.summary).toEqual({ count: 2, value_paise: 150000, free_count: 1 });
    });

    it("filters by date and search", async () => {
      const searched = await manager
        .get("/api/v1/store/course-orders")
        .query({ q: "Yoga" })
        .expect(200);
      expect(searched.body.rows.map((row: { id: number }) => row.id)).toEqual([enrollmentPaid.id]);

      const old = await manager
        .get("/api/v1/store/course-orders")
        .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
        .expect(200);
      expect(old.body.rows).toEqual([]);
    });

    it("is read-only and denies front desk", async () => {
      await manager
        .post("/api/v1/store/course-orders")
        .set("x-csrf-token", managerCsrf)
        .send({})
        .expect(404);
      await desk.get("/api/v1/store/course-orders").expect(403);
    });
  });
});

import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("billing catalog", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchId: number;
  let trainerId: number;
  let owner: Agent;
  let ownerCsrf: string;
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
    const branch = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchId = branch.id;
    await createUser(ctx.prisma, { branchId, role: "owner", email: "owner@example.com" });
    await createUser(ctx.prisma, { branchId, role: "front_desk", email: "desk@example.com" });
    const trainer = await createUser(ctx.prisma, {
      branchId,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer A"
    });
    trainerId = trainer.id;
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
  });

  async function createPlan(body: Record<string, unknown> = {}) {
    const res = await owner
      .post("/api/v1/plans")
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Gold",
        pricePaise: 200000,
        discountPricePaise: 180000,
        planDiscountPaise: 10000,
        tenureValue: 1,
        tenureUnit: "months",
        ...body
      })
      .expect(201);
    return res.body.plan;
  }

  it("creates a plan with trainers and updates it", async () => {
    const plan = await createPlan({ trainerIds: [trainerId] });
    expect(plan.trainer_ids).toEqual([trainerId]);
    expect(plan.price_paise).toBe(200000);
    expect(plan.discount_price_paise).toBe(180000);
    expect(plan.total_price_paise).toBe(170000);
    expect(plan.subscriber_count).toBe(0);

    const updated = await owner
      .patch(`/api/v1/plans/${plan.id}`)
      .set("x-csrf-token", ownerCsrf)
      .send({
        name: "Gold Plus",
        pricePaise: 250000,
        discountPricePaise: 240000,
        planDiscountPaise: 40000,
        tenureValue: 2,
        tenureUnit: "months",
        trainerIds: []
      })
      .expect(200);
    expect(updated.body.plan.trainer_ids).toEqual([]);
    expect(updated.body.plan.name).toBe("Gold Plus");
    expect(updated.body.plan.total_price_paise).toBe(200000);
  });

  it("lets front desk read plans but not change prices", async () => {
    const plan = await createPlan();
    const listed = await desk.get("/api/v1/plans").expect(200);
    expect(listed.body.rows).toHaveLength(1);

    const denied = await desk
      .patch(`/api/v1/plans/${plan.id}`)
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Hacked", pricePaise: 1 })
      .expect(403);
    expect(denied.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("manages services", async () => {
    const created = await owner
      .post("/api/v1/services")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Physiotherapy", category: "Recovery" })
      .expect(201);
    expect(created.body.service.name).toBe("Physiotherapy");

    const toggled = await owner
      .post(`/api/v1/services/${created.body.service.id}/toggle`)
      .set("x-csrf-token", ownerCsrf)
      .expect(200);
    expect(toggled.body.service.active).toBe(false);

    const listed = await owner.get("/api/v1/services").expect(200);
    expect(listed.body.rows.map((row: { name: string }) => row.name)).toEqual(["Physiotherapy"]);
  });

  it("updates prefixes and rates", async () => {
    const updated = await owner
      .patch("/api/v1/billing/settings")
      .set("x-csrf-token", ownerCsrf)
      .send({
        cgstRate: 9,
        sgstRate: 9,
        expiringDays: 10,
        freezeMaxDays: 45,
        receiptPrefix: "YDL",
        invoicePrefix: "YDLINV"
      })
      .expect(200);
    expect(updated.body.cgst_rate).toBe(9);
    expect(updated.body.receipt_prefix).toBe("YDL");

    const fetched = await owner.get("/api/v1/billing/settings").expect(200);
    expect(fetched.body.sgst_rate).toBe(9);
    expect(fetched.body.expiring_days).toBe(10);
    expect(fetched.body.freeze_max_days).toBe(45);
    expect(fetched.body.invoice_prefix).toBe("YDLINV");
  });

  it("continues numbering from the highest existing suffix", async () => {
    const client = await ctx.prisma.client.create({
      data: { branchId, code: "YDL-1", firstName: "Asha", phone: "9876543210" }
    });
    await ctx.prisma.payment.create({
      data: {
        branchId,
        receiptNo: "RCPT-000041",
        invoiceNo: "INV-000009",
        clientId: client.id,
        amountPaise: 100,
        totalPaise: 100,
        paidAt: new Date("2026-01-01")
      }
    });

    const peeked = await owner.get("/api/v1/billing/settings").expect(200);
    expect(peeked.body.next_receipt_no).toBe("RCPT-000042");
    expect(peeked.body.next_invoice_no).toBe("INV-000010");
  });

  it("resolves percent and amount coupons with validity and usage limits", async () => {
    const percent = await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "new10", type: "percent", value: 10 })
      .expect(201);
    expect(percent.body.coupon.code).toBe("NEW10");

    const preview = await desk
      .post("/api/v1/coupons/preview")
      .set("x-csrf-token", deskCsrf)
      .send({ code: "new10", billPaise: 200000 })
      .expect(200);
    expect(preview.body).toEqual({ code: "NEW10", discount_paise: 20000 });

    const flat = await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "FLAT500", type: "flat", value: 5000 })
      .expect(201);
    const clamped = await owner
      .post("/api/v1/coupons/preview")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "flat500", billPaise: 3000 })
      .expect(200);
    expect(clamped.body.discount_paise).toBe(3000);
    expect(flat.body.coupon.code).toBe("FLAT500");

    await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "OLD", type: "percent", value: 5, validTo: "2026-01-01" })
      .expect(201);
    const expired = await owner
      .post("/api/v1/coupons/preview")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "OLD", billPaise: 200000 })
      .expect(400);
    expect(expired.body.error.code).toBe("COUPON_INVALID");

    const used = await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "ONCE", type: "percent", value: 5, usageLimit: 1 })
      .expect(201);
    await ctx.prisma.coupon.update({ where: { id: used.body.coupon.id }, data: { usedCount: 1 } });
    const exhausted = await owner
      .post("/api/v1/coupons/preview")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "ONCE", billPaise: 200000 })
      .expect(400);
    expect(exhausted.body.error.code).toBe("COUPON_INVALID");
  });

  it("rejects a duplicate coupon code with 409", async () => {
    await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "DUP", type: "percent", value: 10 })
      .expect(201);
    const duplicate = await owner
      .post("/api/v1/coupons")
      .set("x-csrf-token", ownerCsrf)
      .send({ code: "dup", type: "percent", value: 20 })
      .expect(409);
    expect(duplicate.body.error.code).toBe("COUPON_EXISTS");
  });

  it("creates a combo with plan items", async () => {
    const first = await createPlan({ name: "Gold" });
    const second = await createPlan({ name: "Silver", pricePaise: 100000 });

    const created = await owner
      .post("/api/v1/combos")
      .set("x-csrf-token", ownerCsrf)
      .send({ name: "Gold + Silver", pricePaise: 250000, planIds: [first.id, second.id] })
      .expect(201);
    expect(created.body.combo.plan_ids.sort()).toEqual([first.id, second.id].sort());
    expect(created.body.combo.plan_names).toBe("Gold, Silver");

    const listed = await owner.get("/api/v1/combos").expect(200);
    expect(listed.body.rows).toHaveLength(1);
    expect(listed.body.rows[0].plan_names).toBe("Gold, Silver");
  });
});

import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("messaging", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerId: number;
  let fitnessService: { id: number };
  let yogaService: { id: number };
  let branchBService: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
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
    const managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    managerId = managerUser.id;
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });

    fitnessService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Fitness", active: true }
    });
    yogaService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Yoga", active: true }
    });
    branchBService = await ctx.prisma.service.create({
      data: { branchId: branchB.id, name: "Branch B service", active: true }
    });

    await makeClient({ firstName: "Aarav", gender: "Male", status: "active" }, [fitnessService.id]);
    await makeClient({ firstName: "Diya", gender: "Female", status: "active" });
    await makeClient({ firstName: "Kabir", gender: "Male", status: "expired" });
    await makeClient({ firstName: "Meera", gender: "Female", status: "enquiry" });
    await makeClient({ firstName: "Rohan", gender: "Male", status: "deleted" });
    await makeClient({ firstName: "Isha", gender: "Female", status: "active" }, [yogaService.id]);

    await ctx.prisma.smsRecharge.create({
      data: { branchId: branchA.id, credits: 100, amountPaise: 50000, reference: "First", createdBy: managerId }
    });
    await ctx.prisma.smsRecharge.create({
      data: { branchId: branchB.id, credits: 50, amountPaise: 25000, reference: "Other" }
    });
    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "sms_activation",
        value: JSON.stringify({ entity_id: "OLD", custom: "keep" })
      }
    });
    await ctx.prisma.message.createMany({
      data: [
        { branchId: branchA.id, channel: "sms", recipient: "9000000001", status: "queued", provider: "local-outbox", relatedType: "notification", body: "One" },
        { branchId: branchA.id, channel: "sms", recipient: "9000000002", status: "queued", provider: "local-outbox", relatedType: "campaign", body: "Two" },
        { branchId: branchA.id, channel: "sms", recipient: "9000000003", status: "failed", provider: "local-outbox", relatedType: "campaign", body: "Three" },
        { branchId: branchA.id, channel: "email", recipient: "a@example.com", status: "queued", provider: "local-outbox", relatedType: "test", body: "Email" },
        { branchId: branchB.id, channel: "sms", recipient: "9999999999", status: "queued", provider: "local-outbox", relatedType: "notification", body: "Other" }
      ]
    });

    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
  });

  async function makeClient(overrides: Record<string, unknown>, categories?: number[]) {
    const sequence = await ctx.prisma.client.count();
    const client = await ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: `YDL-${String(sequence + 1).padStart(4, "0")}`,
        phone: `98765${String(sequence + 1).padStart(5, "0")}`,
        ...overrides
      }
    });
    if (categories) {
      const plan = await ctx.prisma.membershipPlan.create({
        data: {
          branchId: branchA.id,
          name: `Plan ${client.id}`,
          categoriesJson: categories,
          pricePaise: 100000,
          totalPricePaise: 100000
        }
      });
      await ctx.prisma.subscription.create({
        data: {
          branchId: branchA.id,
          code: `SUB-${client.id}`,
          clientId: client.id,
          planId: plan.id,
          startDate: new Date("2026-01-01T00:00:00Z"),
          endDate: new Date("2026-12-31T00:00:00Z"),
          status: "active"
        }
      });
    }
    return client;
  }

  it("returns SMS defaults, balance, recharges, history, groups and services", async () => {
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.activation).toEqual({ entity_id: "OLD", sender_id: "", template_id: "" });
    expect(res.body.sms.dlt_otp).toMatchObject({
      operator: "VIL POWER",
      otp_length: 6,
      otp_expiry_minutes: 10,
      otp_message: "Your verification code is {{otp}}. It expires in {{minutes}} minutes."
    });
    expect(res.body.sms.credits).toBe(100);
    expect(res.body.sms.used).toBe(3);
    expect(res.body.sms.balance).toBe(97);
    expect(res.body.sms.recharges.map((row: { reference: string }) => row.reference)).toEqual(["First"]);
    expect(res.body.sms.history).toHaveLength(3);
    expect(res.body.sms.history.every((row: { channel: string }) => row.channel === "sms")).toBe(true);
    expect(res.body.groups).toHaveLength(7);
    expect(res.body.services.map((row: { name: string }) => row.name)).toEqual(["Fitness", "Yoga"]);
    const other = await managerB.get("/api/v1/messaging").expect(200);
    expect(other.body.sms.credits).toBe(50);
    expect(other.body.sms.used).toBe(1);
    expect(other.body.sms.history).toHaveLength(1);
  });

  it("roundtrips SMS settings, preserves unknown keys and audits once", async () => {
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        activation: { entity_id: "ENT-1", sender_id: "SND-1", template_id: "TPL-1" },
        dlt_otp: { operator: "Airtel", otp_length: 8, otp_expiry_minutes: 60, whatsapp_otp: true }
      })
      .expect(200);
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.activation).toEqual({
      entity_id: "ENT-1",
      sender_id: "SND-1",
      template_id: "TPL-1"
    });
    expect(res.body.sms.dlt_otp).toMatchObject({
      operator: "Airtel",
      otp_length: 8,
      otp_expiry_minutes: 60,
      whatsapp_otp: true,
      firebase_otp: false
    });
    const activation = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "sms_activation" } }
    });
    expect(JSON.parse(activation.value)).toMatchObject({ custom: "keep", entity_id: "ENT-1" });
    expect(await ctx.prisma.auditLog.count({ where: { action: "sms.settings" } })).toBe(1);
  });

  it("rejects empty, unknown and out-of-range SMS settings", async () => {
    await manager.patch("/api/v1/messaging/sms/settings").set("x-csrf-token", managerCsrf).send({}).expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ dlt_otp: { otp_length: 3 } })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ dlt_otp: { otp_expiry_minutes: 61 } })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ activation: { unknown: "x" } })
      .expect(400);
  });

  it("records a recharge, validates it and audits it", async () => {
    const created = await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 25, amountPaise: 12500, reference: "  UPI  " })
      .expect(201);
    expect(created.body).toMatchObject({ credits: 25, amount_paise: 12500, reference: "UPI" });
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.credits).toBe(125);
    expect(res.body.sms.balance).toBe(122);
    expect(await ctx.prisma.auditLog.count({ where: { action: "sms.recharge" } })).toBe(1);

    await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 0 })
      .expect(400);
    await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 1, amountPaise: -1 })
      .expect(400);
  });

  it("queues one campaign SMS per recipient without relabeling older rows", async () => {
    const before = await ctx.prisma.message.findFirstOrThrow({
      where: { branchId: branchA.id, channel: "sms", relatedType: "notification" }
    });
    const res = await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", body: "Hi {{name}}, offer today" })
      .expect(201);
    expect(res.body).toEqual({ queued: 3 });

    const rows = await ctx.prisma.message.findMany({
      where: { branchId: branchA.id, channel: "sms", relatedType: "campaign" },
      orderBy: { id: "asc" }
    });
    expect(rows).toHaveLength(5);
    expect(rows.slice(2).map((row) => row.body)).toEqual([
      "Hi Aarav, offer today",
      "Hi Diya, offer today",
      "Hi Isha, offer today"
    ]);
    expect(rows.slice(2).every((row) => row.provider === "local-outbox")).toBe(true);
    expect(rows.slice(2).every((row) => row.status === "queued")).toBe(true);
    expect(await ctx.prisma.message.findUniqueOrThrow({ where: { id: before.id } })).toMatchObject({
      relatedType: "notification"
    });

    const yoga = await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", serviceId: yogaService.id, body: "Yoga only" })
      .expect(201);
    expect(yoga.body).toEqual({ queued: 1 });
    await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", serviceId: branchBService.id, body: "No" })
      .expect(400);
    await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", body: "" })
      .expect(400);
    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "sms.bulk", branchId: branchA.id }
    });
    expect(audit.detailsJson).toMatchObject({ group: "all_members", count: 3 });
  });

  it("filters SMS history by type, status and date", async () => {
    const campaigns = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ relatedType: "campaign" })
      .expect(200);
    expect(campaigns.body.total).toBe(2);
    expect(campaigns.body.rows.every((row: { related_type: string }) => row.related_type === "campaign")).toBe(true);

    const failed = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ status: "failed" })
      .expect(200);
    expect(failed.body.rows).toHaveLength(1);

    const old = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
      .expect(200);
    expect(old.body.rows).toEqual([]);

    const paged = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ page: 1, limit: 2 })
      .expect(200);
    expect(paged.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(paged.body.rows).toHaveLength(2);
  });

  it("denies front desk on every SMS route", async () => {
    await desk.get("/api/v1/messaging").expect(403);
    await desk.patch("/api/v1/messaging/sms/settings").set("x-csrf-token", deskCsrf).send({ activation: { entity_id: "X" } }).expect(403);
    await desk.post("/api/v1/messaging/sms/recharges").set("x-csrf-token", deskCsrf).send({ credits: 1 }).expect(403);
    await desk.post("/api/v1/messaging/sms/bulk").set("x-csrf-token", deskCsrf).send({ group: "all_members", body: "X" }).expect(403);
    await desk.get("/api/v1/messaging/sms/history").expect(403);
  });

  it("returns email defaults and branch-scoped history", async () => {
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.email.settings).toEqual({
      hostname: "",
      port: 587,
      security: "TLS (587)",
      username: "",
      sender_name: "",
      sender_email: ""
    });
    expect(res.body.email.history).toHaveLength(1);
    expect(res.body.email.history[0]).toMatchObject({
      channel: "email",
      recipient: "a@example.com",
      related_type: "test"
    });
  });

  it("roundtrips email settings, preserves unknown keys and audits once", async () => {
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        hostname: "  smtp.example.com  ",
        port: 465,
        security: "SSL (465)",
        username: "mailer",
        senderName: "Demo Gym",
        senderEmail: "noreply@example.com"
      })
      .expect(200);
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.email.settings).toEqual({
      hostname: "smtp.example.com",
      port: 465,
      security: "SSL (465)",
      username: "mailer",
      sender_name: "Demo Gym",
      sender_email: "noreply@example.com"
    });
    const row = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "email_settings" } }
    });
    expect(JSON.parse(row.value)).toMatchObject({ hostname: "smtp.example.com", port: 465 });
    expect(await ctx.prisma.auditLog.count({ where: { action: "email.settings" } })).toBe(1);
  });

  it("rejects invalid email settings and test recipients", async () => {
    await manager.patch("/api/v1/messaging/email/settings").set("x-csrf-token", managerCsrf).send({}).expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ port: 0 })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ security: "None" })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ senderEmail: "not-an-email" })
      .expect(400);
    await manager
      .post("/api/v1/messaging/email/test")
      .set("x-csrf-token", managerCsrf)
      .send({ recipient: "not-an-email" })
      .expect(400);
  });

  it("queues a local test email and audits it", async () => {
    const res = await manager
      .post("/api/v1/messaging/email/test")
      .set("x-csrf-token", managerCsrf)
      .send({ recipient: "  ops@example.com  " })
      .expect(201);
    expect(res.body).toEqual({ queued: 1 });
    const row = await ctx.prisma.message.findFirstOrThrow({
      where: { branchId: branchA.id, channel: "email", relatedType: "test" },
      orderBy: { id: "desc" }
    });
    expect(row).toMatchObject({
      recipient: "ops@example.com",
      subject: "Test email",
      body: "This is a local test message. Configure an SMTP provider to deliver it.",
      status: "queued",
      provider: "local-outbox"
    });
    expect(await ctx.prisma.auditLog.count({ where: { action: "email.test" } })).toBe(1);
    const history = await manager.get("/api/v1/messaging/email/history").expect(200);
    expect(history.body.rows).toHaveLength(2);
  });

  it("denies front desk on every email route", async () => {
    await desk.patch("/api/v1/messaging/email/settings").set("x-csrf-token", deskCsrf).send({ hostname: "x" }).expect(403);
    await desk.post("/api/v1/messaging/email/test").set("x-csrf-token", deskCsrf).send({ recipient: "a@example.com" }).expect(403);
    await desk.get("/api/v1/messaging/email/history").expect(403);
  });
});

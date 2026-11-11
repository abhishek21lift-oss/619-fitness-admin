import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, kolkataDateTime, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("notifications and WhatsApp outbox", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerId: number;
  let fitnessService: { id: number };
  let yogaService: { id: number };
  let inactiveService: { id: number };
  let c1: { id: number; phone: string; firstName: string };
  let c2: { id: number; phone: string; firstName: string };
  let c6: { id: number; phone: string };
  let manager: Agent;
  let managerCsrf: string;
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
    const managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    managerId = managerUser.id;
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });

    fitnessService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Fitness", active: true }
    });
    yogaService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Yoga", active: true }
    });
    inactiveService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Old service", active: false }
    });
    await ctx.prisma.service.create({ data: { branchId: branchB.id, name: "Branch B service", active: true } });

    c1 = await makeClient({ firstName: "Aarav", gender: "Male", status: "active" });
    c2 = await makeClient({ firstName: "Diya", gender: "Female", status: "active" });
    await makeClient({ firstName: "Kabir", gender: "Male", status: "expired" });
    await makeClient({ firstName: "Meera", gender: "Female", status: "enquiry" });
    await makeClient({ firstName: "Rohan", gender: "Male", status: "deleted" });
    c6 = await makeClient({ firstName: "Isha", gender: "Female", status: "active" });

    await seedSubscription(c1.id, "FIT-1", [fitnessService.id]);
    await seedSubscription(c6.id, "YOGA-1", [yogaService.id]);

    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  async function makeClient(overrides: Record<string, unknown>) {
    const sequence = await ctx.prisma.client.count();
    return ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: `YDL-${String(sequence + 1).padStart(4, "0")}`,
        phone: `98765${String(sequence + 1).padStart(5, "0")}`,
        ...overrides
      }
    });
  }

  async function seedSubscription(clientId: number, code: string, categories: number[]) {
    const plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId: branchA.id,
        name: `Plan ${code}`,
        categoriesJson: categories,
        pricePaise: 100000,
        totalPricePaise: 100000
      }
    });
    await ctx.prisma.subscription.create({
      data: {
        branchId: branchA.id,
        code,
        clientId,
        planId: plan.id,
        startDate: new Date("2026-01-01T00:00:00Z"),
        endDate: new Date("2026-12-31T00:00:00Z"),
        status: "active"
      }
    });
  }

  function queue(body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post("/api/v1/notifications").set("x-csrf-token", csrf).send(body);
  }

  async function notificationRows() {
    return ctx.prisma.message.findMany({
      where: { branchId: branchA.id, channel: "notification" },
      orderBy: { id: "asc" }
    });
  }

  it("returns the groups, active branch services and recent notifications", async () => {
    await ctx.prisma.message.create({
      data: {
        branchId: branchA.id,
        channel: "notification",
        subject: "Recent",
        body: "Hello",
        status: "queued",
        provider: "local-outbox",
        relatedType: "notification"
      }
    });
    await ctx.prisma.message.create({
      data: {
        branchId: branchA.id,
        channel: "whatsapp",
        subject: "Ignored",
        body: "Hello",
        status: "queued"
      }
    });

    const res = await manager.get("/api/v1/notifications").expect(200);
    expect(res.body.groups).toEqual([
      { value: "all_enquiries", label: "All enquiries" },
      { value: "male_enquiries", label: "Male enquiries" },
      { value: "female_enquiries", label: "Female enquiries" },
      { value: "male_members", label: "Male members" },
      { value: "female_members", label: "Female members" },
      { value: "expired", label: "Expired members" },
      { value: "all_members", label: "Active members" }
    ]);
    expect(res.body.services.map((service: { name: string }) => service.name)).toEqual([
      "Fitness",
      "Yoga"
    ]);
    expect(res.body.recent).toHaveLength(1);
    expect(res.body.recent[0]).toMatchObject({
      branch_id: branchA.id,
      channel: "notification",
      subject: "Recent",
      status: "queued",
      provider: "local-outbox",
      related_type: "notification"
    });
    expect(res.body.recent[0].created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it.each([
    ["all_members", ["Aarav", "Diya", "Isha"]],
    ["male_members", ["Aarav"]],
    ["expired", ["Kabir"]],
    ["all_enquiries", ["Meera"]]
  ])("queues %s for the matching recipients", async (group, names) => {
    const res = await queue({ group, title: "Hello", body: "General message" }).expect(201);
    expect(res.body).toEqual({ queued: names.length });

    const rows = await notificationRows();
    expect(rows).toHaveLength(names.length);
    expect(rows.every((row) => row.status === "queued")).toBe(true);
    expect(rows.every((row) => row.provider === "local-outbox")).toBe(true);
    expect(rows.every((row) => row.relatedType === "notification")).toBe(true);
    expect(rows.every((row) => row.subject === "Hello")).toBe(true);
    expect(rows.map((row) => row.clientId)).toHaveLength(names.length);
    expect(
      await ctx.prisma.client.findMany({
        where: { id: { in: rows.map((row) => row.clientId as number) } },
        orderBy: { id: "asc" },
        select: { firstName: true }
      })
    ).toEqual(names.map((firstName) => ({ firstName })));

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "notification.queue", branchId: branchA.id }
    });
    expect(audit.userId).toBe(managerId);
    expect(audit.detailsJson).toMatchObject({ group, count: names.length });
  });

  it("filters recipients by an active subscription's service", async () => {
    const fitness = await queue({
      group: "all_members",
      serviceId: fitnessService.id,
      title: "Fitness",
      body: "Only fitness"
    }).expect(201);
    expect(fitness.body).toEqual({ queued: 1 });

    const yoga = await queue({
      group: "all_members",
      serviceId: yogaService.id,
      title: "Yoga",
      body: "Only yoga"
    }).expect(201);
    expect(yoga.body).toEqual({ queued: 1 });

    const rows = await notificationRows();
    expect(rows.map((row) => row.clientId).sort()).toEqual([c1.id, c6.id].sort());

    const inactive = await queue({
      group: "all_members",
      serviceId: inactiveService.id,
      title: "No",
      body: "No"
    }).expect(400);
    expect(inactive.body.error.code).toBe("VALIDATION_FAILED");

    const foreign = await ctx.prisma.service.findFirstOrThrow({ where: { branchId: branchB.id } });
    await queue({
      group: "all_members",
      serviceId: foreign.id,
      title: "No",
      body: "No"
    }).expect(400);
  });

  it("matches plan service categories exactly", async () => {
    const eleven = await ctx.prisma.service.create({
      data: { id: 11, branchId: branchA.id, name: "Service eleven", active: true }
    });
    const onlyEleven = await makeClient({ firstName: "Eleven", gender: "Male", status: "active" });
    await seedSubscription(onlyEleven.id, "ELEVEN-1", [eleven.id]);

    const result = await queue({
      group: "all_members",
      serviceId: fitnessService.id,
      title: "Fitness only",
      body: "Fitness only"
    }).expect(201);

    expect(result.body).toEqual({ queued: 1 });
    expect((await notificationRows()).map((row) => row.clientId)).toEqual([c1.id]);
  });

  it("personalizes the name placeholder and accepts an empty recipient set", async () => {
    await queue({
      group: "all_members",
      title: "Welcome",
      body: "Hi {{ name }} and {{NAME}}!"
    }).expect(201);

    const rows = await notificationRows();
    expect(rows.find((row) => row.clientId === c1.id)?.body).toBe("Hi Aarav and Aarav!");
    expect(rows.find((row) => row.clientId === c2.id)?.body).toBe("Hi Diya and Diya!");
    expect(rows.every((row) => row.recipient?.startsWith("98765"))).toBe(true);

    const empty = await queue({
      group: "male_enquiries",
      title: "Nobody",
      body: "Hello"
    }).expect(201);
    expect(empty.body).toEqual({ queued: 0 });
    expect(await ctx.prisma.message.count({ where: { subject: "Nobody" } })).toBe(0);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "notification.queue" } })
    ).toBe(2);
  });

  it("rejects unknown groups, keys and missing content", async () => {
    await queue({ group: "everyone", title: "Hi", body: "Body" }).expect(400);
    await queue({ group: "all_members", title: "Hi", body: "Body", bogus: true }).expect(400);
    await queue({ group: "all_members", title: "", body: "Body" }).expect(400);
    await queue({ group: "all_members", title: "Hi", body: "" }).expect(400);
  });

  it("lets front desk read and queue but forbids trainers", async () => {
    await desk.get("/api/v1/notifications").expect(200);
    await desk
      .post("/api/v1/notifications")
      .set("x-csrf-token", deskCsrf)
      .send({ group: "all_members", title: "From desk", body: "Hello" })
      .expect(201);

    await trainer.get("/api/v1/notifications").expect(403);
    await trainer
      .post("/api/v1/notifications")
      .set("x-csrf-token", trainerCsrf)
      .send({ group: "all_members", title: "No", body: "No" })
      .expect(403);
  });

  it("returns WhatsApp defaults and normalizes the saved number", async () => {
    const initial = await manager.get("/api/v1/whatsapp").expect(200);
    expect(initial.body.number).toBe("");
    expect(initial.body.linked_at).toBe("");
    expect(initial.body.settings.birthday).toBe(true);
    expect(initial.body.settings.event).toBe(false);
    expect(initial.body.tests).toEqual([]);

    const invalid = await manager
      .post("/api/v1/whatsapp/number")
      .set("x-csrf-token", managerCsrf)
      .send({ phone: "12345" })
      .expect(400);
    expect(invalid.body.error.fields).toHaveProperty("phone");

    const saved = await manager
      .post("/api/v1/whatsapp/number")
      .set("x-csrf-token", managerCsrf)
      .send({ phone: "+91 98765-43210" })
      .expect(201);
    expect(saved.body).toEqual({ number: "+919876543210" });
    expect(
      await ctx.prisma.setting.findUniqueOrThrow({
        where: { branchId_key: { branchId: branchA.id, key: "whatsapp_number" } }
      })
    ).toMatchObject({ value: "+919876543210" });
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "whatsapp.number" } })
    ).toBe(1);
  });

  it("queues a local WhatsApp test message and clears the link on logout", async () => {
    const sent = await manager
      .post("/api/v1/whatsapp/test")
      .set("x-csrf-token", managerCsrf)
      .send({ mobile: "98765 43210", body: "Test body" })
      .expect(201);
    expect(sent.body.message).toMatchObject({
      channel: "whatsapp",
      recipient: "+919876543210",
      subject: "Test message",
      body: "Test body",
      status: "queued",
      provider: "local-outbox",
      related_type: "test"
    });
    expect(sent.body.message.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const list = await manager.get("/api/v1/whatsapp").expect(200);
    expect(list.body.tests).toHaveLength(1);
    expect(list.body.tests[0].id).toBe(sent.body.message.id);

    const bad = await manager
      .post("/api/v1/whatsapp/test")
      .set("x-csrf-token", managerCsrf)
      .send({ mobile: "123", body: "Test body" })
      .expect(400);
    expect(bad.body.error.fields).toHaveProperty("mobile");

    await ctx.prisma.setting.create({
      data: { branchId: branchA.id, key: "whatsapp_linked_at", value: "2026-11-01T10:00:00.000Z" }
    });
    const logout = await manager
      .post("/api/v1/whatsapp/logout")
      .set("x-csrf-token", managerCsrf)
      .expect(201);
    expect(logout.body).toEqual({ linked_at: "" });
    expect(
      await ctx.prisma.setting.findUniqueOrThrow({
        where: { branchId_key: { branchId: branchA.id, key: "whatsapp_linked_at" } }
      })
    ).toMatchObject({ value: "" });
  });

  it("merges WhatsApp settings, stores booleans as 0/1 and preserves foreign keys", async () => {
    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "whatsapp_settings",
        value: JSON.stringify({ api_key: "keep-me", birthday: 1 })
      }
    });

    const initial = await manager.get("/api/v1/whatsapp/settings").expect(200);
    expect(initial.body.triggers).toHaveLength(8);
    expect(initial.body.triggers[0]).toEqual({ key: "birthday", label: "Birthday" });
    expect(initial.body.salutations).toEqual([
      "First name",
      "Full name",
      "Dear member",
      "Sir / Madam"
    ]);
    expect(initial.body.settings.balance_due).toBe(true);
    expect(initial.body.settings.event).toBe(false);
    expect(initial.body.settings.salutation).toBe("First name");
    expect(initial.body.settings.birthday_template).toBe(
      "Happy birthday {{name}}! Wishing you a strong and healthy year ahead."
    );
    expect(initial.body.settings.suffix_paid).toBe(
      "Your payment has been received. Thank you!"
    );

    const updated = await manager
      .patch("/api/v1/whatsapp/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        birthday: false,
        event: true,
        salutation: "Full name",
        birthday_template: "Happy birthday {{name}}"
      })
      .expect(200);
    expect(updated.body.settings.birthday).toBe(false);
    expect(updated.body.settings.event).toBe(true);
    expect(updated.body.settings.salutation).toBe("Full name");
    expect(updated.body.settings.birthday_template).toBe("Happy birthday {{name}}");
    expect(updated.body.settings.irregular_template).toContain("missed you");

    const raw = JSON.parse(
      (
        await ctx.prisma.setting.findUniqueOrThrow({
          where: { branchId_key: { branchId: branchA.id, key: "whatsapp_settings" } }
        })
      ).value
    );
    expect(raw.birthday).toBe(0);
    expect(raw.event).toBe(1);
    expect(raw.api_key).toBe("keep-me");
    expect(
      await ctx.prisma.auditLog.findFirstOrThrow({ where: { action: "whatsapp.settings" } })
    ).toMatchObject({ branchId: branchA.id, userId: managerId });

    await manager
      .patch("/api/v1/whatsapp/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ salutation: "Nobody" })
      .expect(400);
    await manager
      .patch("/api/v1/whatsapp/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ unknown_trigger: true })
      .expect(400);
  });

  it("reports history stats on Kolkata days and filters by status", async () => {
    const today = todayISO();
    const make = (
      createdAt: Date,
      status: string,
      branchId = branchA.id,
      channel = "whatsapp"
    ) =>
      ctx.prisma.message.create({
        data: {
          branchId,
          channel,
          recipient: "+919876543210",
          subject: "History",
          body: "Body",
          status,
          provider: "local-outbox",
          relatedType: "test",
          createdAt
        }
      });

    const todayRow = await make(kolkataDateTime(today, "00:30"), "queued");
    const yesterdayRow = await make(kolkataDateTime(addDays(today, -1), "23:30"), "sent");
    const weekRow = await make(kolkataDateTime(addDays(today, -6), "00:00"), "queued");
    await make(kolkataDateTime(addDays(today, -7), "23:30"), "queued");
    await make(kolkataDateTime(today, "12:00"), "queued", branchB.id);

    const res = await manager.get("/api/v1/whatsapp/history").expect(200);
    expect(res.body.from).toBe(addDays(today, -6));
    expect(res.body.to).toBe(today);
    expect(res.body.total).toBe(3);
    expect(res.body.rows.map((row: { id: number }) => row.id)).toEqual([
      weekRow.id,
      yesterdayRow.id,
      todayRow.id
    ]);
    expect(res.body.stats).toEqual({
      today: 1,
      todaySent: 0,
      week: 3,
      weekSent: 1,
      queued: 3
    });

    const queued = await manager.get("/api/v1/whatsapp/history?status=queued").expect(200);
    expect(queued.body.total).toBe(2);
    expect(queued.body.rows.map((row: { id: number }) => row.id)).toEqual([
      weekRow.id,
      todayRow.id
    ]);

    await manager.get("/api/v1/whatsapp/history?status=lost").expect(400);
    await manager.get("/api/v1/whatsapp/history?limit=501").expect(400);
  });

  it("requeues only this branch's WhatsApp rows", async () => {
    const sentAt = new Date("2026-11-01T10:00:00Z");
    const mine = await ctx.prisma.message.create({
      data: {
        branchId: branchA.id,
        channel: "whatsapp",
        recipient: "+919000000001",
        subject: "Mine",
        body: "Body",
        status: "failed",
        error: "boom",
        sentAt,
        provider: "local-outbox",
        relatedType: "test"
      }
    });
    const otherBranch = await ctx.prisma.message.create({
      data: {
        branchId: branchB.id,
        channel: "whatsapp",
        recipient: "+919000000002",
        subject: "Other",
        body: "Body",
        status: "failed",
        error: "boom",
        sentAt,
        provider: "local-outbox",
        relatedType: "test"
      }
    });
    const otherChannel = await ctx.prisma.message.create({
      data: {
        branchId: branchA.id,
        channel: "notification",
        recipient: "9876500000",
        subject: "Notification",
        body: "Body",
        status: "failed",
        error: "boom",
        sentAt,
        provider: "local-outbox",
        relatedType: "notification"
      }
    });

    const res = await manager
      .post("/api/v1/whatsapp/history/resend")
      .set("x-csrf-token", managerCsrf)
      .send({ ids: [mine.id, otherBranch.id, otherChannel.id, mine.id] })
      .expect(201);
    expect(res.body).toEqual({ requeued: 1 });

    const requeued = await ctx.prisma.message.findUniqueOrThrow({ where: { id: mine.id } });
    expect(requeued.status).toBe("queued");
    expect(requeued.sentAt).toBeNull();
    expect(requeued.error).toBeNull();

    const untouchedBranch = await ctx.prisma.message.findUniqueOrThrow({
      where: { id: otherBranch.id }
    });
    expect(untouchedBranch.status).toBe("failed");
    expect(untouchedBranch.error).toBe("boom");
    expect(untouchedBranch.sentAt).toEqual(sentAt);

    const untouchedChannel = await ctx.prisma.message.findUniqueOrThrow({
      where: { id: otherChannel.id }
    });
    expect(untouchedChannel.status).toBe("failed");

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "whatsapp.resend" }
    });
    expect(audit.detailsJson).toMatchObject({ ids: [mine.id, otherBranch.id, otherChannel.id], count: 1 });

    await manager
      .post("/api/v1/whatsapp/history/resend")
      .set("x-csrf-token", managerCsrf)
      .send({ ids: [] })
      .expect(400);
  });

  it("forbids trainers from WhatsApp reads and writes", async () => {
    await trainer.get("/api/v1/whatsapp").expect(403);
    await trainer.get("/api/v1/whatsapp/settings").expect(403);
    await trainer.get("/api/v1/whatsapp/history").expect(403);
    await trainer
      .post("/api/v1/whatsapp/number")
      .set("x-csrf-token", trainerCsrf)
      .send({ phone: "+919876543210" })
      .expect(403);
  });
});

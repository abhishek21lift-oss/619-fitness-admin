import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { seedBranchBFixtures, seedReportFixtures } from "./helpers/report-fixtures.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };

describe("Phase 3 exit scenario", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let fixturesA: Awaited<ReturnType<typeof seedReportFixtures>>;
  let fixturesB: Awaited<ReturnType<typeof seedBranchBFixtures>>;
  let manager: Agent;
  let managerCsrf: string;
  let ownerB: Agent;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);

    branchA = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A", city: "Delhi" }
    });
    branchB = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "owner",
      email: "owner@example.com",
      name: "Owner"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com",
      name: "Owner B"
    });

    fixturesA = await seedReportFixtures(ctx.prisma, branchA.id, "a");
    fixturesB = await seedBranchBFixtures(ctx.prisma, branchB.id, "b");

    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: ownerB } = await loginAgent(app, "owner-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer } = await loginAgent(app, "trainer@example.com"));
  });

  function post(path: string, body: Record<string, unknown>) {
    return manager.post(`/api/v1${path}`).set("x-csrf-token", managerCsrf).send(body);
  }

  function patch(path: string, body: Record<string, unknown>) {
    return manager.patch(`/api/v1${path}`).set("x-csrf-token", managerCsrf).send(body);
  }

  it("runs one Phase 3 back-office day across every module", async () => {
    const today = todayISO();

    const index = await manager.get("/api/v1/reports").expect(200);
    expect(index.body.registers).toHaveLength(23);
    expect(index.body.analysis).toHaveLength(20);

    const collection = await manager
      .get("/api/v1/reports/gym-collection-report")
      .query(OCTOBER)
      .expect(200);
    expect(collection.body.rows).toHaveLength(5);
    expect(collection.body.summary).toEqual([
      { label: "Receipts", value: 5 },
      { label: "Collected", value: 350000, type: "money" },
      { label: "Billed", value: 550000, type: "money" },
      { label: "Cancelled", value: 1 }
    ]);

    const csv = await manager
      .get("/api/v1/reports/gym-collection-report/csv")
      .query(OCTOBER)
      .buffer(true)
      .parse((response, done) => {
        let text = "";
        response.on("data", (chunk) => {
          text += chunk.toString();
        });
        response.on("end", () => done(null, text));
      })
      .expect(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.headers["content-disposition"]).toBe(
      'attachment; filename="gym-collection-report.csv"'
    );
    expect(String(csv.body).startsWith("\uFEFF")).toBe(true);

    const branch = await patch("/settings/branch", {
      name: "Branch A Updated",
      city: "Pune"
    }).expect(200);
    expect(branch.body).toMatchObject({ name: "Branch A Updated", city: "Pune" });
    await expect(
      ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } })
    ).resolves.toMatchObject({ name: "Branch A Updated", city: "Pune" });

    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "fc_settings",
        value: JSON.stringify({
          has_biometric: 1,
          vital_device_id: "v1",
          freeze_max_days: "45",
          allow_qr_tab: 1
        })
      }
    });
    const fitnessCenter = await patch("/settings/fitness-center", {
      allow_qr_tab: false,
      website_url: "https://example.com"
    }).expect(200);
    expect(fitnessCenter.body.allow_qr_tab).toBe(false);
    expect(fitnessCenter.body.website_url).toBe("https://example.com");
    expect(fitnessCenter.body).not.toHaveProperty("has_biometric");
    const rawFc = JSON.parse(
      (
        await ctx.prisma.setting.findUniqueOrThrow({
          where: { branchId_key: { branchId: branchA.id, key: "fc_settings" } }
        })
      ).value
    );
    expect(rawFc).toMatchObject({
      has_biometric: 1,
      vital_device_id: "v1",
      freeze_max_days: "45",
      allow_qr_tab: 0
    });

    const queued = await post("/notifications", {
      group: "all_members",
      title: "Hello",
      body: "Hi {{name}}"
    }).expect(201);
    expect(queued.body).toEqual({ queued: 3 });
    const notifications = await ctx.prisma.message.findMany({
      where: { branchId: branchA.id, relatedType: "notification" }
    });
    expect(notifications).toHaveLength(3);
    expect(notifications.every((row) => row.status === "queued")).toBe(true);
    expect(notifications.every((row) => row.provider === "local-outbox")).toBe(true);

    const appointment = await post("/appointments", {
      clientId: fixturesA.clients.c1.id,
      purpose: "PT Session",
      date: today,
      startTime: "09:00",
      endTime: "10:00",
      notifyClient: true
    }).expect(201);
    const appointmentMessage = await ctx.prisma.message.findFirstOrThrow({
      where: {
        relatedType: "appointment",
        relatedId: appointment.body.appointment.id
      }
    });
    expect(appointmentMessage).toMatchObject({
      channel: "whatsapp",
      body: `Hello Aarav, your PT Session appointment is booked for ${today} at 09:00.`,
      status: "queued",
      provider: "local-outbox"
    });

    const number = await post("/whatsapp/number", { phone: "+91 90000 00001" }).expect(201);
    expect(number.body).toEqual({ number: "+919000000001" });
    const testMessage = await post("/whatsapp/test", {
      mobile: "90000 00001",
      body: "Local outbox test"
    }).expect(201);
    expect(testMessage.body.message).toMatchObject({
      channel: "whatsapp",
      recipient: "+919000000001",
      status: "queued",
      provider: "local-outbox"
    });
    const history = await manager.get("/api/v1/whatsapp/history").expect(200);
    expect(history.body.rows.map((row: { id: number }) => row.id)).toContain(
      testMessage.body.message.id
    );
    expect(history.body.stats.today).toBeGreaterThan(0);

    const equipment = await post("/facility/equipment", {
      name: "Treadmill",
      serialNumber: "TR-1",
      purchaseDate: "2026-10-01",
      status: "Working"
    }).expect(201);
    const found = await manager
      .get("/api/v1/facility/equipment")
      .query({ q: "Treadmill" })
      .expect(200);
    expect(found.body.total).toBe(1);
    expect(found.body.rows[0]).toMatchObject({
      id: equipment.body.id,
      serial_number: "TR-1"
    });
    await post("/facility/notices", { title: "Holiday hours" }).expect(201);
    await post("/facility/rules", { title: "Carry a towel" }).expect(201);

    const feedback = await manager
      .get("/api/v1/facility/feedback/csv")
      .buffer(true)
      .parse((response, done) => {
        let text = "";
        response.on("data", (chunk) => {
          text += chunk.toString();
        });
        response.on("end", () => done(null, text));
      })
      .expect(200);
    expect(String(feedback.body).split("\r\n")[0]).toBe(
      '\uFEFF"Feedback No.","Customer","Date & Time","Customer Email","Rating","Feedback"'
    );

    const asset = await post("/app-content/assets", {
      type: "gallery",
      title: "Front desk",
      image: "/static/gallery.png"
    }).expect(201);
    const gallery = await manager
      .get("/api/v1/app-content/assets")
      .query({ type: "gallery" })
      .expect(200);
    expect(gallery.body.rows.map((row: { id: number }) => row.id)).toContain(asset.body.id);

    const permissions = await patch("/app-content/permissions", {
      values: { online_training: true }
    }).expect(200);
    const permissionRows = permissions.body.rows as Array<{ key: string; value: boolean }>;
    expect(permissionRows.find((row) => row.key === "online_training")?.value).toBe(true);
    expect(permissionRows.find((row) => row.key === "workout_analysis")?.value).toBe(true);

    const social = await patch("/app-content/social-links", {
      facebook: "https://facebook.com/example"
    }).expect(200);
    expect(social.body.facebook).toBe("https://facebook.com/example");

    for (const action of [
      "branch.update",
      "fc.settings",
      "notification.queue",
      "equipment.create",
      "content_asset.create",
      "app.permissions",
      "social.links"
    ]) {
      expect(
        await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })
      ).toBeGreaterThan(0);
    }
  });

  it("enforces permissions and keeps Phase 3 records inside their branch", async () => {
    for (const path of [
      "/api/v1/reports",
      "/api/v1/settings/branch",
      "/api/v1/settings/fitness-center",
      "/api/v1/facility/equipment",
      "/api/v1/app-content/assets?type=gallery"
    ]) {
      const res = await desk.get(path).expect(403);
      expect(res.body.error.code).toBe("PERMISSION_DENIED");
    }
    await desk.get("/api/v1/notifications").expect(200);
    await desk
      .post("/api/v1/notifications")
      .set("x-csrf-token", deskCsrf)
      .send({ group: "all_members", title: "Desk", body: "Hello" })
      .expect(201);
    await trainer.get("/api/v1/notifications").expect(403);

    for (const path of [
      "/api/v1/reports",
      "/api/v1/settings/branch",
      "/api/v1/settings/fitness-center",
      "/api/v1/notifications",
      "/api/v1/whatsapp",
      "/api/v1/whatsapp/settings",
      "/api/v1/whatsapp/history",
      "/api/v1/facility/equipment",
      "/api/v1/facility/notices",
      "/api/v1/facility/rules",
      "/api/v1/facility/events",
      "/api/v1/facility/feedback",
      "/api/v1/app-content/assets?type=gallery",
      "/api/v1/app-content/permissions",
      "/api/v1/app-content/social-links"
    ]) {
      await manager.get(path).expect(200);
    }

    const branchBEquipment = await ctx.prisma.equipment.create({
      data: { branchId: branchB.id, name: "Branch B bike" }
    });
    const branchBAsset = await ctx.prisma.contentAsset.create({
      data: { branchId: branchB.id, type: "gallery", title: "Branch B gallery" }
    });

    expect(
      (await manager.get("/api/v1/facility/equipment").expect(200)).body.rows.map(
        (row: { id: number }) => row.id
      )
    ).not.toContain(branchBEquipment.id);
    expect(
      (await manager.get("/api/v1/app-content/assets").query({ type: "gallery" }).expect(200)).body
        .rows.map((row: { id: number }) => row.id)
    ).not.toContain(branchBAsset.id);

    const equipmentUpdate = await patch(`/facility/equipment/${branchBEquipment.id}`, {
      name: "Hijacked"
    }).expect(404);
    expect(equipmentUpdate.body.error.code).toBe("NOT_FOUND");
    await manager
      .delete(`/api/v1/facility/equipment/${branchBEquipment.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);
    const assetUpdate = await patch(`/app-content/assets/${branchBAsset.id}`, {
      title: "Hijacked"
    }).expect(404);
    expect(assetUpdate.body.error.code).toBe("NOT_FOUND");
    await manager
      .delete(`/api/v1/app-content/assets/${branchBAsset.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);

    const ownerBEquipment = await ownerB.get("/api/v1/facility/equipment").expect(200);
    expect(ownerBEquipment.body.rows).toHaveLength(1);
    expect(ownerBEquipment.body.rows[0]).toMatchObject({
      id: branchBEquipment.id,
      branch_id: branchB.id
    });
    const ownerBGallery = await ownerB
      .get("/api/v1/app-content/assets")
      .query({ type: "gallery" })
      .expect(200);
    expect(ownerBGallery.body.rows).toHaveLength(1);
    expect(ownerBGallery.body.rows[0]).toMatchObject({
      id: branchBAsset.id,
      branch_id: branchB.id
    });

    const multiBranch = await manager
      .get("/api/v1/reports/multi-branch-analysis")
      .query(OCTOBER)
      .expect(200);
    expect(multiBranch.body.rows.map((row: { name: string }) => row.name)).toEqual([
      "Branch A",
      "Branch B"
    ]);
    await desk.get("/api/v1/reports/multi-branch-analysis").query(OCTOBER).expect(403);

    const index = await manager.get("/api/v1/reports").expect(200);
    const slugs = [...index.body.registers, ...index.body.analysis]
      .map((item: { slug: string }) => item.slug)
      .filter((slug: string) => slug !== "multi-branch-analysis");
    for (const slug of slugs) {
      const report = await manager.get(`/api/v1/reports/${slug}`).query(OCTOBER).expect(200);
      const serialized = JSON.stringify(report.body.rows);
      expect(serialized, `${slug} must not include branch B rows`).not.toContain(
        fixturesB.payment.receiptNo
      );
      expect(serialized, `${slug} must not include branch B rows`).not.toContain(fixturesB.client.code);
      expect(serialized, `${slug} must not include branch B rows`).not.toContain("Branch B Member");
    }
  });
});

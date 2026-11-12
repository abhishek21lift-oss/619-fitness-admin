import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("biometrics", () => {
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
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "fc_settings",
        value: JSON.stringify({ allow_recipes: 0, custom_flag: "keep" })
      }
    });
    await ctx.prisma.setting.create({
      data: { branchId: branchB.id, key: "fc_settings", value: JSON.stringify({ has_biometric: 1 }) }
    });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
  });

  it("returns the legacy defaults merged with stored values", async () => {
    const res = await manager.get("/api/v1/biometrics").expect(200);
    expect(res.body.basic).toMatchObject({
      has_biometric: false,
      essl_server: "EPUSH SERVER",
      biometric_serial: "",
      enable_pt_biometric: false,
      has_vital: false
    });
    expect(res.body.extended).toEqual({
      block_expired: true,
      checkout_mode: "Alternate",
      block_balance: false,
      block_freeze: true,
      record_checkout: true,
      stop_staff_duplicate: true,
      stop_trainer_duplicate: true,
      personal_training_filter: false,
      checkout_time: 15,
      alert_email: ""
    });
    expect(res.body.devices).toEqual([]);
    const other = await managerB.get("/api/v1/biometrics").expect(200);
    expect(other.body.basic.has_biometric).toBe(true);
  });

  it("roundtrips settings, preserves unknown keys and audits once", async () => {
    await manager
      .patch("/api/v1/biometrics/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        basic: { has_biometric: true, essl_server: "  ESSL Cloud  ", biometric_serial: "SN-1" },
        extended: { checkout_mode: "Direct", checkout_time: 30, alert_email: "ops@example.com" }
      })
      .expect(200);

    const res = await manager.get("/api/v1/biometrics").expect(200);
    expect(res.body.basic).toMatchObject({
      has_biometric: true,
      essl_server: "ESSL Cloud",
      biometric_serial: "SN-1"
    });
    expect(res.body.extended).toMatchObject({
      checkout_mode: "Direct",
      checkout_time: 30,
      alert_email: "ops@example.com",
      block_expired: true
    });

    const fc = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "fc_settings" } }
    });
    expect(JSON.parse(fc.value)).toMatchObject({
      allow_recipes: 0,
      custom_flag: "keep",
      has_biometric: 1,
      essl_server: "ESSL Cloud"
    });
    const extended = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "biometric_extended" } }
    });
    expect(JSON.parse(extended.value)).toMatchObject({
      checkout_mode: "Direct",
      checkout_time: 30,
      block_expired: 1
    });
    expect(await ctx.prisma.auditLog.count({ where: { action: "biometric.settings" } })).toBe(1);
  });

  it("rejects empty, unknown and out-of-range settings", async () => {
    await manager.patch("/api/v1/biometrics/settings").set("x-csrf-token", managerCsrf).send({}).expect(400);
    await manager
      .patch("/api/v1/biometrics/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ basic: {} })
      .expect(400);
    await manager
      .patch("/api/v1/biometrics/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ extended: { checkout_mode: "Bad" } })
      .expect(400);
    await manager
      .patch("/api/v1/biometrics/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ extended: { checkout_time: -1 } })
      .expect(400);
    await manager
      .patch("/api/v1/biometrics/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ basic: { unknown: true } })
      .expect(400);
  });

  it("adds, lists and removes devices with branch scope and audits", async () => {
    const created = await manager
      .post("/api/v1/biometrics/devices")
      .set("x-csrf-token", managerCsrf)
      .send({ name: "  Main Gate  " })
      .expect(201);
    expect(created.body).toMatchObject({
      name: "Main Gate",
      serial_number: null,
      device_type: "Attendance",
      server: "ESSL",
      active: true
    });
    await manager
      .post("/api/v1/biometrics/devices")
      .set("x-csrf-token", managerCsrf)
      .send({ name: "" })
      .expect(400);

    const listed = await manager.get("/api/v1/biometrics").expect(200);
    expect(listed.body.devices.map((device: { id: number }) => device.id)).toEqual([created.body.id]);
    const other = await managerB.get("/api/v1/biometrics").expect(200);
    expect(other.body.devices).toEqual([]);

    await managerB
      .delete(`/api/v1/biometrics/devices/${created.body.id}`)
      .set("x-csrf-token", managerBCsrf)
      .expect(404);
    await manager
      .delete(`/api/v1/biometrics/devices/${created.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(204);
    expect(await manager.get("/api/v1/biometrics").then((r) => r.body.devices)).toEqual([]);
    expect(await ctx.prisma.auditLog.count({ where: { action: "biometric.device.create" } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "biometric.device.delete" } })).toBe(1);
  });

  it("denies front desk on every route", async () => {
    await desk.get("/api/v1/biometrics").expect(403);
    await desk.patch("/api/v1/biometrics/settings").set("x-csrf-token", deskCsrf).send({ basic: { has_biometric: true } }).expect(403);
    await desk.post("/api/v1/biometrics/devices").set("x-csrf-token", deskCsrf).send({ name: "Gate" }).expect(403);
    await desk.delete("/api/v1/biometrics/devices/1").set("x-csrf-token", deskCsrf).expect(403);
  });
});

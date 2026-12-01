import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";
import { JobsService } from "../src/jobs/jobs.service.js";

type Agent = ReturnType<typeof request.agent>;

describe("branch and fitness-center settings", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerId: number;
  let manager: Agent;
  let managerCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let ownerB: Agent;
  let ownerBCsrf: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({
      data: {
        name: "Branch A",
        code: "BRANCH-A",
        city: "Delhi",
        phone: "011-1234",
        email: "a@example.com",
        currency: "INR",
        timezone: "Asia/Kolkata"
      }
    });
    branchB = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B", currency: "USD", timezone: "Asia/Dubai" }
    });
    const managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    managerId = managerUser.id;
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "owner", email: "owner-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerB, csrfToken: ownerBCsrf } = await loginAgent(app, "owner-b@example.com"));
  });

  function patchBranch(agent: Agent, csrfToken: string, body: Record<string, unknown>) {
    return agent.patch("/api/v1/settings/branch").set("x-csrf-token", csrfToken).send(body);
  }

  function patchFitnessCenter(agent: Agent, csrfToken: string, body: Record<string, unknown>) {
    return agent.patch("/api/v1/settings/fitness-center").set("x-csrf-token", csrfToken).send(body);
  }

  async function settingValue(branchId: number, key: string) {
    const row = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId, key } }
    });
    return row.value;
  }

  it("returns the session branch profile", async () => {
    const res = await manager.get("/api/v1/settings/branch").expect(200);
    expect(res.body).toMatchObject({
      id: branchA.id,
      name: "Branch A",
      code: "BRANCH-A",
      city: "Delhi",
      currency: "INR",
      timezone: "Asia/Kolkata"
    });
    expect(res.body.created_at).toEqual(expect.any(String));
  });

  it("updates provided branch fields, persists them, and audits the change", async () => {
    const res = await patchBranch(manager, managerCsrf, {
      name: "Branch A Updated",
      city: "Mumbai"
    }).expect(200);

    expect(res.body).toMatchObject({ name: "Branch A Updated", city: "Mumbai", code: "BRANCH-A" });
    await expect(ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } })).resolves.toMatchObject({
      name: "Branch A Updated",
      city: "Mumbai"
    });

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "branch.update", entity: "branch", entityId: branchA.id }
    });
    expect(audit.branchId).toBe(branchA.id);
    expect(audit.userId).toBe(managerId);
    expect(audit.detailsJson).toMatchObject({ name: "Branch A Updated", code: "BRANCH-A" });
  });

  it("stores and returns the branch GSTIN", async () => {
    await patchBranch(manager, managerCsrf, { gstNo: "27AAPFU0939F1ZV" }).expect(200);
    const res = await manager.get("/api/v1/settings/branch").expect(200);
    expect(res.body.gst_no).toBe("27AAPFU0939F1ZV");
    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } });
    expect(branch.settingsJson).toMatchObject({ gst_no: "27AAPFU0939F1ZV" });
  });

  it("rejects an invalid GSTIN", async () => {
    const res = await patchBranch(manager, managerCsrf, { gstNo: "NOT-A-GSTIN" }).expect(400);
    expect(res.body.error.fields).toHaveProperty("gstNo");
  });

  it("preserves other branch settings when the GSTIN changes", async () => {
    await ctx.prisma.branch.update({
      where: { id: branchA.id },
      data: { settingsJson: { keep: "me" } }
    });
    await patchBranch(manager, managerCsrf, { gstNo: "27AAPFU0939F1ZV" }).expect(200);
    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } });
    expect(branch.settingsJson).toMatchObject({ keep: "me", gst_no: "27AAPFU0939F1ZV" });
  });

  it("trusts one proxy hop", () => {
    const instance = app.getHttpAdapter().getInstance() as { get: (key: string) => unknown };
    expect(instance.get("trust proxy")).toBe(1);
  });

  it("rejects an invalid timezone", async () => {
    const res = await patchBranch(manager, managerCsrf, { timezone: "Mars/Olympus" }).expect(400);
    expect(res.body.error.fields).toHaveProperty("timezone");
  });

  it("syncs the reminder schedule when the timezone changes", async () => {
    const jobs = app.get(JobsService);
    const spy = vi.spyOn(jobs, "syncBranch").mockResolvedValue(undefined);

    await patchBranch(manager, managerCsrf, { timezone: "Asia/Dubai" }).expect(200);

    expect(spy).toHaveBeenCalledWith({ id: branchA.id, timezone: "Asia/Dubai" });
  });

  it("rejects a code owned by another branch but accepts the branch's own code", async () => {
    const collision = await patchBranch(manager, managerCsrf, { code: branchB.code }).expect(400);
    expect(collision.body.error.code).toBe("VALIDATION_FAILED");
    expect(collision.body.error.fields).toHaveProperty("code");

    const own = await patchBranch(manager, managerCsrf, { code: "branch-a" }).expect(200);
    expect(own.body.code).toBe("BRANCH-A");
  });

  it("returns legacy fitness-center defaults as real booleans", async () => {
    const res = await manager.get("/api/v1/settings/fitness-center").expect(200);
    expect(res.body.send_message_on_enquiry).toBe(true);
    expect(res.body.email_on_bill_generation).toBe(false);
    expect(res.body.class_limiter).toBe(false);
    expect(res.body.nav_left_align).toBe(false);
    expect(res.body.mem_block_days).toBe(0);
    expect(res.body.dashboard_select).toBe("New UI");
    expect(res.body.checkin_search_by).toBe("Mobile Number");
    expect(res.body.cancel_pt_session_access).toBe("Head Trainer");
    expect(res.body.website_url).toBe("");
    for (const key of ["has_biometric", "vital_device_id", "freeze_max_days", "essl_server"]) {
      expect(res.body).not.toHaveProperty(key);
    }
  });

  it("merges only provided fitness-center fields and stores booleans as 0/1", async () => {
    const res = await patchFitnessCenter(manager, managerCsrf, {
      allow_qr_tab: false,
      website_url: "https://example.com"
    }).expect(200);

    expect(res.body.allow_qr_tab).toBe(false);
    expect(res.body.website_url).toBe("https://example.com");
    expect(res.body.allow_recipes).toBe(true);
    expect(res.body.send_message_on_enquiry).toBe(true);

    const raw = JSON.parse(await settingValue(branchA.id, "fc_settings"));
    expect(raw.allow_qr_tab).toBe(0);
    expect(raw.website_url).toBe("https://example.com");
    expect(await ctx.prisma.auditLog.count({ where: { action: "fc.settings", branchId: branchA.id } })).toBe(1);
  });

  it("preserves foreign stored keys when saving fitness-center settings", async () => {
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

    await patchFitnessCenter(manager, managerCsrf, { allow_qr_tab: false }).expect(200);

    const raw = JSON.parse(await settingValue(branchA.id, "fc_settings"));
    expect(raw.has_biometric).toBe(1);
    expect(raw.vital_device_id).toBe("v1");
    expect(raw.freeze_max_days).toBe("45");
    expect(raw.allow_qr_tab).toBe(0);
  });

  it("rejects unknown keys and invalid values", async () => {
    const unknownBranch = await patchBranch(manager, managerCsrf, { bogus: true }).expect(400);
    expect(unknownBranch.body.error.code).toBe("VALIDATION_FAILED");

    const unknownFc = await patchFitnessCenter(manager, managerCsrf, { bogus: true }).expect(400);
    expect(unknownFc.body.error.code).toBe("VALIDATION_FAILED");

    const currency = await patchBranch(manager, managerCsrf, { currency: "GBP" }).expect(400);
    expect(currency.body.error.fields).toHaveProperty("currency");

    const code = await patchBranch(manager, managerCsrf, { code: "A" }).expect(400);
    expect(code.body.error.fields).toHaveProperty("code");

    const email = await patchBranch(manager, managerCsrf, { email: "not-an-email" }).expect(400);
    expect(email.body.error.fields).toHaveProperty("email");
  });

  it("forbids front desk and trainer from reading or writing settings", async () => {
    await desk.get("/api/v1/settings/branch").expect(403);
    await desk.patch("/api/v1/settings/branch").set("x-csrf-token", deskCsrf).send({ city: "X" }).expect(403);
    await desk.get("/api/v1/settings/fitness-center").expect(403);
    await desk
      .patch("/api/v1/settings/fitness-center")
      .set("x-csrf-token", deskCsrf)
      .send({ allow_qr_tab: false })
      .expect(403);

    await trainer.get("/api/v1/settings/branch").expect(403);
    await trainer.patch("/api/v1/settings/branch").set("x-csrf-token", trainerCsrf).send({ city: "X" }).expect(403);
    await trainer.get("/api/v1/settings/fitness-center").expect(403);
    await trainer
      .patch("/api/v1/settings/fitness-center")
      .set("x-csrf-token", trainerCsrf)
      .send({ allow_qr_tab: false })
      .expect(403);
  });

  it("scopes settings to the owner's branch", async () => {
    const branch = await ownerB.get("/api/v1/settings/branch").expect(200);
    expect(branch.body).toMatchObject({ id: branchB.id, code: "BRANCH-B", currency: "USD" });

    const fc = await ownerB.get("/api/v1/settings/fitness-center").expect(200);
    expect(fc.body.send_message_on_enquiry).toBe(true);

    await patchFitnessCenter(ownerB, ownerBCsrf, { allow_recipes: false }).expect(200);
    const rawA = await ctx.prisma.setting.findUnique({
      where: { branchId_key: { branchId: branchA.id, key: "fc_settings" } }
    });
    expect(rawA).toBeNull();
    expect(JSON.parse(await settingValue(branchB.id, "fc_settings")).allow_recipes).toBe(0);
  });
});

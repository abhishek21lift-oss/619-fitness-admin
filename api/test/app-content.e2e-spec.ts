import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("member-app content", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(
    path: string,
    body: Record<string, unknown>,
    agent = manager,
    csrf = managerCsrf
  ) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  async function rawSetting(key: string) {
    return (
      await ctx.prisma.setting.findUniqueOrThrow({
        where: { branchId_key: { branchId: branchA.id, key } }
      })
    ).value;
  }

  it("creates one asset of each type and lists them by type", async () => {
    for (const type of ["gallery", "banner", "action", "quick_action"]) {
      const created = await post("/app-content/assets", {
        type,
        title: `${type} title`,
        body: `${type} body`,
        image: `/static/${type}.png`,
        sortOrder: 1,
        active: true
      }).expect(201);
      expect(created.body).toMatchObject({
        branch_id: branchA.id,
        type,
        title: `${type} title`,
        body: `${type} body`,
        image: `/static/${type}.png`,
        sort_order: 1,
        active: true
      });
      expect(created.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }

    for (const type of ["gallery", "banner", "action", "quick_action"]) {
      const list = await manager.get(`/api/v1/app-content/assets?type=${type}`).expect(200);
      expect(list.body.total).toBe(1);
      expect(list.body.rows[0].type).toBe(type);
    }

    await manager.get("/api/v1/app-content/assets").expect(400);
    await manager.get("/api/v1/app-content/assets?type=video").expect(400);

    for (const action of ["content_asset.create"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action } })).toBe(4);
    }
  });

  it("filters by type, searches, orders by sort order and paginates", async () => {
    await post("/app-content/assets", { type: "gallery", title: "Zebra", sortOrder: 3 }).expect(201);
    await post("/app-content/assets", { type: "gallery", title: "Alpha", sortOrder: 1 }).expect(201);
    await post("/app-content/assets", { type: "gallery", title: "Beta", sortOrder: 2 }).expect(201);
    await post("/app-content/assets", { type: "banner", title: "Alpha banner" }).expect(201);

    const gallery = await manager
      .get("/api/v1/app-content/assets?type=gallery&page=1&limit=2")
      .expect(200);
    expect(gallery.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(gallery.body.rows.map((row: { title: string }) => row.title)).toEqual([
      "Alpha",
      "Beta"
    ]);

    const second = await manager
      .get("/api/v1/app-content/assets?type=gallery&page=2&limit=2")
      .expect(200);
    expect(second.body.rows.map((row: { title: string }) => row.title)).toEqual(["Zebra"]);

    const search = await manager
      .get("/api/v1/app-content/assets?type=gallery&q=bet")
      .expect(200);
    expect(search.body.total).toBe(1);
    expect(search.body.rows[0].title).toBe("Beta");
  });

  it("updates title and sort order, then deletes and audits", async () => {
    const created = await post("/app-content/assets", {
      type: "gallery",
      title: "Old title",
      sortOrder: 2
    }).expect(201);

    const updated = await patch(`/app-content/assets/${created.body.id}`, {
      title: "New title",
      sortOrder: 0,
      active: false
    }).expect(200);
    expect(updated.body).toMatchObject({
      id: created.body.id,
      type: "gallery",
      title: "New title",
      sort_order: 0,
      active: false
    });

    const deleted = await remove(`/app-content/assets/${created.body.id}`).expect(200);
    expect(deleted.body).toEqual({ deleted: true });
    expect(
      (await manager.get("/api/v1/app-content/assets?type=gallery").expect(200)).body.total
    ).toBe(0);

    for (const action of ["content_asset.update", "content_asset.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action } })).toBe(1);
    }
  });

  it("isolates assets by branch and returns 404 for foreign ids", async () => {
    const foreign = await ctx.prisma.contentAsset.create({
      data: { branchId: branchB.id, type: "gallery", title: "Foreign" }
    });

    expect(
      (await manager.get("/api/v1/app-content/assets?type=gallery").expect(200)).body.total
    ).toBe(0);

    const update = await patch(`/app-content/assets/${foreign.id}`, { title: "Hijacked" }).expect(404);
    expect(update.body.error.code).toBe("NOT_FOUND");
    await remove(`/app-content/assets/${foreign.id}`).expect(404);
    await expect(
      ctx.prisma.contentAsset.findUniqueOrThrow({ where: { id: foreign.id } })
    ).resolves.toMatchObject({ title: "Foreign" });

    const own = await post("/app-content/assets", { type: "gallery", title: "Own" }).expect(201);
    const branchBList = await managerB.get("/api/v1/app-content/assets?type=gallery").expect(200);
    expect(branchBList.body.total).toBe(1);
    expect(branchBList.body.rows[0].id).toBe(foreign.id);
    expect(own.body.branch_id).toBe(branchA.id);
  });

  it("rejects invalid asset bodies and immutable updates", async () => {
    await post("/app-content/assets", { title: "No type" }).expect(400);
    await post("/app-content/assets", { type: "video", title: "Bad type" }).expect(400);
    await post("/app-content/assets", { type: "gallery", title: "" }).expect(400);
    await post("/app-content/assets", { type: "gallery", title: "Hi", bogus: true }).expect(400);
    await post("/app-content/assets", {
      type: "gallery",
      title: "Hi",
      image: "x".repeat(501)
    }).expect(400);

    const created = await post("/app-content/assets", { type: "gallery", title: "Valid" }).expect(201);
    await patch(`/app-content/assets/${created.body.id}`, { type: "banner" }).expect(400);
    await patch(`/app-content/assets/${created.body.id}`, {}).expect(400);
    await patch(`/app-content/assets/${created.body.id}`, { bogus: true }).expect(400);
  });

  it("returns 33 app permission defaults with real booleans", async () => {
    const res = await manager.get("/api/v1/app-content/permissions").expect(200);
    expect(res.body.rows).toHaveLength(33);
    expect(res.body.rows[0]).toEqual({
      key: "online_training",
      label: "Enable Online Training",
      default: 0,
      value: false
    });
    expect(res.body.rows[1]).toMatchObject({
      key: "workout_analysis",
      label: "Enable Workout Analysis",
      default: 1,
      value: true
    });
    expect(res.body.food_type).toBe("All");
    expect(res.body.trainer_prefix).toBe("Coach");
    expect(res.body.customer_prefix).toBe("Member");
  });

  it("merges app permission values, prefixes and foreign stored keys", async () => {
    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "app_permissions",
        value: JSON.stringify({ future_key: 1, online_training: 0 })
      }
    });

    const updated = await patch("/app-content/permissions", {
      values: { online_training: true, store: false },
      food_type: "Vegetarian",
      trainer_prefix: "Trainer",
      customer_prefix: "Client"
    }).expect(200);
    const rows = updated.body.rows as Array<{ key: string; value: boolean }>;
    expect(rows.find((row) => row.key === "online_training")?.value).toBe(true);
    expect(rows.find((row) => row.key === "store")?.value).toBe(false);
    expect(rows.find((row) => row.key === "workout_analysis")?.value).toBe(true);
    expect(updated.body).toMatchObject({
      food_type: "Vegetarian",
      trainer_prefix: "Trainer",
      customer_prefix: "Client"
    });

    const raw = JSON.parse(await rawSetting("app_permissions"));
    expect(raw.online_training).toBe(1);
    expect(raw.store).toBe(0);
    expect(raw.future_key).toBe(1);

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "app.permissions" }
    });
    expect(audit.branchId).toBe(branchA.id);

    await patch("/app-content/permissions", { values: { bogus: true } }).expect(400);
    await patch("/app-content/permissions", { food_type: "Vegan" }).expect(400);
    await patch("/app-content/permissions", { bogus: true }).expect(400);
  });

  it("round-trips social links and preserves foreign stored keys", async () => {
    const initial = await manager.get("/api/v1/app-content/social-links").expect(200);
    expect(initial.body).toEqual({
      facebook: "",
      instagram: "",
      twitter: "",
      youtube: "",
      video: "",
      linkedin: "",
      whatsapp: ""
    });

    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "social_links",
        value: JSON.stringify({ future_key: "keep" })
      }
    });

    const updated = await patch("/app-content/social-links", {
      facebook: "https://facebook.com/example",
      instagram: "https://instagram.com/example"
    }).expect(200);
    expect(updated.body).toMatchObject({
      facebook: "https://facebook.com/example",
      instagram: "https://instagram.com/example",
      twitter: ""
    });

    const raw = JSON.parse(await rawSetting("social_links"));
    expect(raw.future_key).toBe("keep");
    expect(raw.facebook).toBe("https://facebook.com/example");

    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "social.links" }
    });
    expect(audit.branchId).toBe(branchA.id);

    await patch("/app-content/social-links", {}).expect(400);
    await patch("/app-content/social-links", { bogus: "x" }).expect(400);
    await patch("/app-content/social-links", { facebook: "x".repeat(301) }).expect(400);
  });

  it("forbids front desk and trainers from app content", async () => {
    for (const [agent, csrf] of [
      [desk, deskCsrf],
      [trainer, trainerCsrf]
    ] as Array<[Agent, string]>) {
      await agent.get("/api/v1/app-content/assets?type=gallery").expect(403);
      await agent.get("/api/v1/app-content/permissions").expect(403);
      await agent.get("/api/v1/app-content/social-links").expect(403);
      await agent
        .post("/api/v1/app-content/assets")
        .set("x-csrf-token", csrf)
        .send({ type: "gallery", title: "Nope" })
        .expect(403);
      await agent
        .patch("/api/v1/app-content/permissions")
        .set("x-csrf-token", csrf)
        .send({ values: { online_training: true } })
        .expect(403);
      await agent
        .patch("/api/v1/app-content/social-links")
        .set("x-csrf-token", csrf)
        .send({ facebook: "https://example.com" })
        .expect(403);
    }
  });
});

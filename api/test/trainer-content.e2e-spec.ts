import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("trainer content", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerUser: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
  let managerBCsrf: string;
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
    managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  it("creates, lists, searches, updates and toggles workout plans", async () => {
    const created = await post("/trainer-content/workouts", {
      name: "Strength 101",
      goal: "Build muscle",
      level: "Beginner",
      days: ["Monday", "Wednesday"],
      active: true
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      name: "Strength 101",
      goal: "Build muscle",
      level: "Beginner",
      days: ["Monday", "Wednesday"],
      active: true
    });
    expect(created.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(
      await ctx.prisma.auditLog.count({
        where: {
          action: "workout_plan.create",
          branchId: branchA.id,
          userId: managerUser.id
        }
      })
    ).toBe(1);

    const list = await manager.get("/api/v1/trainer-content/workouts").expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, limit: 25 });
    const found = await manager.get("/api/v1/trainer-content/workouts?q=strength").expect(200);
    expect(found.body.total).toBe(1);
    expect((await manager.get("/api/v1/trainer-content/workouts?q=cardio").expect(200)).body.total).toBe(0);

    const updated = await patch(`/trainer-content/workouts/${created.body.id}`, {
      name: "Strength 102",
      days: ["Friday"]
    }).expect(200);
    expect(updated.body).toMatchObject({ id: created.body.id, name: "Strength 102", days: ["Friday"] });

    const toggled = await post(`/trainer-content/workouts/${created.body.id}/toggle`, {}).expect(201);
    expect(toggled.body.active).toBe(false);

    await manager.get("/api/v1/trainer-content/workouts").expect(200);
    await desk.get("/api/v1/trainer-content/workouts").expect(403);
    await desk
      .post("/api/v1/trainer-content/workouts")
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Nope" })
      .expect(403);
    const trainerCreated = await post(
      "/trainer-content/workouts",
      { name: "Trainer plan" },
      trainer,
      trainerCsrf
    ).expect(201);
    expect(trainerCreated.body.name).toBe("Trainer plan");

    // Two creates: the manager's plan and the trainer's plan.
    expect(
      await ctx.prisma.auditLog.count({
        where: { action: "workout_plan.create", branchId: branchA.id }
      })
    ).toBe(2);
    for (const action of ["workout_plan.update", "workout_plan.toggle"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("creates diet plans and exercises and keeps branches isolated", async () => {
    const diet = await post("/trainer-content/diets", {
      name: "Lean bulk",
      calories: 2400,
      meals: ["Breakfast", "Lunch", "Dinner"]
    }).expect(201);
    expect(diet.body).toMatchObject({
      branch_id: branchA.id,
      name: "Lean bulk",
      calories: 2400,
      meals: ["Breakfast", "Lunch", "Dinner"],
      active: true
    });

    const exercise = await post("/trainer-content/exercises", {
      name: "Barbell squat",
      muscleGroup: "Legs",
      equipment: "Barbell",
      mediaUrl: "/media/squat.mp4"
    }).expect(201);
    expect(exercise.body).toMatchObject({
      branch_id: branchA.id,
      name: "Barbell squat",
      muscle_group: "Legs",
      equipment: "Barbell",
      media_url: "/media/squat.mp4",
      active: true
    });

    await patch(`/trainer-content/diets/${diet.body.id}`, { calories: 2600 }).expect(200);
    await patch(`/trainer-content/exercises/${exercise.body.id}`, { equipment: "Dumbbell" }).expect(200);
    await post(`/trainer-content/diets/${diet.body.id}/toggle`, {}).expect(201);
    await post(`/trainer-content/exercises/${exercise.body.id}/toggle`, {}).expect(201);

    expect((await managerB.get("/api/v1/trainer-content/diets").expect(200)).body.total).toBe(0);
    expect((await managerB.get("/api/v1/trainer-content/exercises").expect(200)).body.total).toBe(0);
    await patch(`/trainer-content/diets/${diet.body.id}`, { name: "Hijack" }, managerB, managerBCsrf).expect(404);
    await patch(
      `/trainer-content/exercises/${exercise.body.id}`,
      { name: "Hijack" },
      managerB,
      managerBCsrf
    ).expect(404);

    for (const action of ["diet_plan.create", "diet_plan.update", "diet_plan.toggle"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
    for (const action of ["exercise.create", "exercise.update", "exercise.toggle"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });

  it("rejects invalid payloads and cleans non-string days from stored JSON", async () => {
    await post("/trainer-content/workouts", { name: "" }).expect(400);
    await post("/trainer-content/workouts", { name: "Plan", days: ["A"], extra: true }).expect(400);
    await post("/trainer-content/diets", { name: "Diet", calories: -1 }).expect(400);
    await patch("/trainer-content/exercises/1", { unknown: true }).expect(400);

    const created = await post("/trainer-content/workouts", { name: "Mixed JSON" }).expect(201);
    await ctx.prisma.workoutPlan.update({
      where: { id: created.body.id },
      data: { daysJson: ["Push", 3, { push: true }] }
    });
    const list = await manager.get("/api/v1/trainer-content/workouts").expect(200);
    expect(list.body.rows[0].days).toEqual(["Push"]);
  });

  it("manages recipes and diet items through trainer content assets", async () => {
    const recipe = await post("/trainer-content/recipes", {
      title: "Oats bowl",
      body: "Oats, milk, banana",
      image: "/media/oats.png",
      active: true
    }).expect(201);
    expect(recipe.body).toMatchObject({
      branch_id: branchA.id,
      type: "recipe",
      title: "Oats bowl",
      body: "Oats, milk, banana",
      image: "/media/oats.png",
      active: true
    });

    const item = await post("/trainer-content/diet-items", { title: "Paneer" }).expect(201);
    expect(item.body).toMatchObject({ branch_id: branchA.id, type: "diet_item", title: "Paneer" });

    expect((await trainer.get("/api/v1/trainer-content/recipes").expect(200)).body.total).toBe(1);
    expect((await trainer.get("/api/v1/trainer-content/diet-items").expect(200)).body.total).toBe(1);
    expect((await desk.get("/api/v1/trainer-content/recipes").expect(403)).body.error.code).toBe(
      "PERMISSION_DENIED"
    );

    const updated = await patch(`/trainer-content/recipes/${recipe.body.id}`, {
      title: "Oats bowl deluxe"
    }).expect(200);
    expect(updated.body.title).toBe("Oats bowl deluxe");

    const viaAppContent = await manager.get("/api/v1/app-content/assets?type=recipe").expect(200);
    expect(viaAppContent.body.total).toBe(1);
    expect(viaAppContent.body.rows[0].title).toBe("Oats bowl deluxe");

    await managerB
      .delete(`/api/v1/trainer-content/recipes/${recipe.body.id}`)
      .set("x-csrf-token", managerBCsrf)
      .expect(404);
    await manager
      .delete(`/api/v1/trainer-content/recipes/${recipe.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(200);
    expect((await manager.get("/api/v1/trainer-content/recipes").expect(200)).body.total).toBe(0);

    for (const action of ["content_asset.create", "content_asset.update", "content_asset.delete"]) {
      expect(
        await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })
      ).toBeGreaterThan(0);
    }
  });

  it("stores measurement fields in branch settings without overwriting other keys", async () => {
    await ctx.prisma.branch.update({
      where: { id: branchA.id },
      data: { settingsJson: { gst_no: "07AAAAA0000A1Z5" } }
    });

    const empty = await trainer.get("/api/v1/trainer-content/measurements").expect(200);
    expect(empty.body).toEqual({ fields: [] });

    const saved = await patch(
      "/trainer-content/measurements",
      { fields: ["Weight", "Chest", "Waist"] },
      trainer,
      trainerCsrf
    ).expect(200);
    expect(saved.body).toEqual({ fields: ["Weight", "Chest", "Waist"] });

    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } });
    expect(branch.settingsJson).toMatchObject({
      gst_no: "07AAAAA0000A1Z5",
      measurement_fields: ["Weight", "Chest", "Waist"]
    });

    expect(
      await ctx.prisma.auditLog.count({
        where: { action: "branch.measurements", branchId: branchA.id }
      })
    ).toBe(1);

    await patch("/trainer-content/measurements", { fields: [""] }).expect(400);
    await patch("/trainer-content/measurements", { fields: Array(31).fill("X") }).expect(400);
    await desk
      .patch("/api/v1/trainer-content/measurements")
      .set("x-csrf-token", deskCsrf)
      .send({ fields: ["Weight"] })
      .expect(403);
    await managerB.get("/api/v1/trainer-content/measurements").expect(200);
    expect((await managerB.get("/api/v1/trainer-content/measurements")).body).toEqual({ fields: [] });
  });
});

# Trainer Content Implementation Plan (Phase 3b, Slice 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship trainer content — workout plans, diet plans, exercises, recipes, diet items, measurement fields, and member plan assignment — with branch scope and audits.

**Architecture:** One NestJS module `trainer-content` owns plan/exercise/measurement endpoints and a second controller for member assignment. Recipes and diet items are rows in the existing `content_assets` table with fixed types, reusing the app-content serializer. The Next.js admin uses the existing `RecordTable` for CRUD, one small form for measurement fields, and a card on member detail for assign/unassign.

**Tech Stack:** NestJS, Prisma/Postgres, Zod, Vitest/Supertest, Next.js App Router, React Query, Tailwind/shadcn components.

**Spec:** `docs/superpowers/specs/2026-11-11-phase-3b-remaining-modules-design.md`

## Global Constraints

- No database schema changes and no new runtime dependencies.
- Responses use snake_case keys; request bodies use camelCase, matching `facility`.
- Strict Zod schemas; reject unknown keys. Validation errors use the shared `ZodValidationPipe` and produce `VALIDATION_FAILED`.
- Every write audits with `writeAudit` inside the same transaction.
- Branch scope always comes from `resolveBranchId(user)`. Never trust a branch id from the body.
- Lists return `{ rows, total, page, limit }`; pagination is `page` (default 1) and `limit` (default 25, max 200).
- Money stays integer paise and dates stay ISO strings. Slice 1 has no money columns.
- `trainer-content:read` / `trainer-content:write` already exist in `api/src/staff/staff.schemas.ts` and role defaults; do not add permissions.
- Trainer row scope: a `trainer` may only see members whose `assigned_trainer_id` is their user id.
- Frontend verification is typecheck, lint, production build (`-- --webpack`), and a browser walkthrough. There is no frontend test framework.
- Do not claim production or staging deployment; this slice only runs locally.

## Review Focus

- Assigning the same plan twice must return `409 DUPLICATE_ASSIGNMENT` and insert nothing.
- A plan or member from another branch must return `404`, never a cross-branch write.
- A trainer must get `404` for a member not assigned to them, on both read and assign.
- Saving measurement fields must preserve other `Branch.settings_json` keys such as `gst_no`.
- `days` / `meals` JSON containing non-string values must serialize as a clean string array, not leak numbers or nulls.

---

### Task 1: Workout, diet, and exercise CRUD

**Files:**
- Create: `api/src/trainer-content/trainer-content.schemas.ts`
- Create: `api/src/trainer-content/trainer-content.serializers.ts`
- Create: `api/src/trainer-content/trainer-content.service.ts`
- Create: `api/src/trainer-content/trainer-content.controller.ts`
- Create: `api/src/trainer-content/trainer-content.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/trainer-content.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `SessionUser`, `ApiError`, `writeAudit`, `PrismaService`.
- Produces:
  - `listQuerySchema`, `workoutCreateSchema`, `workoutUpdateSchema`, `dietCreateSchema`, `dietUpdateSchema`, `exerciseCreateSchema`, `exerciseUpdateSchema` and their inferred types.
  - `serializeWorkoutPlan(row)`, `serializeDietPlan(row)`, `serializeExercise(row)`.
  - `TrainerContentService` methods: `listWorkouts`, `createWorkout`, `updateWorkout`, `toggleWorkout`, `listDiets`, `createDiet`, `updateDiet`, `toggleDiet`, `listExercises`, `createExercise`, `updateExercise`, `toggleExercise`.
  - Routes: `GET/POST /api/v1/trainer-content/workouts`, `PATCH /api/v1/trainer-content/workouts/:id`, `POST /api/v1/trainer-content/workouts/:id/toggle`, and the same for `diets` and `exercises`.
  - Workout response: `{ id, branch_id, name, goal, level, days: string[], active, created_at }`.
  - Diet response: `{ id, branch_id, name, calories: number|null, meals: string[], active, created_at }`.
  - Exercise response: `{ id, branch_id, name, muscle_group, equipment, media_url, active, created_at }`.
  - Active is changed through `PATCH` in the UI; the toggle endpoint exists for API parity and is tested.

- [ ] **Step 1: Write the failing tests**

Create `api/test/trainer-content.e2e-spec.ts` with this setup and the first cases:

```ts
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
    const trainerCreated = await post(
      "/trainer-content/workouts",
      { name: "Trainer plan" },
      trainer,
      trainerCsrf
    ).expect(201);
    expect(trainerCreated.body.name).toBe("Trainer plan");

    for (const action of ["workout_plan.create", "workout_plan.update", "workout_plan.toggle"]) {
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
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: FAIL with 404 responses because the module does not exist.

- [ ] **Step 3: Write the schemas**

In `trainer-content.schemas.ts` export:

```ts
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
  q: z.string().trim().max(100).optional()
}).strict();

const dayList = z.array(z.string().trim().min(1).max(80)).max(31);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const workoutCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  goal: optionalText(160),
  level: optionalText(80),
  days: dayList.optional(),
  active: z.boolean().optional()
}).strict();
// workoutUpdateSchema = partial + refine at least one key

export const dietCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  calories: z.number().int().min(0).max(20000).nullable().optional(),
  meals: dayList.optional(),
  active: z.boolean().optional()
}).strict();
// dietUpdateSchema = partial + refine at least one key

export const exerciseCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  muscleGroup: optionalText(80),
  equipment: optionalText(120),
  mediaUrl: optionalText(500),
  active: z.boolean().optional()
}).strict();
// exerciseUpdateSchema = partial + refine at least one key
```

- [ ] **Step 4: Write the serializers**

In `trainer-content.serializers.ts`:

```ts
function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function serializeWorkoutPlan(row: WorkoutPlan) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    goal: row.goal,
    level: row.level,
    days: stringArray(row.daysJson),
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}
```

Add equivalent serializers for `DietPlan` (`meals` from `mealsJson`) and `Exercise` (snake_case fields).

- [ ] **Step 5: Write the service**

Implement `TrainerContentService` following `FacilityService`:

- `listWorkouts`: `where: { branchId, OR: search(["name","goal","level"]) }`, order by `createdAt desc, id desc`, paginated.
- `createWorkout`: write `daysJson: input.days ?? []`, audit `workout_plan.create`.
- `updateWorkout`: find `{ id, branchId }` or throw 404; only copy provided fields; `daysJson` only when `days` is present; audit `workout_plan.update`.
- `toggleWorkout`: find scoped row, set `active: !existing.active`, audit `workout_plan.toggle`.
- Repeat for diets (`mealsJson`, `calories`, actions `diet_plan.*`) and exercises (`muscleGroup`, `equipment`, `mediaUrl`, actions `exercise.*`).
- Use `nullableText` for optional text so blank strings become `null`.

- [ ] **Step 6: Write the controller and module**

Controller pattern:

```ts
@Controller("trainer-content")
@UseGuards(SessionGuard, PermissionGuard)
export class TrainerContentController {
  @Get("workouts")
  @RequirePermission("trainer-content:read")
  listWorkouts(@Req() req: SessionRequest, @Query(listPipe) query: ListQuery) { ... }

  @Post("workouts")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  createWorkout(...) { ... }

  @Patch("workouts/:id")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  updateWorkout(...) { ... }

  @Post("workouts/:id/toggle")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  toggleWorkout(...) { ... }
}
```

Add the same blocks for `diets` and `exercises`. Create `TrainerContentModule` importing `AuthModule`, and register it in `api/src/app.module.ts` after `AppContentModule`.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 8: Commit**

```bash
git add api/src/trainer-content api/src/app.module.ts api/test/trainer-content.e2e-spec.ts
git commit -m "feat(api): add trainer content plan libraries"
```

---

### Task 2: Recipes and diet items

**Files:**
- Modify: `api/src/app-content/app-content.schemas.ts`
- Modify: `api/src/trainer-content/trainer-content.schemas.ts`
- Modify: `api/src/trainer-content/trainer-content.service.ts`
- Modify: `api/src/trainer-content/trainer-content.controller.ts`
- Test: `api/test/trainer-content.e2e-spec.ts`

**Interfaces:**
- Consumes: `contentAsset` Prisma model and `serializeAsset` from `../app-content/app-content.serializers.js`.
- Produces:
  - `ASSET_TYPES = ["gallery", "banner", "action", "quick_action", "recipe", "diet_item"]`.
  - `contentCreateSchema`, `contentUpdateSchema`.
  - `TrainerContentService` methods: `listContent`, `createContent`, `updateContent`, `deleteContent`, each taking `type: "recipe" | "diet_item"`.
  - Routes: `GET/POST /api/v1/trainer-content/recipes`, `PATCH/DELETE /api/v1/trainer-content/recipes/:id`; the same for `diet-items`.
  - Response is the existing content asset shape, with `type` set to `recipe` or `diet_item`.
  - Why not reuse the `/app-content/assets` routes directly: those require `app-content:*`, which trainers do not have. The trainer-content routes reuse the same table and serializer under `trainer-content:*`.

- [ ] **Step 1: Add failing tests**

Append to `api/test/trainer-content.e2e-spec.ts`:

```ts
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

  await managerB.delete(`/api/v1/trainer-content/recipes/${recipe.body.id}`)
    .set("x-csrf-token", managerBCsrf)
    .expect(404);
  await manager.delete(`/api/v1/trainer-content/recipes/${recipe.body.id}`)
    .set("x-csrf-token", managerCsrf)
    .expect(200);
  expect((await manager.get("/api/v1/trainer-content/recipes").expect(200)).body.total).toBe(0);

  for (const action of ["content_asset.create", "content_asset.update", "content_asset.delete"]) {
    expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBeGreaterThan(0);
  }
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: FAIL with 404 on `/trainer-content/recipes`.

- [ ] **Step 3: Extend the asset types**

In `api/src/app-content/app-content.schemas.ts`:

```ts
export const ASSET_TYPES = [
  "gallery",
  "banner",
  "action",
  "quick_action",
  "recipe",
  "diet_item"
] as const;
```

- [ ] **Step 4: Add asset schemas and service methods**

In `trainer-content.schemas.ts`:

```ts
export const contentCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  body: optionalText(2000),
  image: optionalText(500),
  sortOrder: z.number().int().min(0).optional(),
  active: z.boolean().optional()
}).strict();
// contentUpdateSchema = partial + refine at least one key
```

In `TrainerContentService`, add a private `assetType` parameter and:

- `listContent(user, type, query)`: `where: { branchId, type, OR: search(["title","body"]) }` when `q` is set, ordered by `sortOrder asc, createdAt desc`, paginated.
- `createContent(user, type, input)`: create with fixed `type`, audit `content_asset.create` with `{ title, type }`.
- `updateContent(user, type, id, input)`: find `{ id, branchId, type }` or 404; update provided fields; audit `content_asset.update`.
- `deleteContent(user, type, id)`: find scoped row or 404; delete; audit `content_asset.delete`.
- Return `serializeAsset(row)`.

- [ ] **Step 5: Add controller routes**

Add `GET/POST recipes`, `PATCH/DELETE recipes/:id`, and the same for `diet-items`. Call the service with `"recipe"` / `"diet_item"`. Use `trainer-content:read` for GET and `trainer-content:write` + `CsrfGuard` for writes.

- [ ] **Step 6: Run to verify pass**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts test/app-content.e2e-spec.ts`
Expected: PASS (both specs; the existing app-content tests still pass).

- [ ] **Step 7: Commit**

```bash
git add api/src/app-content/app-content.schemas.ts api/src/trainer-content api/test/trainer-content.e2e-spec.ts
git commit -m "feat(api): add recipe and diet item libraries"
```

---

### Task 3: Measurement fields

**Files:**
- Modify: `api/src/trainer-content/trainer-content.schemas.ts`
- Modify: `api/src/trainer-content/trainer-content.service.ts`
- Modify: `api/src/trainer-content/trainer-content.controller.ts`
- Test: `api/test/trainer-content.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `measurementSettingsSchema = z.object({ fields: z.array(z.string().trim().min(1).max(60)).max(30) }).strict()`.
  - `TrainerContentService.getMeasurements(user): Promise<{ fields: string[] }>`.
  - `TrainerContentService.updateMeasurements(user, input): Promise<{ fields: string[] }>`.
  - Routes: `GET/PATCH /api/v1/trainer-content/measurements`, read/write permissions.
  - Persistence: `Branch.settingsJson.measurement_fields`, merged so other keys survive.

- [ ] **Step 1: Add failing tests**

Append:

```ts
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
  await desk.patch("/api/v1/trainer-content/measurements")
    .set("x-csrf-token", deskCsrf)
    .send({ fields: ["Weight"] })
    .expect(403);
  await managerB.get("/api/v1/trainer-content/measurements").expect(200);
  expect((await managerB.get("/api/v1/trainer-content/measurements")).body).toEqual({ fields: [] });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: FAIL with 404 on `/trainer-content/measurements`.

- [ ] **Step 3: Implement the schema and service**

Schema as above. Service:

```ts
async getMeasurements(user: SessionUser) {
  const branchId = resolveBranchId(user);
  const branch = await this.prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
  return { fields: this.measurementFields(branch.settingsJson) };
}

async updateMeasurements(user: SessionUser, input: MeasurementSettingsInput) {
  const branchId = resolveBranchId(user);
  const branch = await this.prisma.branch.findUniqueOrThrow({ where: { id: branchId } });
  const settings =
    branch.settingsJson && typeof branch.settingsJson === "object" && !Array.isArray(branch.settingsJson)
      ? { ...(branch.settingsJson as Record<string, unknown>) }
      : {};
  settings.measurement_fields = input.fields;
  await this.prisma.$transaction(async (tx) => {
    await tx.branch.update({ where: { id: branchId }, data: { settingsJson: settings } });
    await writeAudit(tx, {
      branchId,
      userId: user.id,
      action: "branch.measurements",
      entity: "branch",
      entityId: branchId,
      details: { fields: input.fields }
    });
  });
  return { fields: input.fields };
}
```

`measurementFields` must return only string entries from the stored array, defaulting to `[]`.

- [ ] **Step 4: Add controller routes**

```ts
@Get("measurements")
@RequirePermission("trainer-content:read")
getMeasurements(@Req() req: SessionRequest) { ... }

@Patch("measurements")
@RequirePermission("trainer-content:write")
@UseGuards(CsrfGuard)
updateMeasurements(@Req() req: SessionRequest, @Body(new ZodValidationPipe(measurementSettingsSchema)) body: MeasurementSettingsInput) { ... }
```

- [ ] **Step 5: Run to verify pass**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: PASS (5 tests).

- [ ] **Step 6: Commit**

```bash
git add api/src/trainer-content api/test/trainer-content.e2e-spec.ts
git commit -m "feat(api): add measurement field settings"
```

---

### Task 4: Member plan assignment

**Files:**
- Modify: `api/src/trainer-content/trainer-content.schemas.ts`
- Modify: `api/src/trainer-content/trainer-content.serializers.ts`
- Modify: `api/src/trainer-content/trainer-content.service.ts`
- Modify: `api/src/trainer-content/trainer-content.controller.ts`
- Modify: `api/src/trainer-content/trainer-content.module.ts`
- Test: `api/test/trainer-content.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `assignmentKindSchema = z.enum(["workout", "diet"])`, `assignmentCreateSchema = z.object({ kind: assignmentKindSchema, planId: z.number().int().positive() }).strict()`.
  - `serializeWorkoutAssignment(row)`, `serializeDietAssignment(row)`.
  - `TrainerContentService.memberContent(user, memberId)`, `assignPlan(user, memberId, input)`, `unassignPlan(user, memberId, kind, assignmentId)`.
  - Second controller `MemberTrainerContentController` with `@Controller("members/:id/trainer-content")`.
  - Routes: `GET /api/v1/members/:id/trainer-content`, `POST /api/v1/members/:id/trainer-content`, `DELETE /api/v1/members/:id/trainer-content/:kind/:assignmentId`.
  - GET response: `{ workouts: [...], diets: [...], plans: { workouts: WorkoutPlanJson[], diets: DietPlanJson[] } }`.
  - Assignment row: `{ id, client_id, kind, plan_id, assigned_at, assigned_by }`.
  - GET permission `members:read`; POST/DELETE permission `trainer-content:write`.
  - Duplicate assignment returns `409 DUPLICATE_ASSIGNMENT`.
  - Trainer scope filters members by `assignedTrainerId = user.id`; everyone else is branch-scoped only.

- [ ] **Step 1: Add failing tests**

Append:

```ts
async function createMember(input?: { branchId?: number; assignedTrainerId?: number }) {
  return ctx.prisma.client.create({
    data: {
      branchId: input?.branchId ?? branchA.id,
      assignedTrainerId: input?.assignedTrainerId,
      code: `M-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      firstName: "Asha",
      phone: "9000000001",
      status: "active"
    }
  });
}

it("assigns and unassigns workout and diet plans for a member", async () => {
  const member = await createMember();
  const workout = await post("/trainer-content/workouts", { name: "Strength 101" }).expect(201);
  const diet = await post("/trainer-content/diets", { name: "Lean bulk" }).expect(201);

  const workoutAssignment = await post(`/members/${member.id}/trainer-content`, {
    kind: "workout",
    planId: workout.body.id
  }).expect(201);
  expect(workoutAssignment.body).toMatchObject({
    client_id: member.id,
    kind: "workout",
    plan_id: workout.body.id,
    assigned_by: managerUser.id
  });

  const dietAssignment = await post(`/members/${member.id}/trainer-content`, {
    kind: "diet",
    planId: diet.body.id
  }).expect(201);
  expect(dietAssignment.body).toMatchObject({
    client_id: member.id,
    kind: "diet",
    plan_id: diet.body.id,
    assigned_by: managerUser.id
  });

  const view = await manager.get(`/api/v1/members/${member.id}/trainer-content`).expect(200);
  expect(view.body.workouts).toHaveLength(1);
  expect(view.body.workouts[0]).toMatchObject({ id: workoutAssignment.body.id, plan_name: "Strength 101" });
  expect(view.body.diets).toHaveLength(1);
  expect(view.body.diets[0]).toMatchObject({ id: dietAssignment.body.id, plan_name: "Lean bulk" });
  expect(view.body.plans.workouts).toHaveLength(1);
  expect(view.body.plans.diets).toHaveLength(1);

  const duplicate = await post(`/members/${member.id}/trainer-content`, {
    kind: "workout",
    planId: workout.body.id
  }).expect(409);
  expect(duplicate.body.error.code).toBe("DUPLICATE_ASSIGNMENT");

  await manager.delete(
    `/api/v1/members/${member.id}/trainer-content/workout/${workoutAssignment.body.id}`
  ).set("x-csrf-token", managerCsrf).expect(200);
  expect((await manager.get(`/api/v1/members/${member.id}/trainer-content`).expect(200)).body.workouts).toHaveLength(0);

  expect(
    await ctx.prisma.auditLog.count({ where: { action: "trainer_content.assign", branchId: branchA.id } })
  ).toBe(2);
  expect(
    await ctx.prisma.auditLog.count({ where: { action: "trainer_content.unassign", branchId: branchA.id } })
  ).toBe(1);
});

it("enforces trainer scope, branch scope and permissions", async () => {
  const trainerUser = await ctx.prisma.user.findUniqueOrThrow({ where: { email: "trainer@example.com" } });
  const assigned = await createMember({ assignedTrainerId: trainerUser.id });
  const unassigned = await createMember();
  const workout = await post("/trainer-content/workouts", { name: "Strength 101" }).expect(201);

  await trainer.get(`/api/v1/members/${assigned.id}/trainer-content`).expect(200);
  await post(`/members/${assigned.id}/trainer-content`, {
    kind: "workout",
    planId: workout.body.id
  }, trainer, trainerCsrf).expect(201);

  await trainer.get(`/api/v1/members/${unassigned.id}/trainer-content`).expect(404);
  await post(`/api/v1/members/${unassigned.id}/trainer-content`, {
    kind: "workout",
    planId: workout.body.id
  }, trainer, trainerCsrf).expect(404);

  await desk.get(`/api/v1/members/${assigned.id}/trainer-content`).expect(200);
  await desk.post(`/api/v1/members/${assigned.id}/trainer-content`)
    .set("x-csrf-token", deskCsrf)
    .send({ kind: "workout", planId: workout.body.id })
    .expect(403);

  const branchBPlan = await post("/trainer-content/workouts", { name: "Branch B plan" }, managerB, managerBCsrf).expect(201);
  await post(`/members/${assigned.id}/trainer-content`, {
    kind: "workout",
    planId: branchBPlan.body.id
  }).expect(404);

  const branchBMember = await createMember({ branchId: branchB.id });
  await post(`/members/${branchBMember.id}/trainer-content`, {
    kind: "workout",
    planId: workout.body.id
  }).expect(404);

  await post(`/members/${assigned.id}/trainer-content`, { kind: "meal", planId: workout.body.id }).expect(400);
  await manager.get("/api/v1/members/abc/trainer-content").expect(400);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: FAIL with 404 on `/members/:id/trainer-content`.

- [ ] **Step 3: Add schemas and serializers**

Schemas as listed in Interfaces. Serializers:

```ts
export function serializeWorkoutAssignment(row: ClientWorkout & { workoutPlan: WorkoutPlan }) {
  return {
    id: row.id,
    client_id: row.clientId,
    kind: "workout",
    plan_id: row.workoutPlanId,
    plan_name: row.workoutPlan.name,
    goal: row.workoutPlan.goal,
    level: row.workoutPlan.level,
    days: stringArray(row.workoutPlan.daysJson),
    assigned_at: row.assignedAt.toISOString(),
    assigned_by: row.assignedBy
  };
}
```

Add the diet equivalent with `dietPlan`, `calories`, `meals`.

- [ ] **Step 4: Implement service methods**

- `findMember(user, id)`: `client.findFirst({ where: { id, branchId: resolveBranchId(user), ...(user.role === "trainer" ? { assignedTrainerId: user.id } : {}) } })`; throw 404 when missing.
- `memberContent`: find member, then load assignments with includes and active branch plans ordered by name. Return serialized assignments and `plans`.
- `assignPlan`: find member; find plan `{ id: input.planId, branchId }` where branch equals the resolved branch; throw 404 when missing. Check `clientWorkout.findFirst` / `clientDiet.findFirst` for the same client+plan; throw `409 DUPLICATE_ASSIGNMENT` ("This plan is already assigned to the member."). Create with `assignedBy: user.id`; audit `trainer_content.assign`, entity `client_workout` or `client_diet`.
- `unassignPlan`: find member; select the correct delegate by kind; find `{ id: assignmentId, clientId: member.id }` or 404; delete; audit `trainer_content.unassign`.

- [ ] **Step 5: Add the member controller**

```ts
@Controller("members/:id/trainer-content")
@UseGuards(SessionGuard, PermissionGuard)
export class MemberTrainerContentController {
  @Get()
  @RequirePermission("members:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) { ... }

  @Post()
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  assign(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(assignmentCreateSchema)) body: AssignmentCreateInput
  ) { ... }

  @Delete(":kind/:assignmentId")
  @RequirePermission("trainer-content:write")
  @UseGuards(CsrfGuard)
  unassign(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("kind", new ZodValidationPipe(assignmentKindSchema)) kind: AssignmentKind,
    @Param("assignmentId", ParseIntPipe) assignmentId: number
  ) { ... }
}
```

Register both controllers in `TrainerContentModule`.

- [ ] **Step 6: Run to verify pass**

Run: `npm --prefix api test -- test/trainer-content.e2e-spec.ts`
Expected: PASS (7 tests).

- [ ] **Step 7: Commit**

```bash
git add api/src/trainer-content api/test/trainer-content.e2e-spec.ts
git commit -m "feat(api): assign trainer plans to members"
```

---

### Task 5: Trainer content pages and navigation

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`
- Modify: `frontend/src/components/records/record-table.tsx`
- Create: `frontend/src/app/(app)/trainer-content/workouts/page.tsx`
- Create: `frontend/src/app/(app)/trainer-content/diets/page.tsx`
- Create: `frontend/src/app/(app)/trainer-content/exercises/page.tsx`
- Create: `frontend/src/app/(app)/trainer-content/recipes/page.tsx`
- Create: `frontend/src/app/(app)/trainer-content/diet-items/page.tsx`

**Interfaces:**
- Consumes: `RecordTable`, `apiGetServer`, the API shapes from tasks 1–2.
- Produces:
  - Types `WorkoutPlanJson`, `DietPlanJson`, `ExerciseJson`, `TrainerContentListResponse<T>`.
  - `RecordField.type` gains `"list"`. A list renders as a textarea, one value per line; edit joins with `\n`; save splits, trims, and drops blanks.
  - Six nav items under `Trainer content`, each `phase: "3b"` and `permission: "trainer-content:read"`.
  - Five pages using `RecordTable` with `writePermission="trainer-content:write"`.
  - Page endpoints: `/trainer-content/workouts`, `/trainer-content/diets`, `/trainer-content/exercises`, `/trainer-content/recipes`, `/trainer-content/diet-items`.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface WorkoutPlanJson {
  id: number;
  branch_id: number | null;
  name: string;
  goal: string | null;
  level: string | null;
  days: string[];
  active: boolean;
  created_at: string;
}

export interface DietPlanJson {
  id: number;
  branch_id: number | null;
  name: string;
  calories: number | null;
  meals: string[];
  active: boolean;
  created_at: string;
}

export interface ExerciseJson {
  id: number;
  branch_id: number | null;
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  media_url: string | null;
  active: boolean;
  created_at: string;
}

export interface TrainerContentListResponse<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}
```

- [ ] **Step 2: Add the list field type to `RecordTable`**

In `record-table.tsx`:

- Add `"list"` to the `RecordField["type"]` union.
- In `valuesFor`, when `field.type === "list"`, set `Array.isArray(raw) ? raw.join("\n") : ""`.
- In `buildValues`, when `field.type === "list"`, set `String(raw ?? "").split("\n").map((value) => value.trim()).filter(Boolean)`.
- Render `field.type === "textarea" || field.type === "list"` as the existing `Textarea`, with `rows={3}` and the same required handling.

No new component or dependency.

- [ ] **Step 3: Expand navigation**

Replace the two placeholder items with:

```ts
{ label: "Workout plans", href: "/trainer-content/workouts", phase: "3b", permission: "trainer-content:read" },
{ label: "Diet plans", href: "/trainer-content/diets", phase: "3b", permission: "trainer-content:read" },
{ label: "Exercises", href: "/trainer-content/exercises", phase: "3b", permission: "trainer-content:read" },
{ label: "Recipes", href: "/trainer-content/recipes", phase: "3b", permission: "trainer-content:read" },
{ label: "Diet items", href: "/trainer-content/diet-items", phase: "3b", permission: "trainer-content:read" },
{ label: "Measurements", href: "/trainer-content/measurements", phase: "3b", permission: "trainer-content:read" }
```

- [ ] **Step 4: Create the five pages**

Each page fetches its list on the server and renders `RecordTable`.

Workouts: endpoint `/trainer-content/workouts`, title `Workout plans`, singular `workout plan`. Columns: name, goal, level, active (boolean), created_at (date). Fields: name (text, required), goal (text), level (text), days (`list`), active (checkbox, default true).

Diets: endpoint `/trainer-content/diets`, title `Diet plans`, singular `diet plan`. Columns: name, calories (number), active (boolean), created_at (date). Fields: name (text, required), calories (number), meals (`list`), active (checkbox, default true).

Exercises: endpoint `/trainer-content/exercises`, title `Exercises`, singular `exercise`. Columns: name, muscle_group, equipment, active (boolean). Fields: name (text, required), muscleGroup (text, rowKey `muscle_group`), equipment (text), mediaUrl (text, rowKey `media_url`), active (checkbox, default true).

Recipes: endpoint `/trainer-content/recipes`, title `Recipes`, singular `recipe`. Columns: title, image, active (boolean), created_at (date). Fields: title (text, required), body (textarea), image (text), active (checkbox, default true).

Diet items: endpoint `/trainer-content/diet-items`, title `Diet items`, singular `diet item`. Columns: title, body, active (boolean), created_at (date). Fields: title (text, required), body (textarea), image (text), active (checkbox, default true).

Every page passes `writePermission="trainer-content:write"` and a useful `searchPlaceholder`.

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck` → PASS.
Run: `npm --prefix frontend run lint` → PASS.
Run: `npm --prefix frontend run build -- --webpack` → PASS, with the five routes in the route list.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/lib/navigation.ts frontend/src/components/records/record-table.tsx "frontend/src/app/(app)/trainer-content"
git commit -m "feat(web): add trainer content screens"
```

---

### Task 6: Measurement screen and member assignment card

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/app/(app)/members/[id]/page.tsx`
- Create: `frontend/src/app/(app)/trainer-content/measurements/page.tsx`
- Create: `frontend/src/components/trainer-content/measurement-fields-form.tsx`
- Create: `frontend/src/components/members/trainer-content-card.tsx`

**Interfaces:**
- Consumes: `GET/PATCH /trainer-content/measurements`, `GET/POST/DELETE /members/:id/trainer-content`, `useSession`, `apiGet`, `apiSend`, `can`.
- Produces:
  - `MeasurementFieldsResponse { fields: string[] }`.
  - `TrainerWorkoutAssignment`, `TrainerDietAssignment`, `MemberTrainerContentResponse`.
  - Measurement form with a newline-separated textarea and a save button; read-only when the user lacks `trainer-content:write`.
  - Member card that lists assigned workouts/diets, offers active plan selects and assign buttons, and remove buttons. Front desk sees it read-only.

- [ ] **Step 1: Add the response types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface MeasurementFieldsResponse {
  fields: string[];
}

export interface TrainerWorkoutAssignment {
  id: number;
  client_id: number;
  kind: "workout";
  plan_id: number;
  plan_name: string;
  goal: string | null;
  level: string | null;
  days: string[];
  assigned_at: string;
  assigned_by: number | null;
}

export interface TrainerDietAssignment {
  id: number;
  client_id: number;
  kind: "diet";
  plan_id: number;
  plan_name: string;
  calories: number | null;
  meals: string[];
  assigned_at: string;
  assigned_by: number | null;
}

export interface MemberTrainerContentResponse {
  workouts: TrainerWorkoutAssignment[];
  diets: TrainerDietAssignment[];
  plans: {
    workouts: WorkoutPlanJson[];
    diets: DietPlanJson[];
  };
}
```

- [ ] **Step 2: Build the measurement form and page**

`measurement-fields-form.tsx` is a client component:

- `initialFields: string[]`, state is a newline-joined string.
- Save calls `apiSend<MeasurementFieldsResponse>("/trainer-content/measurements", { method: "PATCH", csrfToken, body: { fields: text.split("\n").map((v) => v.trim()).filter(Boolean) } })`.
- Disable the textarea and hide the save button when `!can(user, "trainer-content:write")`.
- Show `toast.success("Measurement fields saved")` and `toast.error(error.message)`.
- Page fetches `/trainer-content/measurements` with `apiGetServer` and renders the form in a `Card`.

- [ ] **Step 3: Build the member card**

`trainer-content-card.tsx` is a client component:

- Props: `{ memberId: number; initialData: MemberTrainerContentResponse }`.
- `useQuery({ queryKey: ["member-trainer-content", memberId], queryFn: () => apiGet<MemberTrainerContentResponse>(`/members/${memberId}/trainer-content`), initialData })`.
- Two sections, Workouts and Diets. Each lists `plan_name`, the days/meals joined with `, `, and a remove button when `can(user, "trainer-content:write")`.
- Assign controls per section: a `Select` of active plans and an `Assign` button. Post `{ kind, planId: Number(selected) }`. Disable when there are no plans or no write permission.
- If a section has no plans, show a link to `/trainer-content/workouts` or `/trainer-content/diets` saying "No plans yet."
- On success, invalidate `["member-trainer-content", memberId]`, clear the selection, and toast.
- Use the existing `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `Button`, `Select` components.

- [ ] **Step 4: Add the card to member detail**

In `frontend/src/app/(app)/members/[id]/page.tsx`:

- Import `TrainerContentCard` and `MemberTrainerContentResponse`.
- Add `trainerContent` to the `Promise.all` as `apiGetServer<MemberTrainerContentResponse>(`/members/${id}/trainer-content`)`.
- Render `<TrainerContentCard memberId={member.id} initialData={trainerContent} />` after the three-card contact grid and before `BillingPanel`.

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck` → PASS.
Run: `npm --prefix frontend run lint` → PASS.
Run: `npm --prefix frontend run build -- --webpack` → PASS, with `/trainer-content/measurements` in the route list.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/types.ts "frontend/src/app/(app)/members/[id]/page.tsx" "frontend/src/app/(app)/trainer-content/measurements" frontend/src/components/trainer-content frontend/src/components/members/trainer-content-card.tsx
git commit -m "feat(web): add measurement settings and member plan assignment"
```

---

### Task 7: Slice exit verification and evidence

**Files:**
- Create: `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`

**Interfaces:**
- Consumes: all slice 1 code.
- Produces: a recorded exit result for the slice; later slices append their own sections to the same evidence file.

- [ ] **Step 1: Run the full API and legacy suites**

Run: `npm --prefix api test`
Expected: PASS, all specs; record the exact test file and test counts.

Run: `npm test`
Expected: PASS, 23 legacy tests.

- [ ] **Step 2: Run the frontend checks**

Run: `npm --prefix frontend run typecheck` → PASS.
Run: `npm --prefix frontend run lint` → PASS.
Run: `npm --prefix frontend run build -- --webpack` → PASS.

- [ ] **Step 3: Run the browser walkthrough**

Build and start the API (`npm --prefix api run build`, then `npm --prefix api start`) and the frontend (`npm --prefix frontend start -- -p 3101`). Use the dev accounts:

| Account | Check |
|---|---|
| `admin@ydl.local` | Open each of the six trainer content routes; create a workout and diet; assign both to a member; save measurement fields; member card shows both plans. |
| `narayan@ydl.local` (trainer) | Trainer content routes load; an assigned member shows the card and can be assigned a plan; a non-assigned member route returns 404. |
| `sonam@ydl.local` (front desk) | Direct `/trainer-content/workouts` returns 403 Access denied; the nav group is hidden; member detail shows the card read-only. |
| Unauthenticated | `/trainer-content/workouts` redirects to `/login`. |

Also confirm the Next server log has no `ApiError` lines.

- [ ] **Step 4: Write the evidence**

Create `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md` with:

- Slice 1 scope shipped.
- Files added/modified.
- API suite counts, legacy suite counts, frontend typecheck/lint/build results.
- Browser walkthrough table with actual results.
- Notes: no schema migration, no new dependency, front desk sees the member card read-only while list endpoints return 403.
- Do not mention production or staging.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/plans/2026-11-11-phase-3b-evidence.md
git commit -m "docs: record the Phase 3b trainer content exit"
```

---

## Self-Review

- Spec coverage: workout/diet/exercise libraries, recipes/diet items, measurement fields, member assignment, permissions, branch scope, audits, and exit checks each have a task.
- Type consistency: request bodies use camelCase; responses use snake_case. `planId` is used in requests and `plan_id` in responses. Assignment kinds are `"workout"` and `"diet"` everywhere.
- No schema migration and no new dependency is introduced.
- The `toggle` endpoints are included for design parity; the UI edits `active` through `PATCH`, matching the facility screens.

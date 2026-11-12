# Multi-branch Implementation Plan (Phase 3b, Slice 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship branch CRUD, per-request active-branch selection, accessible-branch listing in the session, owner-managed staff branch links, a branch switcher, and the `/branches` admin screen.

**Architecture:** The active branch travels on every request as `x-branch-id`. `SessionGuard` validates it against the user's owner/admin role or `user_branches` links and stamps `user.activeBranchId`; `resolveBranchId` prefers that value and falls back to the home branch. A new NestJS `branches` module owns list/create/update. The Next.js client stores the selected branch in a non-httpOnly `ydl_branch` cookie and attaches it to client-side and server-side API calls.

**Tech Stack:** NestJS, Prisma/Postgres, Zod, Vitest/Supertest, Next.js App Router, React Query, Tailwind/shadcn components.

**Spec:** `docs/superpowers/specs/2026-11-11-phase-3b-remaining-modules-design.md` (§ Slice 4 — Multi-branch)

## Global Constraints

- No database schema changes and no new runtime dependencies. `branches` and `user_branches` already exist.
- Responses use snake_case keys; request bodies use camelCase, matching `payroll` and `expenses`.
- Strict Zod schemas; reject unknown keys. Validation errors use the shared `ZodValidationPipe` and produce `VALIDATION_FAILED`.
- Every write audits with `writeAudit` inside the same transaction.
- Branch scope always comes from `resolveBranchId(user)`. Never trust a branch id from a body. Rows with `branch_id = null` remain invisible.
- The selected branch is never stored in the session row. It travels in `x-branch-id` on every request.
- No branch delete endpoint; financial and member rows hang off it.
- Branch codes are unique and normalized to upper case before saving.
- A user always keeps their home branch in `user_branches`; the home branch is never dropped by a staff edit.
- Frontend verification is typecheck, lint, and production build (`-- --webpack`). There is no frontend test framework.
- Do not claim production or staging deployment; this slice only runs locally.

## Review Focus

- `x-branch-id` naming a non-linked or nonexistent branch returns `403 BRANCH_FORBIDDEN` on data routes, while `/auth/me` falls back to the home branch so a stale cookie cannot brick the shell. Task 1.
- No header keeps the home branch exactly as before; every existing single-branch test must stay green. Task 1 and the full suite in Task 7.
- A staff update that supplies `branchIds` always re-adds the home branch, and a non-owner supplying `branchIds` gets `403 PERMISSION_DENIED`. Task 3.
- Branch create/update validates code uniqueness case-insensitively and exposes no delete route. Task 2.
- Branch Analysis stays cross-branch for owner/manager; every other report follows the active branch. Tasks 1 and 7.

---

### Task 1: Active branch selection

**Files:**
- Modify: `api/src/auth/auth.types.ts`
- Modify: `api/src/auth/branch-scope.ts`
- Modify: `api/src/auth/auth.service.ts`
- Modify: `api/src/auth/session.guard.ts`
- Modify: `api/src/auth/auth.controller.ts`
- Test: `api/test/branches.e2e-spec.ts` (create)

**Interfaces:**
- Consumes: `SessionUser`, `ApiError`, `PrismaService`, existing `resolveBranchId` callers.
- Produces:
  - `SessionUser.activeBranchId?: number`
  - `canAccessBranch(user: SessionUser, branchId: number): boolean`
  - `accessibleBranchIds(user: SessionUser): number[]` — home branch first, then `user_branches`, de-duplicated.
  - `AuthService.applyActiveBranch(user: SessionUser, header?: string): Promise<SessionUser>`
  - `AuthService.accessibleBranches(user: SessionUser): Promise<Array<{ id: number; name: string; code: string }>>`
  - `GET /api/v1/auth/me` response adds `branches: Array<{ id; name; code }>` and `user.branch_id` is the active branch.

- [ ] **Step 1: Write the failing tests**

Create `api/test/branches.e2e-spec.ts` with this setup and three cases:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("multi-branch", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let ownerUser: { id: number };
  let managerUser: { id: number };
  let deskUser: { id: number };
  let owner: Agent;
  let ownerCsrf: string;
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
    ownerUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    managerUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    deskUser = await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", phone: "9000000001" }
    });
    await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", phone: "9000000002" }
    });
    const day = new Date(`${todayISO()}T00:00:00.000Z`);
    await ctx.prisma.expense.create({
      data: { branchId: branchA.id, category: "Rent", amountPaise: 10000, date: day }
    });
    await ctx.prisma.expense.create({
      data: { branchId: branchB.id, category: "Power", amountPaise: 5000, date: day }
    });
    ({ agent: owner, csrfToken: ownerCsrf } = await loginAgent(app, "owner@example.com"));
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk } = await loginAgent(app, "desk@example.com"));
  });

  it("returns accessible branches and the selected branch", async () => {
    await ctx.prisma.userBranch.create({
      data: { userId: managerUser.id, branchId: branchB.id }
    });

    const selected = await manager
      .get("/api/v1/auth/me")
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(selected.body.user.branch_id).toBe(branchB.id);
    expect(selected.body.branch.id).toBe(branchB.id);
    expect(selected.body.branches.map((branch: { id: number }) => branch.id)).toEqual([
      branchA.id,
      branchB.id
    ]);

    const home = await manager.get("/api/v1/auth/me").expect(200);
    expect(home.body.user.branch_id).toBe(branchA.id);
    expect(home.body.branch.id).toBe(branchA.id);

    const ownerMe = await owner.get("/api/v1/auth/me").expect(200);
    expect(ownerMe.body.branches.map((branch: { id: number }) => branch.id)).toEqual([
      branchA.id,
      branchB.id
    ]);
  });

  it("scopes reports to the active branch except Branch Analysis", async () => {
    await ctx.prisma.userBranch.create({
      data: { userId: managerUser.id, branchId: branchB.id }
    });
    const day = todayISO();

    const scoped = await manager
      .get("/api/v1/reports/gym-expense-analysis")
      .query({ from: day, to: day })
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(scoped.body.rows.map((row: { category: string }) => row.category)).toEqual(["Power"]);

    const crossBranch = await manager
      .get("/api/v1/reports/multi-branch-analysis")
      .query({ from: day, to: day })
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(crossBranch.body.rows.map((row: { name: string }) => row.name)).toEqual([
      "Branch A",
      "Branch B"
    ]);
  });

  it("rejects a branch the user cannot access and me falls back home", async () => {
    const denied = await desk
      .get("/api/v1/members")
      .set("x-branch-id", String(branchB.id))
      .expect(403);
    expect(denied.body.error.code).toBe("BRANCH_FORBIDDEN");

    const me = await desk
      .get("/api/v1/auth/me")
      .set("x-branch-id", String(branchB.id))
      .expect(200);
    expect(me.body.user.branch_id).toBe(branchA.id);
    expect(me.body.branch.id).toBe(branchA.id);
    expect(me.body.branches.map((branch: { id: number }) => branch.id)).toEqual([branchA.id]);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts`

Expected: FAIL — `branches` is not in the `/auth/me` body, and `x-branch-id` is ignored (`branch_id` stays `branchA.id`).

- [ ] **Step 3: Add `activeBranchId` and branch access helpers**

In `api/src/auth/auth.types.ts`:

```ts
export type SessionUser = User & { branchIds: number[]; activeBranchId?: number };
```

In `api/src/auth/branch-scope.ts`, add:

```ts
export function accessibleBranchIds(user: SessionUser): number[] {
  return [...new Set([...(user.branchId != null ? [user.branchId] : []), ...user.branchIds])];
}

export function canAccessBranch(user: SessionUser, branchId: number): boolean {
  if (user.role === "owner" || user.role === "admin") return true;
  return accessibleBranchIds(user).includes(branchId);
}
```

Change `resolveBranchId` so the active branch is used before the home branch, and the home branch is always allowed:

```ts
const branchId = requestedBranchId ?? user.activeBranchId ?? user.branchId;
// ...
if (branchId === user.branchId || user.branchIds.includes(branchId)) return branchId;
```

- [ ] **Step 4: Validate the header centrally in `SessionGuard`**

In `api/src/auth/auth.service.ts`, add:

```ts
async applyActiveBranch(user: SessionUser, header?: string): Promise<SessionUser> {
  if (header == null || header === "") return user;
  const branchId = Number(header);
  if (!Number.isInteger(branchId) || branchId <= 0 || !canAccessBranch(user, branchId)) {
    throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
  }
  const branch = await this.prisma.branch.findUnique({
    where: { id: branchId },
    select: { id: true }
  });
  if (!branch) throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
  return { ...user, activeBranchId: branchId };
}

async accessibleBranches(user: SessionUser) {
  const where =
    user.role === "owner" || user.role === "admin"
      ? {}
      : { id: { in: accessibleBranchIds(user) } };
  return this.prisma.branch.findMany({
    where,
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true }
  });
}
```

Import `accessibleBranchIds` and `canAccessBranch` from `./branch-scope.js`. In `api/src/auth/session.guard.ts`, replace `req.user = loaded.user` with:

```ts
req.user = await this.auth.applyActiveBranch(loaded.user, req.header("x-branch-id"));
```

In `api/src/auth/auth.service.ts`, change `findBranch` to read `user?.activeBranchId ?? user?.branchId`, and change `toPublicUser` to return `branch_id: user.activeBranchId ?? user.branchId ?? branchId` (keep the `branchId` parameter as the final fallback so the login call still compiles and behaves the same).

- [ ] **Step 5: Add branches to `GET /auth/me` with home fallback**

In `api/src/auth/auth.controller.ts` `me()`, after the anonymous-session block:

```ts
if (loaded.user) {
  try {
    loaded.user = await this.auth.applyActiveBranch(loaded.user, req.header("x-branch-id"));
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "BRANCH_FORBIDDEN") throw error;
  }
}
const branch = await this.auth.findBranch(loaded.user);
const branches = loaded.user ? await this.auth.accessibleBranches(loaded.user) : [];
return {
  user: loaded.user ? this.auth.toPublicUser(loaded.user, branch.id) : null,
  branch,
  branches,
  csrfToken: loaded.session.csrfToken
};
```

Import `ApiError` from `../common/api-error.js`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts`

Expected: PASS (3 cases).

- [ ] **Step 7: Commit**

```bash
git add api/src/auth api/test/branches.e2e-spec.ts
git commit -m "feat(auth): resolve the active branch from x-branch-id"
```

---

### Task 2: Branches API and permissions

**Files:**
- Create: `api/src/branches/branches.schemas.ts`
- Create: `api/src/branches/branches.serializer.ts`
- Create: `api/src/branches/branches.service.ts`
- Create: `api/src/branches/branches.controller.ts`
- Create: `api/src/branches/branches.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/auth/permissions.ts` — manager default adds `branches:read`.
- Modify: `api/src/staff/staff.schemas.ts` — add `branches:read`, `branches:write` to `GRANTABLE_PERMISSIONS`.
- Modify: `api/test/permissions.spec.ts`
- Test: `api/test/branches.e2e-spec.ts` (append)

**Interfaces:**
- Consumes: `SessionGuard`, `PermissionGuard`, `CsrfGuard`, `RequirePermission`, `resolveBranchId`-adjacent helpers, `writeAudit`, `ZodValidationPipe`, `ApiError`.
- Produces:
  - `createBranchSchema`, `updateBranchSchema`, `CreateBranchInput`, `UpdateBranchInput`.
  - `serializeBranch(row)` returning `{ id, name, code, address1, address2, city, state, country, pincode, phone, email, logo, currency, timezone, created_at }`.
  - `BranchesService.list(user)`, `.create(user, input)`, `.update(user, id, input)`.
  - Routes: `GET /api/v1/branches` → `{ rows }`; `POST /api/v1/branches` → `201 { branch }`; `PATCH /api/v1/branches/:id` → `200 { branch }`. No delete route.
- Permission behavior: `branches:read` is management and owner by default; `branches:write` is owner by default and grantable.

- [ ] **Step 1: Write the failing tests**

Append to `api/test/branches.e2e-spec.ts`:

```ts
it("lists accessible branches and lets an owner create one", async () => {
  const ownerRows = await owner.get("/api/v1/branches").expect(200);
  expect(ownerRows.body.rows.map((branch: { name: string }) => branch.name)).toEqual([
    "Branch A",
    "Branch B"
  ]);

  const managerRows = await manager.get("/api/v1/branches").expect(200);
  expect(managerRows.body.rows.map((branch: { id: number }) => branch.id)).toEqual([branchA.id]);

  await desk.get("/api/v1/branches").expect(403);

  const created = await owner
    .post("/api/v1/branches")
    .set("x-csrf-token", ownerCsrf)
    .send({ name: "Branch C", code: "branch-c", city: "Pune", currency: "INR" })
    .expect(201);
  expect(created.body.branch).toMatchObject({
    name: "Branch C",
    code: "BRANCH-C",
    city: "Pune",
    currency: "INR",
    country: "India",
    created_at: expect.any(String)
  });

  const audit = await ctx.prisma.auditLog.findFirstOrThrow({
    where: { action: "branch.create", entity: "branch", entityId: created.body.branch.id }
  });
  expect(audit.userId).toBe(ownerUser.id);
  expect(audit.branchId).toBe(created.body.branch.id);
});

it("updates branches, rejects duplicate codes, and exposes no delete", async () => {
  const updated = await owner
    .patch(`/api/v1/branches/${branchB.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ name: "Branch B Updated", phone: "020-1234" })
    .expect(200);
  expect(updated.body.branch).toMatchObject({
    id: branchB.id,
    name: "Branch B Updated",
    phone: "020-1234"
  });

  const collision = await owner
    .patch(`/api/v1/branches/${branchB.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ code: "branch-a" })
    .expect(400);
  expect(collision.body.error.fields.code).toBeTruthy();

  await owner
    .patch("/api/v1/branches/999999")
    .set("x-csrf-token", ownerCsrf)
    .send({ name: "Missing" })
    .expect(404);

  await manager
    .patch(`/api/v1/branches/${branchA.id}`)
    .set("x-csrf-token", managerCsrf)
    .send({ name: "Nope" })
    .expect(403);

  await owner
    .post("/api/v1/branches")
    .set("x-csrf-token", ownerCsrf)
    .send({ name: "Dup", code: "BRANCH-A" })
    .expect(400);

  await owner.delete(`/api/v1/branches/${branchA.id}`).expect(404);
});
```

Add to `api/test/permissions.spec.ts`:

```ts
it("lets managers read branches but not write them", () => {
  const manager = { role: "manager", permissionsJson: {} } as SessionUser;
  const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
  expect(can(manager, "branches:read")).toBe(true);
  expect(can(manager, "branches:write")).toBe(false);
  expect(can(desk, "branches:read")).toBe(false);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts test/permissions.spec.ts`

Expected: FAIL — `/branches` returns 404 and managers lack `branches:read`.

- [ ] **Step 3: Add the branch schemas and serializer**

In `api/src/branches/branches.serializer.ts`, add `serializeBranch(row: Branch)` returning the interface keys above with `created_at: row.createdAt.toISOString()`.

In `api/src/branches/branches.schemas.ts`, import `CURRENCIES` from `../settings/settings.schemas.js` and define:

```ts
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const branchFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{2,20}$/, "Use 2–20 letters, digits or hyphens")
    .transform((value) => value.toUpperCase()),
  address1: optionalText(160),
  address2: optionalText(160),
  city: optionalText(80),
  state: optionalText(80),
  country: optionalText(80),
  pincode: optionalText(10),
  phone: optionalText(20),
  email: z.union([z.literal(""), z.null(), z.string().trim().email().max(160)]).optional(),
  logo: z.union([z.literal(""), z.null(), z.string().trim().url().max(500)]).optional(),
  currency: z.enum(CURRENCIES).optional(),
  timezone: z.string().trim().min(1).max(64).optional()
};

export const createBranchSchema = z.object(branchFields).strict();
export const updateBranchSchema = z
  .object(branchFields)
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");
```

Export inferred types. `createBranchSchema` requires only `name` and `code`; `country`, `currency` and `timezone` fall back to the Prisma defaults when omitted.

- [ ] **Step 4: Implement the service and controller**

`api/src/branches/branches.service.ts`:

```ts
@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser) {
    const where =
      user.role === "owner" || user.role === "admin"
        ? {}
        : { id: { in: accessibleBranchIds(user) } };
    const rows = await this.prisma.branch.findMany({ where, orderBy: { name: "asc" } });
    return { rows: rows.map(serializeBranch) };
  }

  async create(user: SessionUser, input: CreateBranchInput) { /* uniqueness check, create + audit */ }

  async update(user: SessionUser, id: number, input: UpdateBranchInput) { /* 404, uniqueness, update + audit */ }
}
```

Rules:
- Duplicate code: `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { code: "Code is already used by another branch" })`.
- Missing branch on update: `new ApiError(404, "NOT_FOUND", "Branch not found.")`.
- Empty optional strings become `null` for nullable text fields.
- On create, include only the supplied keys in the Prisma `data` so omitted `country`, `currency` and `timezone` keep their Prisma defaults; on update, only the supplied keys are written.
- Create audit: `action: "branch.create"`, `branchId: row.id`, `entity: "branch"`, `entityId: row.id`, `details: { name, code }`.
- Update audit: `action: "branch.update"`, `branchId: id`, `entity: "branch"`, `entityId: id`, `details: { fields: Object.keys(input) }`.
- Both writes use `this.prisma.$transaction`.

`api/src/branches/branches.controller.ts`:

```ts
@Controller("branches")
@UseGuards(SessionGuard, PermissionGuard)
export class BranchesController {
  @Get()
  @RequirePermission("branches:read")
  list(@Req() req: SessionRequest) { return this.branches.list(req.user!); }

  @Post()
  @RequirePermission("branches:write")
  @UseGuards(CsrfGuard)
  create(@Req() req: SessionRequest, @Body(new ZodValidationPipe(createBranchSchema)) body: CreateBranchInput) {
    return this.branches.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("branches:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateBranchSchema)) body: UpdateBranchInput
  ) {
    return this.branches.update(req.user!, id, body);
  }
}
```

Create `BranchesModule` importing `AuthModule` and register it in `api/src/app.module.ts`.

- [ ] **Step 5: Add the permissions**

In `api/src/auth/permissions.ts`, add `"branches:read"` to the `manager` defaults. In `api/src/staff/staff.schemas.ts`, add both `"branches:read"` and `"branches:write"` to `GRANTABLE_PERMISSIONS`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts test/permissions.spec.ts`

Expected: PASS (5 multi-branch cases + the new permission case).

- [ ] **Step 7: Commit**

```bash
git add api/src/branches api/src/app.module.ts api/src/auth/permissions.ts api/src/staff/staff.schemas.ts api/test/branches.e2e-spec.ts api/test/permissions.spec.ts
git commit -m "feat(branches): add branch list, create and update API"
```

---

### Task 3: Owner-managed staff branch links

**Files:**
- Modify: `api/src/staff/staff.schemas.ts`
- Modify: `api/src/staff/staff.serializer.ts`
- Modify: `api/src/staff/staff.service.ts`
- Test: `api/test/branches.e2e-spec.ts` (append)

**Interfaces:**
- Consumes: `SessionUser`, `resolveBranchId`, `writeAudit`, `PrismaService`.
- Produces:
  - `createStaffSchema` and `updateStaffSchema` accept `branchIds?: number[]`.
  - `serializeStaff(row)` adds `branch_ids: number[]` (home branch included, ascending).
  - `StaffService` validates branch ids and replaces `user_branches` links when `branchIds` is supplied.
  - Non-owner requests that include `branchIds` fail with `403 PERMISSION_DENIED`.

- [ ] **Step 1: Write the failing tests**

Append to `api/test/branches.e2e-spec.ts`:

```ts
it("lets an owner manage staff branch links while keeping the home branch", async () => {
  const created = await owner
    .post("/api/v1/staff")
    .set("x-csrf-token", ownerCsrf)
    .send({
      name: "Multi Desk",
      email: "multi.desk@example.com",
      password: "secret123",
      role: "front_desk",
      branchIds: [branchA.id, branchB.id]
    })
    .expect(201);
  expect(created.body.staff.branch_ids).toEqual([branchA.id, branchB.id]);

  const links = await ctx.prisma.userBranch.findMany({
    where: { userId: created.body.staff.id }
  });
  expect(links.map((link) => link.branchId).sort()).toEqual([branchA.id, branchB.id].sort());

  const denied = await manager
    .patch(`/api/v1/staff/${deskUser.id}`)
    .set("x-csrf-token", managerCsrf)
    .send({ branchIds: [branchB.id] })
    .expect(403);
  expect(denied.body.error.code).toBe("PERMISSION_DENIED");

  const updated = await owner
    .patch(`/api/v1/staff/${managerUser.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ branchIds: [branchB.id] })
    .expect(200);
  expect(updated.body.staff.branch_ids).toEqual([branchA.id, branchB.id]);

  const reset = await owner
    .patch(`/api/v1/staff/${managerUser.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ branchIds: [] })
    .expect(200);
  expect(reset.body.staff.branch_ids).toEqual([branchA.id]);

  const invalid = await owner
    .patch(`/api/v1/staff/${managerUser.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ branchIds: [999999] })
    .expect(400);
  expect(invalid.body.error.fields.branchIds).toBeTruthy();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts`

Expected: FAIL — `branchIds` is rejected by the strict schema or ignored, and `branch_ids` is missing.

- [ ] **Step 3: Add the schema field and serializer output**

In `api/src/staff/staff.schemas.ts`, add to the shared staff fields:

```ts
branchIds: z.array(id).max(50).optional()
```

In `api/src/staff/staff.serializer.ts`, add to `staffInclude()`:

```ts
userBranches: { select: { branchId: true } }
```

In `serializeStaff`, add:

```ts
branch_ids: [...new Set([
  ...(user.branchId != null ? [user.branchId] : []),
  ...user.userBranches.map((link) => link.branchId)
])].sort((a, b) => a - b)
```

- [ ] **Step 4: Validate and persist the links**

In `api/src/staff/staff.service.ts`:

```ts
private async staffBranchIds(
  user: SessionUser,
  homeBranchId: number,
  requested?: number[]
): Promise<number[] | undefined> {
  if (requested === undefined) return undefined;
  if (user.role !== "owner") {
    throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
  }
  const ids = [...new Set([homeBranchId, ...requested])];
  const found = await this.prisma.branch.findMany({
    where: { id: { in: ids } },
    select: { id: true }
  });
  if (found.length !== ids.length) {
    throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
      branchIds: "Choose existing branches"
    });
  }
  return ids.sort((a, b) => a - b);
}
```

In `create`, destructure `branchIds` out of the input, resolve `const links = await this.staffBranchIds(user, branchId, branchIds) ?? [branchId]`, and inside the transaction replace `tx.userBranch.create({ data: { userId, branchId } })` with:

```ts
await tx.userBranch.createMany({
  data: links.map((linkBranchId) => ({ userId: row.id, branchId: linkBranchId }))
});
```

Include `branchIds: links` in the audit details.

In `update`, destructure `branchIds` out of `input`. Before the transaction, resolve:

```ts
const links = await this.staffBranchIds(user, existing.branchId ?? branchId, branchIds);
```

Inside the transaction, after `tx.user.update`, when `links` is defined:

```ts
await tx.userBranch.deleteMany({ where: { userId: row.id } });
await tx.userBranch.createMany({
  data: links.map((linkBranchId) => ({ userId: row.id, branchId: linkBranchId }))
});
```

Do not pass `branchIds` into `normalize(rest)` or the Prisma user update/create data. Keep the existing audit and include the resolved links only when supplied.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts test/staff.e2e-spec.ts`

Expected: PASS (6 multi-branch cases and the existing staff suite, which must accept the extra `branch_ids` key in `toMatchObject` assertions).

- [ ] **Step 6: Commit**

```bash
git add api/src/staff api/test/branches.e2e-spec.ts
git commit -m "feat(staff): let owners assign allowed branches"
```

---

### Task 4: Frontend branch cookie, session type, and switcher

**Files:**
- Create: `frontend/src/lib/branch-cookie.ts`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/lib/api-server.ts`
- Modify: `frontend/src/components/session-provider.tsx`
- Modify: `frontend/src/app/(app)/layout.tsx`
- Modify: `frontend/src/components/app-shell.tsx`
- Modify: `frontend/src/components/login-form.tsx`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Consumes: `MeResponse.branches`, `User.branch_id`, `Branch`.
- Produces:
  - `BRANCH_COOKIE = "ydl_branch"`; `readBranchCookie(): number | null`; `writeBranchCookie(id: number)`; `clearBranchCookie()`.
  - `apiGet`, `apiSend`, `apiUpload`, `apiDownload` attach `x-branch-id` when the cookie is set.
  - `apiGetServer` forwards the same cookie value as `x-branch-id`.
  - `SessionProvider` value adds `branches: Branch[]`.
  - `BranchSwitcher` renders in the app shell when there is more than one accessible branch and refreshes the app on change.
  - The `Branches` nav item requires `branches:read`.

- [ ] **Step 1: Add the cookie helpers and types**

Create `frontend/src/lib/branch-cookie.ts`:

```ts
export const BRANCH_COOKIE = "ydl_branch";

export function readBranchCookie(): number | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)ydl_branch=(\d+)/);
  return match ? Number(match[1]) : null;
}

export function writeBranchCookie(branchId: number) {
  document.cookie = `${BRANCH_COOKIE}=${branchId}; path=/; max-age=31536000; samesite=lax`;
}

export function clearBranchCookie() {
  document.cookie = `${BRANCH_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
```

In `frontend/src/lib/types.ts`, extend `Branch` with the fields the API returns:

```ts
country?: string | null;
logo?: string | null;
currency?: string;
timezone?: string;
created_at?: string;
```

and add `branches: Branch[]` to `MeResponse`.

- [ ] **Step 2: Attach the header on both API paths**

In `frontend/src/lib/api.ts`, import `readBranchCookie` and add:

```ts
function branchHeaders(): Record<string, string> {
  const branchId = readBranchCookie();
  return branchId == null ? {} : { "x-branch-id": String(branchId) };
}
```

Spread `...branchHeaders()` into the headers of `apiGet`, `apiSend`, `apiUpload` and `apiDownload`.

In `frontend/src/lib/api-server.ts`, import `BRANCH_COOKIE` and change `apiGetServer`:

```ts
const store = await cookies();
const cookie = store.toString();
const branchId = store.get(BRANCH_COOKIE)?.value;
response = await fetch(`${apiOrigin}/api/v1${path}`, {
  headers: {
    accept: "application/json",
    ...(cookie ? { cookie } : {}),
    ...(branchId && /^\d+$/.test(branchId) ? { "x-branch-id": branchId } : {})
  },
  cache: "no-store"
});
```

- [ ] **Step 3: Pass branches through the session**

In `frontend/src/components/session-provider.tsx`, add `branches: Branch[]` to `SessionValue` and to the provider props, and include it in the context value.

In `frontend/src/app/(app)/layout.tsx`, pass `branches={me.branches}`.

- [ ] **Step 4: Render the branch switcher and repair a stale cookie**

In `frontend/src/components/app-shell.tsx`:

```tsx
function BranchSwitcher() {
  const { user, branches } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const stored = readBranchCookie();
    if (stored != null && !branches.some((branch) => branch.id === stored)) {
      writeBranchCookie(user.branch_id);
      router.refresh();
    }
  }, [branches, user.branch_id, router]);

  if (branches.length < 2) return null;

  return (
    <div className="mb-4 space-y-1.5">
      <label
        htmlFor="activeBranch"
        className="text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40"
      >
        Branch
      </label>
      <Select
        value={String(user.branch_id)}
        onValueChange={(value) => {
          writeBranchCookie(Number(value));
          queryClient.clear();
          router.refresh();
        }}
      >
        <SelectTrigger id="activeBranch" className="w-full" aria-label="Active branch">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {branches.map((branch) => (
            <SelectItem key={branch.id} value={String(branch.id)}>
              {branch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
```

Import the `Select` primitives and `useEffect`; import `readBranchCookie`, `writeBranchCookie` and `clearBranchCookie` from `@/lib/branch-cookie`. Render `<BranchSwitcher />` at the top of `UserBlock` inside its bordered container, above the user row.

In `frontend/src/components/login-form.tsx`, call `clearBranchCookie()` in the login `onSuccess` before `router.replace("/dashboard")`. In `app-shell.tsx`'s logout `mutationFn`, call `clearBranchCookie()` before `apiSend("/auth/logout")`; this keeps the logout request itself from being rejected by a stale branch. Keep the existing `onSuccess` cleanup and navigation. This also stops a branch cookie leaking across accounts.

In `frontend/src/lib/navigation.ts`, add `permission: "branches:read"` to the `Branches` item.

- [ ] **Step 5: Verify the frontend compiles**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: both pass. A runtime-only branch-change check follows in Task 7's browser walkthrough.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib frontend/src/components/session-provider.tsx "frontend/src/app/(app)/layout.tsx" frontend/src/components/app-shell.tsx frontend/src/components/login-form.tsx
git commit -m "feat(web): send the active branch on every API call"
```

---

### Task 5: Branches admin screen

**Files:**
- Create: `frontend/src/app/(app)/branches/page.tsx`
- Create: `frontend/src/components/branches/branches-table.tsx`
- Modify: `frontend/src/lib/types.ts` — add `BranchListResponse` and `BranchResponse`.

**Interfaces:**
- Consumes: `GET/POST/PATCH /branches`, `apiGet`, `apiSend`, `useSession`, `can`.
- Produces: `/branches` list with create/edit dialogs; write controls render only with `branches:write`.

- [ ] **Step 1: Add the response types**

In `frontend/src/lib/types.ts`:

```ts
export interface BranchListResponse {
  rows: Branch[];
}

export interface BranchResponse {
  branch: Branch;
}
```

- [ ] **Step 2: Build the page and table**

`frontend/src/app/(app)/branches/page.tsx`:

```tsx
import { BranchesTable } from "@/components/branches/branches-table";
import { apiGetServer } from "@/lib/api-server";
import type { BranchListResponse } from "@/lib/types";

export default async function BranchesPage() {
  const data = await apiGetServer<BranchListResponse>("/branches");
  return <BranchesTable initialData={data} />;
}
```

`frontend/src/components/branches/branches-table.tsx` is a client component that:
- Reads `{ user, csrfToken }` from `useSession()` and computes `canWrite = can(user, "branches:write")` (import `can` from `@/lib/permissions`).
- Uses `useQuery({ queryKey: ["branches"], queryFn: () => apiGet<BranchListResponse>("/branches"), initialData })`.
- Shows a card/table with columns Branch (name and city), Code, Phone, Currency, and an edit action. Edit buttons use accessible names: `aria-label={`Edit ${branch.name}`}`.
- Shows a `New branch` button only when `canWrite`.
- Opens a dialog with fields: Name, Code, Address line 1, Address line 2, City, State, Pincode, Phone, Email, Currency (`Select` over the same currencies as `branch-profile-form.tsx`), Timezone. Name and Code are required. Create starts from `{ name: "", code: "", address1: "", address2: "", city: "", state: "", pincode: "", phone: "", email: "", currency: "INR", timezone: "Asia/Kolkata" }`; edit starts from the selected row with nulls mapped to `""`.
- Submits `POST /branches` for create and `PATCH /branches/${id}` for edit with camelCase keys. On success: toast, `queryClient.invalidateQueries({ queryKey: ["branches"] })`, `router.refresh()`, close the dialog. On error: toast `apiErrorText(error)`.
- Shows an empty state when `rows.length === 0`.
- Does not render a delete action.

- [ ] **Step 3: Verify the screen builds**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: all pass and the build lists `/branches`.

- [ ] **Step 4: Commit**

```bash
git add "frontend/src/app/(app)/branches" frontend/src/components/branches frontend/src/lib/types.ts
git commit -m "feat(web): add the branches admin screen"
```

---

### Task 6: Staff allowed-branches multi-select

**Files:**
- Modify: `frontend/src/lib/types.ts` — add `branch_ids: number[]` to `StaffRow`.
- Modify: `frontend/src/components/staff/staff-form-dialog.tsx`

**Interfaces:**
- Consumes: `GET /branches`, `StaffRow.branch_ids`, `User.branch_id`, `User.role`.
- Produces: an owner-only "Allowed branches" checkbox list; create/update bodies include `branchIds` only for the owner; the home branch checkbox is checked and disabled.

- [ ] **Step 1: Add the staff type field**

In `frontend/src/lib/types.ts`, add `branch_ids: number[]` to `StaffRow`.

- [ ] **Step 2: Wire the form**

In `frontend/src/components/staff/staff-form-dialog.tsx`:
- Add `branchIds: number[]` to `FormState`.
- Change `initialState` to take the home branch:

```ts
function initialState(staff: StaffRow | undefined, homeBranchId: number): FormState {
  return {
    // ...every existing field in the current initialState body stays unchanged
    branchIds: [...new Set([homeBranchId, ...(staff?.branch_ids ?? [])])]
  };
}
```

- Read `user` as well as `csrfToken` from `useSession()`, then initialize with
  `useState<FormState>(() => initialState(staff, staff?.branch_id ?? user.branch_id))`.
- Import `useQuery` from `@tanstack/react-query`, `apiGet` from `@/lib/api`, and `BranchListResponse` from `@/lib/types`.
- Load branches for owners only:

```ts
const branchesQuery = useQuery({
  queryKey: ["branches"],
  queryFn: () => apiGet<BranchListResponse>("/branches"),
  enabled: user.role === "owner"
});
```

- Render the fieldset only for owners; while `branchesQuery.isLoading`, show a muted `Loading branches…` line, then a checkbox per branch:

```tsx
{user.role === "owner" && (
  <fieldset className="space-y-2">
    <legend className="text-sm font-medium">Allowed branches</legend>
    <p className="text-xs text-muted-foreground">
      The home branch is always included.
    </p>
    {branchesQuery.isLoading && (
      <p className="text-xs text-muted-foreground">Loading branches…</p>
    )}
    {branchesQuery.data?.rows.map((branch) => {
      const homeBranchId = staff?.branch_id ?? user.branch_id;
      const isHome = branch.id === homeBranchId;
      const checked = isHome || form.branchIds.includes(branch.id);
      return (
        <label key={branch.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={checked}
            disabled={isHome}
            onChange={(event) =>
              update(
                "branchIds",
                event.target.checked
                  ? [...form.branchIds, branch.id]
                  : form.branchIds.filter((id) => id !== branch.id)
              )
            }
          />
          {branch.name}
          {isHome && <span className="text-xs text-muted-foreground">(home)</span>}
        </label>
      );
    })}
  </fieldset>
)}
```

- Include `branchIds` in the request body only when `user.role === "owner"`; otherwise omit it so a manager's edit is not rejected.
- Ensure the initial `branchIds` includes the home branch even when editing a row whose server list is stale.

- [ ] **Step 3: Verify the form builds**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

Expected: both pass.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/components/staff/staff-form-dialog.tsx
git commit -m "feat(web): let owners choose a staff member's allowed branches"
```

---

### Task 7: Exit scenario, full verification, and evidence

**Files:**
- Modify: `api/test/branches.e2e-spec.ts` (append the exit case)
- Modify: `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`

**Interfaces:**
- Consumes: every route and UI delivered by Tasks 1–6.
- Produces: the Slice 4 exit evidence and the final suite results.

- [ ] **Step 1: Write the exit test**

Append to `api/test/branches.e2e-spec.ts`:

```ts
it("runs the multi-branch exit scenario", async () => {
  const created = await owner
    .post("/api/v1/branches")
    .set("x-csrf-token", ownerCsrf)
    .send({ name: "Branch C", code: "BRANCH-C" })
    .expect(201);
  const branchC = created.body.branch as { id: number };

  await owner
    .patch(`/api/v1/staff/${managerUser.id}`)
    .set("x-csrf-token", ownerCsrf)
    .send({ branchIds: [branchC.id] })
    .expect(200);

  const member = await manager
    .post("/api/v1/members")
    .set("x-csrf-token", managerCsrf)
    .set("x-branch-id", String(branchC.id))
    .send({ firstName: "Cara", phone: "9000000003" })
    .expect(201);
  expect(member.body.member.branch_id).toBe(branchC.id);

  const expense = await manager
    .post("/api/v1/expenses")
    .set("x-csrf-token", managerCsrf)
    .set("x-branch-id", String(branchC.id))
    .send({ category: "Power", amountPaise: 5000, date: todayISO() })
    .expect(201);
  expect(expense.body.branch_id).toBe(branchC.id);

  const membersC = await manager
    .get("/api/v1/members")
    .set("x-branch-id", String(branchC.id))
    .expect(200);
  expect(membersC.body.rows.map((row: { code: string }) => row.code)).toEqual([
    member.body.member.code
  ]);

  const membersA = await manager
    .get("/api/v1/members")
    .set("x-branch-id", String(branchA.id))
    .expect(200);
  expect(membersA.body.rows.map((row: { code: string }) => row.code)).toEqual(["A-1"]);

  const expensesC = await manager
    .get("/api/v1/expenses")
    .set("x-branch-id", String(branchC.id))
    .expect(200);
  expect(expensesC.body.rows.map((row: { category: string }) => row.category)).toEqual(["Power"]);

  const expensesA = await manager
    .get("/api/v1/expenses")
    .set("x-branch-id", String(branchA.id))
    .expect(200);
  expect(expensesA.body.rows.map((row: { category: string }) => row.category)).toEqual(["Rent"]);

  const deniedMembers = await desk
    .get("/api/v1/members")
    .set("x-branch-id", String(branchC.id))
    .expect(403);
  expect(deniedMembers.body.error.code).toBe("BRANCH_FORBIDDEN");
  await desk
    .get("/api/v1/expenses")
    .set("x-branch-id", String(branchC.id))
    .expect(403);

  const branchAnalysis = await owner
    .get("/api/v1/reports/multi-branch-analysis")
    .query({ from: todayISO(), to: todayISO() })
    .expect(200);
  expect(branchAnalysis.body.rows.map((row: { name: string }) => row.name)).toEqual([
    "Branch A",
    "Branch B",
    "Branch C"
  ]);
  expect(
    branchAnalysis.body.rows.find((row: { name: string }) => row.name === "Branch C").members
  ).toBe(1);

  const scopedReport = await manager
    .get("/api/v1/reports/gym-expense-analysis")
    .query({ from: todayISO(), to: todayISO() })
    .set("x-branch-id", String(branchC.id))
    .expect(200);
  expect(scopedReport.body.rows.map((row: { category: string }) => row.category)).toEqual([
    "Power"
  ]);
});
```

- [ ] **Step 2: Run the exit test**

Run: `npm --prefix api test -- --run test/branches.e2e-spec.ts`

Expected: PASS (7 multi-branch cases).

- [ ] **Step 3: Run the full verification**

Run:

```bash
npm --prefix api test && npm test && npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack
```

Expected: the full API suite passes (record the file and test counts), the legacy suite passes, and typecheck/lint/build pass with `/branches` in the route list.

- [ ] **Step 4: Start the local stack**

```bash
docker start phase-3b-community-wallet-postgres-1 phase-3b-community-wallet-redis-1
npm --prefix api run build
npm --prefix api start > /tmp/opencode/slice4-api.log 2>&1 &
npm --prefix frontend start -- -p 3101 > /tmp/opencode/slice4-web.log 2>&1 &
```

Wait until `http://localhost:3101/login` responds. Record the PIDs and stop both servers before finishing.

- [ ] **Step 5: Walk the routes in a browser**

Open `http://localhost:3101` and check:

| Account | Check |
|---|---|
| Unauthenticated | `/branches` redirects to `/login` |
| `admin@ydl.local` | `/branches` lists every branch; create `Branch B Walkthrough` with code `WALK-B`; edit its city; the branch switcher appears after a refresh |
| `admin@ydl.local` | switch to `Branch B Walkthrough`; create a member and an expense; switch back and confirm they are not visible in the original branch |
| `admin@ydl.local` | `/staff` → edit the manager, tick `Branch B Walkthrough`, save; the manager's allowed branches include both |
| `manager@ydl.local` | `/branches` lists only accessible branches, has no create/edit controls; the switcher lists both; switching scopes members and expenses |
| `sonam@ydl.local` (front desk) | `/branches` returns the 403 page; the Multi-branch nav group is absent |
| `narayan@ydl.local` (trainer) | `/branches` returns the 403 page; the Multi-branch nav group is absent |

- [ ] **Step 6: Record the evidence**

Append to `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`:

```markdown
## Slice 4: Multi-branch

Completed 2026-11-12.

### Scope shipped

- `GET/POST/PATCH /branches` with owner-default write access, case-folded unique codes, audits, and no delete route.
- `x-branch-id` active-branch selection validated against owner/admin or `user_branches`; `/auth/me` returns accessible branches and the active `branch_id`.
- Staff create/update `branchIds` for owners, with the home branch always retained.
- `/branches` list/create/edit screen and a branch switcher in the app shell.
- Branch Analysis stays cross-branch; every other report follows the active branch.

### Files added

- `api/src/branches/*`
- `api/test/branches.e2e-spec.ts`
- `frontend/src/lib/branch-cookie.ts`
- `frontend/src/app/(app)/branches/page.tsx`
- `frontend/src/components/branches/*`

### Files modified

- `api/src/auth/*` — active branch resolution and `/auth/me`.
- `api/src/staff/*` — branch ids.
- `api/src/auth/permissions.ts`, `api/src/staff/staff.schemas.ts` — permissions.
- `frontend/src/lib/api.ts`, `api-server.ts`, `types.ts`, `navigation.ts`.
- `frontend/src/components/app-shell.tsx`, `session-provider.tsx`, `login-form.tsx`.
- `frontend/src/app/(app)/layout.tsx`, `frontend/src/components/staff/staff-form-dialog.tsx`.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | FILL: test files and test counts |
| Legacy | `npm test` | FILL |
| Frontend types | `npm --prefix frontend run typecheck` | FILL |
| Frontend lint | `npm --prefix frontend run lint` | FILL |
| Frontend build | `npm --prefix frontend run build -- --webpack` | FILL; `/branches` emitted |

### Browser walkthrough

FILL the table from Step 5 with PASS/FAIL per row.

### Notes

- No schema migration was written or run.
- No dependency was added.
- The selected branch is sent per request and is never stored in the session row.
- A stale or inaccessible branch cookie is ignored by `/auth/me` and repaired by the shell.
```

- [ ] **Step 7: Commit**

```bash
git add api/test/branches.e2e-spec.ts docs/superpowers/plans/2026-11-11-phase-3b-evidence.md
git commit -m "test(branches): record the multi-branch exit"
```

---

## Self-Review

- Spec coverage: branch CRUD, owner-only-by-default writes, no delete, `x-branch-id`, active branch in `resolveBranchId`, `/auth/me` branches and active `branch_id`, staff `branchIds`, Branch Analysis cross-branch, `/branches` screen, switcher, staff multi-select, permissions and the exit test all map to Tasks 1–7.
- Task interfaces are consistent: the API returns `{ rows }`/`{ branch }`, `branch_ids` is the only new staff key, and the frontend types match. `ydl_branch` is the single cookie name on both sides.
- Review Focus items map to named tests: Task 1 (non-linked 403 and me fallback, home default, report scoping), Task 2 (case-folded code uniqueness and no delete), Task 3 (home retention and non-owner denial), Task 7 (the full exit scenario including Branch Analysis).
- No schema migration or new dependency is introduced; every write stays audited in its transaction.

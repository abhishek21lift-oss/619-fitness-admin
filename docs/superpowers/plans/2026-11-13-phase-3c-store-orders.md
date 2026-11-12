# Store, Products, Orders and Course Orders Implementation Plan (Phase 3c, Slice 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship store CRUD, product management, order list/view/update, and the read-only course-order register, with API tests, screens, seed data, and exit evidence.

**Architecture:** A new NestJS `store` module owns three controllers: `stores` (store and product CRUD), `orders` (list/view/update), and `store/course-orders` (read-only register). Every query is scoped with `resolveBranchId(user)`. Orders are branch-scoped through their store relation, so an order with a null store is invisible, matching legacy. The Next.js app gets four screens under `/store`, replacing the Phase 3c placeholders.

**Tech Stack:** NestJS, Prisma/Postgres, Zod, Vitest/Supertest, Next.js App Router, React Query, Tailwind/shadcn components.

**Spec:** `docs/superpowers/specs/2026-11-13-phase-3c-store-biometrics-messaging-design.md` (§ Slice 1 — Store and course orders)

## Global Constraints

- No database schema changes and no new runtime dependencies. `Store`, `Product`, `Order`, `OrderItem`, `Program`, `ProgramMember`, and `Client` already exist.
- Responses use snake_case keys; request bodies use camelCase, matching `vendors` and `expenses`.
- Strict Zod schemas; reject unknown keys. Validation errors use the shared `ZodValidationPipe` and produce `VALIDATION_FAILED`.
- Every write audits with `writeAudit` inside the same transaction.
- Branch scope always comes from `resolveBranchId(user)`. Never trust a branch id from a body.
- A row in another branch returns `404 NOT_FOUND`, never `403`.
- Money is integer paise. Dates are ISO `YYYY-MM-DD`. Date ranges on timestamps use `kolkataDayStart`/`kolkataDayEnd`.
- Store codes stay virtual (`Store-{id}`, zero-padded to three digits). There is no code column.
- No delete route for stores or products. `DELETE` returns the framework's 404.
- Orders are read/update only. No order creation endpoint.
- Do not modify the legacy `backend/` app or its tests.
- Frontend verification is typecheck, lint, and production build (`-- --webpack`). There is no frontend test framework.

## Review Focus

- Cross-branch store, product, order, and course-order access returns 404, not data. Tasks 2–5.
- Orders with `store_id = null` are invisible; the branch filter runs through the store relation. Task 4.
- No delete endpoints exist for stores or products. Task 2 and Task 3.
- Order updates persist and write an `order.update` audit row with the branch and user. Task 4.
- Course-order fee status is `free` only when the program price is 0; otherwise `not_collected`. Task 5.
- Front desk has no `store:*` permission and gets 403 from every route group. Task 1 and Tasks 2–5.

---

### Task 1: Permissions and navigation

**Files:**
- Modify: `api/src/auth/permissions.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Modify: `api/test/permissions.spec.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Consumes: existing `can`, `rolePermissions`, `GRANTABLE_PERMISSIONS`.
- Produces: grantable `store:read|write`, `biometrics:read|write`, `sms:read|write`; manager default `biometrics:write`; nav permissions on the Phase 3c items and a new `/store/orders` item.

- [ ] **Step 1: Write the failing permission test**

Add to `api/test/permissions.spec.ts`:

```ts
it("gives managers store, biometrics and sms access and keeps front desk out", () => {
  const manager = { role: "manager", permissionsJson: {} } as SessionUser;
  const desk = { role: "front_desk", permissionsJson: {} } as SessionUser;
  expect(can(manager, "store:read")).toBe(true);
  expect(can(manager, "store:write")).toBe(true);
  expect(can(manager, "biometrics:read")).toBe(true);
  expect(can(manager, "biometrics:write")).toBe(true);
  expect(can(manager, "sms:read")).toBe(true);
  expect(can(manager, "sms:write")).toBe(true);
  expect(can(desk, "store:read")).toBe(false);
  expect(can(desk, "biometrics:read")).toBe(false);
  expect(can(desk, "sms:read")).toBe(false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm --prefix api test -- test/permissions.spec.ts`

Expected: FAIL — `biometrics:write` is false for a manager.

- [ ] **Step 3: Add the permissions**

In `api/src/auth/permissions.ts`, add `"biometrics:write"` next to the existing `"biometrics:read"` in the manager array. `"store:*"` and `"sms:*"` are already present; leave them.

In `api/src/staff/staff.schemas.ts`, append to `GRANTABLE_PERMISSIONS` after `"wallet:write"`:

```ts
  "store:read",
  "store:write",
  "biometrics:read",
  "biometrics:write",
  "sms:read",
  "sms:write"
```

- [ ] **Step 4: Update navigation**

In `frontend/src/lib/navigation.ts`, replace the Store group and the Biometrics and SMS items with:

```ts
  { label: "Store & e-commerce", icon: ShoppingBag, items: [
    { label: "Store", href: "/store", phase: "3c", permission: "store:read" },
    { label: "Orders", href: "/store/orders", phase: "3c", permission: "store:read" },
    { label: "Course orders", href: "/store/course-orders", phase: "3c", permission: "store:read" }
  ] },
  { label: "Biometrics", icon: Fingerprint, items: [
    { label: "Biometrics", href: "/biometrics", phase: "3c", permission: "biometrics:read" }
  ] },
  { label: "SMS & email", icon: MessageSquare, items: [
    { label: "Messaging", href: "/messaging", phase: "3c", permission: "sms:read" },
    { label: "SMS recharges", href: "/messaging/sms-recharges", phase: "3c", permission: "sms:read" }
  ] },
```

- [ ] **Step 5: Run the test and commit**

Run: `npm --prefix api test -- test/permissions.spec.ts`

Expected: PASS.

```bash
git add api/src/auth/permissions.ts api/src/staff/staff.schemas.ts api/test/permissions.spec.ts frontend/src/lib/navigation.ts
git commit -m "feat(auth): grant store, biometrics and sms permissions"
```

---

### Task 2: Store module and store CRUD

**Files:**
- Create: `api/src/store/store.schemas.ts`
- Create: `api/src/store/store.serializers.ts`
- Create: `api/src/store/store.service.ts`
- Create: `api/src/store/stores.controller.ts`
- Create: `api/src/store/store.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/store.e2e-spec.ts` (create)

**Interfaces:**
- Consumes: `SessionUser`, `resolveBranchId`, `writeAudit`, `PrismaService`, `ZodValidationPipe`, `CsrfGuard`, `PermissionGuard`, `SessionGuard`, `RequirePermission`.
- Produces:
  - `storeQuerySchema`, `storeCreateSchema`, `storeUpdateSchema`
  - `serializeStore(row: Store)` → `{ id, code, branch_id, name, description, address, phone, email, active, created_at }`
  - `StoreService.list(user, query)` → `{ rows }`
  - `StoreService.create(user, input)` → serialized store
  - `StoreService.update(user, id, input)` → serialized store
  - `GET /api/v1/stores`, `POST /api/v1/stores`, `PATCH /api/v1/stores/:id`

- [ ] **Step 1: Write the failing store tests**

Create `api/test/store.e2e-spec.ts` with this setup, then add the store cases:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, kolkataDayStart, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("store", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let clientA: { id: number };
  let storeA: { id: number };
  let storeB: { id: number };
  let productA: { id: number };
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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    clientA = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", lastName: "Rao", phone: "9000000001" }
    });
    storeA = await ctx.prisma.store.create({ data: { branchId: branchA.id, name: "Main Store" } });
    storeB = await ctx.prisma.store.create({ data: { branchId: branchB.id, name: "Other Store" } });
    productA = await ctx.prisma.product.create({
      data: { storeId: storeA.id, name: "Shaker", pricePaise: 50000, stock: 10 }
    });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: desk } = await loginAgent(app, "desk@example.com"));
  });

  describe("stores", () => {
    it("creates a store with a virtual code and audits it", async () => {
      const created = await manager
        .post("/api/v1/stores")
        .set("x-csrf-token", managerCsrf)
        .send({ name: "Annex", description: "Upstairs counter", phone: "9000000010", active: true })
        .expect(201);
      expect(created.body.name).toBe("Annex");
      expect(created.body.code).toBe(`Store-${String(created.body.id).padStart(3, "0")}`);
      expect(created.body.branch_id).toBe(branchA.id);
      expect(await ctx.prisma.auditLog.count({ where: { action: "store.create" } })).toBe(1);
    });

    it("rejects a blank name", async () => {
      const failed = await manager
        .post("/api/v1/stores")
        .set("x-csrf-token", managerCsrf)
        .send({ name: "   " })
        .expect(400);
      expect(failed.body.error.code).toBe("VALIDATION_FAILED");
    });

    it("lists only the active branch's stores", async () => {
      const listed = await manager.get("/api/v1/stores").expect(200);
      expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([storeA.id]);
    });

    it("updates a store, rejects another branch's store, and exposes no delete", async () => {
      const updated = await manager
        .patch(`/api/v1/stores/${storeA.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ phone: "9000000020", active: false })
        .expect(200);
      expect(updated.body.phone).toBe("9000000020");
      expect(updated.body.active).toBe(false);
      expect(await ctx.prisma.auditLog.count({ where: { action: "store.update" } })).toBe(1);

      await manager
        .patch(`/api/v1/stores/${storeB.id}`)
        .set("x-csrf-token", managerCsrf)
        .send({ phone: "9000000030" })
        .expect(404);

      await manager
        .delete(`/api/v1/stores/${storeA.id}`)
        .set("x-csrf-token", managerCsrf)
        .expect(404);
    });

    it("denies front desk", async () => {
      await desk.get("/api/v1/stores").expect(403);
      await desk.post("/api/v1/stores").set("x-csrf-token", "unused").send({ name: "Nope" }).expect(403);
    });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: FAIL — `/api/v1/stores` returns 404.

- [ ] **Step 3: Create the schemas and serializer**

`api/src/store/store.schemas.ts`:

```ts
import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const storeQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const storeCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    description: optionalText(500),
    address: optionalText(500),
    phone: optionalText(30),
    email: optionalText(160),
    active: z.boolean().optional()
  })
  .strict();

export const storeUpdateSchema = storeCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type StoreQuery = z.infer<typeof storeQuerySchema>;
export type StoreCreateInput = z.infer<typeof storeCreateSchema>;
export type StoreUpdateInput = z.infer<typeof storeUpdateSchema>;
```

`api/src/store/store.serializers.ts`:

```ts
import type { Product, Store } from "../generated/prisma/client.js";

export function serializeStore(row: Store) {
  return {
    id: row.id,
    code: `Store-${String(row.id).padStart(3, "0")}`,
    branch_id: row.branchId,
    name: row.name,
    description: row.description,
    address: row.address,
    phone: row.phone,
    email: row.email,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeProduct(row: Product) {
  return {
    id: row.id,
    store_id: row.storeId,
    name: row.name,
    price_paise: row.pricePaise,
    stock: row.stock,
    image: row.image,
    active: row.active
  };
}
```

- [ ] **Step 4: Create the service**

`api/src/store/store.service.ts`:

```ts
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeStore } from "./store.serializers.js";
import type { StoreCreateInput, StoreQuery, StoreUpdateInput } from "./store.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Store not found.");
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: StoreQuery) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.store.findMany({
      where: {
        branchId,
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: "insensitive" as const } },
                { description: { contains: query.q, mode: "insensitive" as const } },
                { address: { contains: query.q, mode: "insensitive" as const } }
              ]
            }
          : {})
      },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeStore) };
  }

  async create(user: SessionUser, input: StoreCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.store.create({
        data: {
          branchId,
          name: input.name,
          description: nullableText(input.description),
          address: nullableText(input.address),
          phone: nullableText(input.phone),
          email: nullableText(input.email),
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "store.create",
        entity: "store",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeStore(row);
    });
  }

  async update(user: SessionUser, id: number, input: StoreUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.store.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.StoreUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.address !== undefined) data.address = nullableText(input.address);
    if (input.phone !== undefined) data.phone = nullableText(input.phone);
    if (input.email !== undefined) data.email = nullableText(input.email);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.store.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "store.update",
        entity: "store",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeStore(row);
    });
  }
}
```

- [ ] **Step 5: Create the controller and module**

`api/src/store/stores.controller.ts`:

```ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  storeCreateSchema,
  storeQuerySchema,
  storeUpdateSchema,
  type StoreCreateInput,
  type StoreQuery,
  type StoreUpdateInput
} from "./store.schemas.js";
import { StoreService } from "./store.service.js";

const listPipe = new ZodValidationPipe(storeQuerySchema);
const createPipe = new ZodValidationPipe(storeCreateSchema);
const updatePipe = new ZodValidationPipe(storeUpdateSchema);

@Controller("stores")
@UseGuards(SessionGuard, PermissionGuard)
export class StoresController {
  constructor(private readonly stores: StoreService) {}

  @Get()
  @RequirePermission("store:read")
  list(@Req() req: SessionRequest, @Query(listPipe) query: StoreQuery) {
    return this.stores.list(req.user!, query);
  }

  @Post()
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  create(
    @Req() req: SessionRequest,
    @Body(createPipe) body: StoreCreateInput
  ) {
    return this.stores.create(req.user!, body);
  }

  @Patch(":id")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(updatePipe) body: StoreUpdateInput
  ) {
    return this.stores.update(req.user!, id, body);
  }
}
```

`api/src/store/store.module.ts`:

```ts
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { StoreService } from "./store.service.js";
import { StoresController } from "./stores.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [StoresController],
  providers: [StoreService]
})
export class StoreModule {}
```

Add `StoreModule` to `api/src/app.module.ts` (import and list after `VendorsModule`).

- [ ] **Step 6: Run the tests and commit**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: the five store cases PASS.

```bash
git add api/src/store api/src/app.module.ts api/test/store.e2e-spec.ts
git commit -m "feat(store): add store list, create and update"
```

---

### Task 3: Product management

**Files:**
- Modify: `api/src/store/store.schemas.ts`
- Modify: `api/src/store/store.service.ts`
- Modify: `api/src/store/stores.controller.ts`
- Test: `api/test/store.e2e-spec.ts`

**Interfaces:**
- Consumes: `StoreService`, `serializeProduct`, store branch lookup.
- Produces:
  - `productCreateSchema`, `productUpdateSchema`
  - `StoreService.listProducts(user, storeId)` → `{ rows }`
  - `StoreService.createProduct(user, storeId, input)` → serialized product
  - `StoreService.updateProduct(user, storeId, productId, input)` → serialized product
  - `GET|POST /api/v1/stores/:id/products`, `PATCH /api/v1/stores/:id/products/:productId`

- [ ] **Step 1: Write the failing product tests**

Append a `describe("products", ...)` block inside the existing `describe("store", ...)`:

```ts
describe("products", () => {
  it("lists products for one store in the branch", async () => {
    const listed = await manager.get(`/api/v1/stores/${storeA.id}/products`).expect(200);
    expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([productA.id]);
  });

  it("creates and updates a product", async () => {
    const created = await manager
      .post(`/api/v1/stores/${storeA.id}/products`)
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Belt", pricePaise: 75000, stock: 4 })
      .expect(201);
    expect(created.body.price_paise).toBe(75000);
    expect(await ctx.prisma.auditLog.count({ where: { action: "product.create" } })).toBe(1);

    const updated = await manager
      .patch(`/api/v1/stores/${storeA.id}/products/${created.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ stock: 2, active: false })
      .expect(200);
    expect(updated.body.stock).toBe(2);
    expect(updated.body.active).toBe(false);
    expect(await ctx.prisma.auditLog.count({ where: { action: "product.update" } })).toBe(1);
  });

  it("rejects negative money and stock", async () => {
    await manager
      .post(`/api/v1/stores/${storeA.id}/products`)
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Bad", pricePaise: -1, stock: -2 })
      .expect(400);
  });

  it("hides another branch's store and exposes no delete", async () => {
    await manager.get(`/api/v1/stores/${storeB.id}/products`).expect(404);
    await manager
      .post(`/api/v1/stores/${storeB.id}/products`)
      .set("x-csrf-token", managerCsrf)
      .send({ name: "Nope" })
      .expect(404);
    await manager
      .delete(`/api/v1/stores/${storeA.id}/products/${productA.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);
  });

  it("denies front desk", async () => {
    await desk.get(`/api/v1/stores/${storeA.id}/products`).expect(403);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: FAIL — product routes return 404.

- [ ] **Step 3: Add the product schemas**

Append to `api/src/store/store.schemas.ts`:

```ts
export const productCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    pricePaise: z.number().int().min(0).optional(),
    stock: z.number().int().min(0).optional(),
    image: optionalText(500),
    active: z.boolean().optional()
  })
  .strict();

export const productUpdateSchema = productCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
```

- [ ] **Step 4: Add the product methods**

Add to `StoreService`, importing `serializeProduct` and the product input types:

```ts
  private async storeInBranch(id: number, branchId: number) {
    const store = await this.prisma.store.findFirst({
      where: { id, branchId },
      select: { id: true }
    });
    if (!store) throw notFound();
    return store;
  }

  async listProducts(user: SessionUser, storeId: number) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    const rows = await this.prisma.product.findMany({
      where: { storeId },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeProduct) };
  }

  async createProduct(user: SessionUser, storeId: number, input: ProductCreateInput) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.product.create({
        data: {
          storeId,
          name: input.name,
          pricePaise: input.pricePaise ?? 0,
          stock: input.stock ?? 0,
          image: nullableText(input.image),
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "product.create",
        entity: "product",
        entityId: row.id,
        details: { name: row.name, storeId }
      });
      return serializeProduct(row);
    });
  }

  async updateProduct(
    user: SessionUser,
    storeId: number,
    productId: number,
    input: ProductUpdateInput
  ) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, storeId }
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Product not found.");

    const data: Prisma.ProductUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.pricePaise !== undefined) data.pricePaise = input.pricePaise;
    if (input.stock !== undefined) data.stock = input.stock;
    if (input.image !== undefined) data.image = nullableText(input.image);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "product.update",
        entity: "product",
        entityId: row.id,
        details: { name: row.name, storeId }
      });
      return serializeProduct(row);
    });
  }
```

- [ ] **Step 5: Add the product routes**

In `StoresController`, import the product schemas and add:

```ts
  @Get(":id/products")
  @RequirePermission("store:read")
  listProducts(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number
  ) {
    return this.stores.listProducts(req.user!, id);
  }

  @Post(":id/products")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  createProduct(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(productCreateSchema)) body: ProductCreateInput
  ) {
    return this.stores.createProduct(req.user!, id, body);
  }

  @Patch(":id/products/:productId")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  updateProduct(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Param("productId", ParseIntPipe) productId: number,
    @Body(new ZodValidationPipe(productUpdateSchema)) body: ProductUpdateInput
  ) {
    return this.stores.updateProduct(req.user!, id, productId, body);
  }
```

- [ ] **Step 6: Run the tests and commit**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: all store and product cases PASS.

```bash
git add api/src/store api/test/store.e2e-spec.ts
git commit -m "feat(store): add product management"
```

---

### Task 4: Order list, view, and update

**Files:**
- Create: `api/src/store/order.schemas.ts`
- Create: `api/src/store/order.serializers.ts`
- Create: `api/src/store/orders.service.ts`
- Create: `api/src/store/orders.controller.ts`
- Modify: `api/src/store/store.module.ts`
- Test: `api/test/store.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `kolkataDayStart`, `kolkataDayEnd`, `addDays`, `todayISO`, `writeAudit`.
- Produces:
  - `ORDER_STATUSES`, `PAYMENT_STATUSES`, `PAYMENT_TYPES`
  - `orderQuerySchema`, `orderUpdateSchema`
  - `serializeOrder(row)` and `serializeOrderItem(row)`
  - `OrdersService.list(user, query)` → `{ rows, total, page, limit, totals }`
  - `OrdersService.get(user, id)` → `{ order, items }`
  - `OrdersService.update(user, id, input)` → `{ order, items }`
  - `GET /api/v1/orders`, `GET /api/v1/orders/:id`, `PATCH /api/v1/orders/:id`

- [ ] **Step 1: Add the order fixtures and failing tests**

In the test file's `beforeEach`, after `productA`, create an order in branch A, an order in branch B, and an order with no store:

```ts
    const today = todayISO();
    orderA = await ctx.prisma.order.create({
      data: {
        storeId: storeA.id,
        clientId: clientA.id,
        totalPaise: 100000,
        receivedPaise: 40000,
        status: "pending",
        paymentStatus: "pending",
        paymentType: "Cash",
        createdAt: kolkataDayStart(today),
        items: { create: [{ productId: productA.id, qty: 2, pricePaise: 50000 }] }
      }
    });
    orderB = await ctx.prisma.order.create({
      data: {
        storeId: storeB.id,
        totalPaise: 25000,
        status: "confirmed",
        paymentStatus: "paid",
        receivedPaise: 25000,
        createdAt: kolkataDayStart(today)
      }
    });
    orderNoStore = await ctx.prisma.order.create({
      data: {
        totalPaise: 15000,
        status: "pending",
        paymentStatus: "pending",
        createdAt: kolkataDayStart(today)
      }
    });
```

Declare `let orderA: { id: number }; let orderB: { id: number }; let orderNoStore: { id: number };` with the other `let`s.

Append a `describe("orders", ...)` block:

```ts
describe("orders", () => {
  it("lists branch orders with client, store, item count and totals", async () => {
    const listed = await manager
      .get("/api/v1/orders")
      .query({ from: todayISO(), to: todayISO() })
      .expect(200);
    expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);
    expect(listed.body.rows[0]).toMatchObject({
      store_name: "Main Store",
      client_name: "Asha Rao",
      item_count: 2,
      total_paise: 100000,
      received_paise: 40000,
      balance_paise: 60000
    });
    expect(listed.body.totals).toEqual({
      total_paise: 100000,
      received_paise: 40000,
      balance_paise: 60000
    });
  });

  it("filters by status, payment status, search and date", async () => {
    const byStatus = await manager
      .get("/api/v1/orders")
      .query({ from: todayISO(), to: todayISO(), status: "pending", paymentStatus: "pending" })
      .expect(200);
    expect(byStatus.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);

    const bySearch = await manager
      .get("/api/v1/orders")
      .query({ from: todayISO(), to: todayISO(), q: "Asha" })
      .expect(200);
    expect(bySearch.body.rows.map((row: { id: number }) => row.id)).toEqual([orderA.id]);

    const old = await manager
      .get("/api/v1/orders")
      .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
      .expect(200);
    expect(old.body.rows).toEqual([]);
  });

  it("returns an order with items and product names", async () => {
    const detail = await manager.get(`/api/v1/orders/${orderA.id}`).expect(200);
    expect(detail.body.order.id).toBe(orderA.id);
    expect(detail.body.order.client_name).toBe("Asha Rao");
    expect(detail.body.items).toEqual([
      expect.objectContaining({ product_name: "Shaker", qty: 2, price_paise: 50000, line_total_paise: 100000 })
    ]);
    await manager.get(`/api/v1/orders/${orderB.id}`).expect(404);
    await manager.get(`/api/v1/orders/${orderNoStore.id}`).expect(404);
  });

  it("updates an order and audits it", async () => {
    const updated = await manager
      .patch(`/api/v1/orders/${orderA.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "collected", paymentStatus: "paid", paymentType: "UPI", receivedPaise: 100000 })
      .expect(200);
    expect(updated.body.order).toMatchObject({
      status: "collected",
      payment_status: "paid",
      payment_type: "UPI",
      received_paise: 100000,
      balance_paise: 0
    });
    expect(await ctx.prisma.auditLog.count({ where: { action: "order.update" } })).toBe(1);
    await manager
      .patch(`/api/v1/orders/${orderB.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "collected" })
      .expect(404);
  });

  it("rejects invalid values and denies front desk", async () => {
    await manager
      .patch(`/api/v1/orders/${orderA.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ status: "shipped" })
      .expect(400);
    await manager
      .patch(`/api/v1/orders/${orderA.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ receivedPaise: -1 })
      .expect(400);
    await desk.get("/api/v1/orders").expect(403);
    await desk.patch(`/api/v1/orders/${orderA.id}`).set("x-csrf-token", "unused").send({}).expect(403);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: FAIL — `/api/v1/orders` returns 404.

- [ ] **Step 3: Create the order schemas**

`api/src/store/order.schemas.ts`:

```ts
import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ORDER_STATUSES = ["pending", "confirmed", "collected", "cancelled"] as const;
export const PAYMENT_STATUSES = ["pending", "paid", "cancelled", "failed"] as const;
export const PAYMENT_TYPES = ["Online", "Cash", "Card", "UPI"] as const;

export const orderQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25)
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "End date must be on or after the start date"
      });
    }
  });

export const orderUpdateSchema = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    paymentType: z.enum(PAYMENT_TYPES).optional(),
    receivedPaise: z.number().int().min(0).optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type OrderQuery = z.infer<typeof orderQuerySchema>;
export type OrderUpdateInput = z.infer<typeof orderUpdateSchema>;
```

- [ ] **Step 4: Create the order serializers**

`api/src/store/order.serializers.ts`:

```ts
import type { Prisma } from "../generated/prisma/client.js";

const orderInclude = {
  store: { select: { name: true } },
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  items: { select: { qty: true } }
} as const;

export type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

const detailInclude = {
  ...orderInclude,
  items: {
    select: {
      id: true,
      productId: true,
      qty: true,
      pricePaise: true,
      product: { select: { name: true } }
    }
  }
} as const;

export type OrderDetailRow = Prisma.OrderGetPayload<{ include: typeof detailInclude }>;

function clientName(row: OrderRow | OrderDetailRow): string | null {
  const name = [row.client?.firstName, row.client?.lastName].filter(Boolean).join(" ").trim();
  return name || null;
}

export function serializeOrder(row: OrderRow | OrderDetailRow) {
  return {
    id: row.id,
    store_id: row.storeId,
    store_name: row.store?.name ?? null,
    client_id: row.clientId,
    client_code: row.client?.code ?? null,
    client_name: clientName(row),
    phone: row.client?.phone ?? null,
    total_paise: row.totalPaise,
    status: row.status,
    payment_type: row.paymentType,
    payment_status: row.paymentStatus,
    received_paise: row.receivedPaise,
    balance_paise: Math.max(0, row.totalPaise - row.receivedPaise),
    item_count: row.items.reduce((count, item) => count + item.qty, 0),
    created_at: row.createdAt.toISOString()
  };
}

export function serializeOrderItem(
  row: OrderDetailRow["items"][number]
) {
  return {
    id: row.id,
    product_id: row.productId,
    product_name: row.product?.name ?? null,
    qty: row.qty,
    price_paise: row.pricePaise,
    line_total_paise: row.qty * row.pricePaise
  };
}

export { detailInclude, orderInclude };
```

Use `orderInclude` for the list query and `detailInclude` for the detail/update query.

- [ ] **Step 5: Create the orders service**

`api/src/store/orders.service.ts`:

```ts
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import {
  addDays,
  kolkataDayEnd,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  detailInclude,
  orderInclude,
  serializeOrder,
  serializeOrderItem
} from "./order.serializers.js";
import type { OrderQuery, OrderUpdateInput } from "./order.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Order not found.");
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private where(user: SessionUser, query: OrderQuery): Prisma.OrderWhereInput {
    const branchId = resolveBranchId(user);
    const to = query.to ?? todayISO();
    const from = query.from ?? addDays(to, -29);
    const numeric = /^\d{1,9}$/.test(query.q ?? "");
    return {
      store: { is: { branchId } },
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) },
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.q
        ? {
            OR: [
              { client: { is: { firstName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { lastName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { phone: { contains: query.q, mode: "insensitive" as const } } } },
              ...(numeric ? [{ id: Number(query.q) }] : [])
            ]
          }
        : {})
    };
  }

  async list(user: SessionUser, query: OrderQuery) {
    const where = this.where(user, query);
    const [rows, total, sums] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.aggregate({
        where,
        _sum: { totalPaise: true, receivedPaise: true }
      })
    ]);
    const totalPaise = sums._sum.totalPaise ?? 0;
    const receivedPaise = sums._sum.receivedPaise ?? 0;
    return {
      rows: rows.map((row) => serializeOrder(row)),
      total,
      page: query.page,
      limit: query.limit,
      totals: {
        total_paise: totalPaise,
        received_paise: receivedPaise,
        balance_paise: Math.max(0, totalPaise - receivedPaise)
      }
    };
  }

  async get(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.order.findFirst({
      where: { id, store: { is: { branchId } } },
      include: detailInclude
    });
    if (!row) throw notFound();
    return { order: serializeOrder(row), items: row.items.map(serializeOrderItem) };
  }

  async update(user: SessionUser, id: number, input: OrderUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.order.findFirst({
      where: { id, store: { is: { branchId } } },
      select: { id: true }
    });
    if (!existing) throw notFound();

    const data: Prisma.OrderUpdateInput = {};
    if (input.status !== undefined) data.status = input.status;
    if (input.paymentStatus !== undefined) data.paymentStatus = input.paymentStatus;
    if (input.paymentType !== undefined) data.paymentType = input.paymentType;
    if (input.receivedPaise !== undefined) data.receivedPaise = input.receivedPaise;

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: existing.id },
        data,
        include: detailInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "order.update",
        entity: "order",
        entityId: updated.id,
        details: { status: updated.status, paymentStatus: updated.paymentStatus }
      });
      return updated;
    });
    return { order: serializeOrder(row), items: row.items.map(serializeOrderItem) };
  }
}
```

- [ ] **Step 6: Create the orders controller and register it**

`api/src/store/orders.controller.ts`:

```ts
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { CsrfGuard } from "../auth/csrf.guard.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  orderQuerySchema,
  orderUpdateSchema,
  type OrderQuery,
  type OrderUpdateInput
} from "./order.schemas.js";
import { OrdersService } from "./orders.service.js";

@Controller("orders")
@UseGuards(SessionGuard, PermissionGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermission("store:read")
  list(@Req() req: SessionRequest, @Query(new ZodValidationPipe(orderQuerySchema)) query: OrderQuery) {
    return this.orders.list(req.user!, query);
  }

  @Get(":id")
  @RequirePermission("store:read")
  get(@Req() req: SessionRequest, @Param("id", ParseIntPipe) id: number) {
    return this.orders.get(req.user!, id);
  }

  @Patch(":id")
  @RequirePermission("store:write")
  @UseGuards(CsrfGuard)
  update(
    @Req() req: SessionRequest,
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(orderUpdateSchema)) body: OrderUpdateInput
  ) {
    return this.orders.update(req.user!, id, body);
  }
}
```

In `store.module.ts`, add `OrdersController` to `controllers` and `OrdersService` to `providers`.

- [ ] **Step 7: Run the tests and commit**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: all store, product, and order cases PASS.

```bash
git add api/src/store api/test/store.e2e-spec.ts
git commit -m "feat(store): add order list, view and update"
```

---

### Task 5: Course-order register

**Files:**
- Create: `api/src/store/course-orders.schemas.ts`
- Create: `api/src/store/course-orders.service.ts`
- Create: `api/src/store/course-orders.controller.ts`
- Modify: `api/src/store/store.module.ts`
- Test: `api/test/store.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `kolkataDayStart`, `kolkataDayEnd`, `PrismaService`.
- Produces:
  - `courseOrderQuerySchema`
  - `CourseOrdersService.list(user, query)` → `{ rows, summary }`
  - `GET /api/v1/store/course-orders`

- [ ] **Step 1: Add fixtures and failing tests**

In `beforeEach`, after the orders, create two branch-A programs and one branch-B program, then enrol `clientA`:

```ts
    programPaid = await ctx.prisma.program.create({
      data: { branchId: branchA.id, name: "Yoga Camp", pricePaise: 150000 }
    });
    programFree = await ctx.prisma.program.create({
      data: { branchId: branchA.id, name: "Intro Session", pricePaise: 0 }
    });
    const programOther = await ctx.prisma.program.create({
      data: { branchId: branchB.id, name: "Other Camp", pricePaise: 50000 }
    });
    const otherClient = await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", phone: "9000000002" }
    });
    enrollmentPaid = await ctx.prisma.programMember.create({
      data: { programId: programPaid.id, clientId: clientA.id, joinedAt: kolkataDayStart(today) }
    });
    enrollmentFree = await ctx.prisma.programMember.create({
      data: { programId: programFree.id, clientId: clientA.id, joinedAt: kolkataDayStart(today) }
    });
    await ctx.prisma.programMember.create({
      data: { programId: programOther.id, clientId: otherClient.id, joinedAt: kolkataDayStart(today) }
    });
```

Declare `let programPaid: { id: number }; let programFree: { id: number }; let enrollmentPaid: { id: number }; let enrollmentFree: { id: number };`.

Append a `describe("course orders", ...)` block:

```ts
describe("course orders", () => {
  it("lists branch enrolments with fee status and summary", async () => {
    const listed = await manager
      .get("/api/v1/store/course-orders")
      .query({ from: todayISO(), to: todayISO() })
      .expect(200);
    expect(listed.body.rows.map((row: { id: number }) => row.id)).toEqual([
      enrollmentFree.id,
      enrollmentPaid.id
    ]);
    expect(listed.body.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ program_name: "Yoga Camp", client_name: "Asha Rao", fee_status: "not_collected" }),
        expect.objectContaining({ program_name: "Intro Session", fee_status: "free" })
      ])
    );
    expect(listed.body.summary).toEqual({ count: 2, value_paise: 150000, free_count: 1 });
  });

  it("filters by date and search", async () => {
    const searched = await manager
      .get("/api/v1/store/course-orders")
      .query({ q: "Yoga" })
      .expect(200);
    expect(searched.body.rows.map((row: { id: number }) => row.id)).toEqual([enrollmentPaid.id]);

    const old = await manager
      .get("/api/v1/store/course-orders")
      .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
      .expect(200);
    expect(old.body.rows).toEqual([]);
  });

  it("is read-only and denies front desk", async () => {
    await manager
      .post("/api/v1/store/course-orders")
      .set("x-csrf-token", managerCsrf)
      .send({})
      .expect(404);
    await desk.get("/api/v1/store/course-orders").expect(403);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: FAIL — `/api/v1/store/course-orders` returns 404.

- [ ] **Step 3: Create the schema, service, and controller**

`api/src/store/course-orders.schemas.ts`:

```ts
import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const courseOrderQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    q: z.string().trim().max(100).optional()
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "End date must be on or after the start date"
      });
    }
  });

export type CourseOrderQuery = z.infer<typeof courseOrderQuerySchema>;
```

`api/src/store/course-orders.service.ts`:

```ts
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { kolkataDayEnd, kolkataDayStart } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { CourseOrderQuery } from "./course-orders.schemas.js";

@Injectable()
export class CourseOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: CourseOrderQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ProgramMemberWhereInput = {
      program: { branchId },
      ...(query.from || query.to
        ? {
            joinedAt: {
              ...(query.from ? { gte: kolkataDayStart(query.from) } : {}),
              ...(query.to ? { lte: kolkataDayEnd(query.to) } : {})
            }
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { client: { is: { firstName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { lastName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { phone: { contains: query.q, mode: "insensitive" as const } } } },
              { program: { is: { name: { contains: query.q, mode: "insensitive" as const } } } }
            ]
          }
        : {})
    };
    const rows = await this.prisma.programMember.findMany({
      where,
      include: {
        program: {
          select: { name: true, startDate: true, endDate: true, pricePaise: true }
        },
        client: {
          select: { id: true, code: true, firstName: true, lastName: true, phone: true }
        }
      },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      take: 1000
    });

    const serialized = rows.map((row) => {
      const clientName = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ").trim();
      return {
        id: row.id,
        joined_at: row.joinedAt.toISOString(),
        program_name: row.program.name,
        start_date: row.program.startDate?.toISOString().slice(0, 10) ?? null,
        end_date: row.program.endDate?.toISOString().slice(0, 10) ?? null,
        price_paise: row.program.pricePaise,
        client_id: row.client.id,
        client_code: row.client.code,
        client_name: clientName || null,
        phone: row.client.phone,
        fee_status: row.program.pricePaise === 0 ? "free" : "not_collected"
      };
    });

    return {
      rows: serialized,
      summary: {
        count: serialized.length,
        value_paise: serialized.reduce((sum, row) => sum + row.price_paise, 0),
        free_count: serialized.filter((row) => row.price_paise === 0).length
      }
    };
  }
}
```

`api/src/store/course-orders.controller.ts`:

```ts
import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import type { SessionRequest } from "../auth/auth.types.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  courseOrderQuerySchema,
  type CourseOrderQuery
} from "./course-orders.schemas.js";
import { CourseOrdersService } from "./course-orders.service.js";

@Controller("store/course-orders")
@UseGuards(SessionGuard, PermissionGuard)
export class CourseOrdersController {
  constructor(private readonly courseOrders: CourseOrdersService) {}

  @Get()
  @RequirePermission("store:read")
  list(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(courseOrderQuerySchema)) query: CourseOrderQuery
  ) {
    return this.courseOrders.list(req.user!, query);
  }
}
```

Add `CourseOrdersController` to `controllers` and `CourseOrdersService` to `providers` in `store.module.ts`.

- [ ] **Step 4: Run the tests and commit**

Run: `npm --prefix api test -- test/store.e2e-spec.ts`

Expected: all cases PASS.

```bash
git add api/src/store api/test/store.e2e-spec.ts
git commit -m "feat(store): add the course-order register"
```

---

### Task 6: Demo seed data

**Files:**
- Modify: `api/prisma/seed.ts`

**Interfaces:**
- Consumes: the seeded branch.
- Produces: one store, two products, and one order on a fresh database; no duplicates on a second run.

- [ ] **Step 1: Add the seed block**

Append before `console.log("Seed complete.")`:

```ts
  const store =
    (await prisma.store.findFirst({
      where: { branchId: branch.id, name: "619 Nutrition Store" }
    })) ??
    (await prisma.store.create({
      data: {
        branchId: branch.id,
        name: "619 Nutrition Store",
        description: "Supplements and gym gear",
        phone: "9876500000",
        active: true
      }
    }));

  const demoProducts = [
    { name: "Whey Protein 1kg", pricePaise: 250000, stock: 12 },
    { name: "Shaker Bottle", pricePaise: 45000, stock: 30 }
  ];
  const productRows = [];
  for (const product of demoProducts) {
    const existing = await prisma.product.findFirst({
      where: { storeId: store.id, name: product.name }
    });
    productRows.push(
      existing ?? (await prisma.product.create({ data: { storeId: store.id, ...product } }))
    );
  }

  const existingOrder = await prisma.order.findFirst({ where: { storeId: store.id } });
  if (!existingOrder) {
    const client = await prisma.client.findFirst({
      where: { branchId: branch.id },
      orderBy: { id: "asc" }
    });
    await prisma.order.create({
      data: {
        storeId: store.id,
        clientId: client?.id ?? null,
        totalPaise: 295000,
        status: "pending",
        paymentType: "Cash",
        paymentStatus: "pending",
        receivedPaise: 0,
        items: {
          create: [
            { productId: productRows[0].id, qty: 1, pricePaise: 250000 },
            { productId: productRows[1].id, qty: 1, pricePaise: 45000 }
          ]
        }
      }
    });
  }
```

- [ ] **Step 2: Run the seed twice**

Run: `npm --prefix api run db:seed && npm --prefix api run db:seed`

Expected: both runs print `Seed complete.` with no unique-constraint error.

- [ ] **Step 3: Commit**

```bash
git add api/prisma/seed.ts
git commit -m "feat(seed): add demo store, products and order"
```

---

### Task 7: Store and product screen

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/app/(app)/store/page.tsx`
- Create: `frontend/src/components/store/store-manager.tsx`

**Interfaces:**
- Consumes: `apiGetServer`, `apiGet`, `apiSend`, `useSession`, `can`, `formatINR`, shadcn `Table`, `Dialog`, `Card`, `Badge`, `Input`, `Textarea`, `Button`, `MoneyInput`.
- Produces: `/store` screen with a store list, create/edit dialogs, a selected store's products, and product create/edit dialogs.

- [ ] **Step 1: Add the frontend types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface StoreJson {
  [key: string]: unknown;
  id: number;
  code: string;
  branch_id: number | null;
  name: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  created_at: string;
}

export interface StoreListResponse {
  rows: StoreJson[];
}

export interface ProductJson {
  [key: string]: unknown;
  id: number;
  store_id: number;
  name: string;
  price_paise: number;
  stock: number;
  image: string | null;
  active: boolean;
}

export interface ProductListResponse {
  rows: ProductJson[];
}
```

- [ ] **Step 2: Create the server page**

`frontend/src/app/(app)/store/page.tsx`:

```tsx
import { StoreManager } from "@/components/store/store-manager";
import { apiGetServer } from "@/lib/api-server";
import type { StoreListResponse } from "@/lib/types";

export default async function StorePage() {
  const stores = await apiGetServer<StoreListResponse>("/stores");
  return <StoreManager initialStores={stores} />;
}
```

- [ ] **Step 3: Create the store manager component**

Create `frontend/src/components/store/store-manager.tsx` as a client component. It must:

- Read `useSession()` and compute `canWrite = can(user, "store:write")`.
- Keep `selectedId` state, initialized to `initialStores.rows[0]?.id ?? null`.
- Query stores with `useQuery({ queryKey: ["stores", appliedQ], queryFn: () => apiGet<StoreListResponse>(\`/stores${appliedQ ? \`?q=${encodeURIComponent(appliedQ)}\` : ""}\`) })`, using `initialStores` only when `appliedQ === ""`.
- Query products with `useQuery({ queryKey: ["store-products", selectedId], queryFn: () => apiGet<ProductListResponse>(\`/stores/${selectedId}/products\`), enabled: selectedId != null })`.
- Render a search form for stores and a table with columns Code, Name, Phone, Status, Actions. Each row has a **Select** button (sets `selectedId`) and, when `canWrite`, an **Edit** button.
- Render a products card for the selected store with the store name in the heading, a **New product** button when `canWrite`, and a table with columns Name, Price (`formatINR(price_paise)`), Stock, Status, Actions (Edit).
- Store dialog fields: name (required), description (textarea), address (textarea), phone, email, active (checkbox). Product dialog fields: name (required), price (MoneyInput, `value`/`onChange` in paise), stock (number input), image (text), active (checkbox).
- Save with `apiSend("/stores", { csrfToken, body })` or `apiSend(\`/stores/${editing.id}\`, { method: "PATCH", csrfToken, body })`; products use `POST /stores/${selectedId}/products` and `PATCH /stores/${selectedId}/products/${editing.id}`.
- On success: `toast.success`, close the dialog, invalidate the matching query key, and `router.refresh()`.
- Show `ApiError` field detail in the dialog the same way `record-table.tsx` does with `errorMessage`.
- Do not render any delete control.

- [ ] **Step 4: Verify the screen builds**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: all pass and the build lists `/store`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/types.ts "frontend/src/app/(app)/store/page.tsx" frontend/src/components/store/store-manager.tsx
git commit -m "feat(web): add the store and product screen"
```

---

### Task 8: Order list and detail screens

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/app/(app)/store/orders/page.tsx`
- Create: `frontend/src/app/(app)/store/orders/[id]/page.tsx`
- Create: `frontend/src/components/store/order-table.tsx`
- Create: `frontend/src/components/store/order-detail.tsx`

**Interfaces:**
- Consumes: `GET /orders`, `GET /orders/:id`, `PATCH /orders/:id`, `formatINR`, `formatDateTime`, `todayISO`, `addDaysISO`, `MoneyInput`.
- Produces: `/store/orders` list with filters/totals/pagination and `/store/orders/[id]` detail with an update form.

- [ ] **Step 1: Add the order types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface OrderJson {
  [key: string]: unknown;
  id: number;
  store_id: number | null;
  store_name: string | null;
  client_id: number | null;
  client_code: string | null;
  client_name: string | null;
  phone: string | null;
  total_paise: number;
  status: string;
  payment_type: string | null;
  payment_status: string;
  received_paise: number;
  balance_paise: number;
  item_count: number;
  created_at: string;
}

export interface OrderItemJson {
  id: number;
  product_id: number | null;
  product_name: string | null;
  qty: number;
  price_paise: number;
  line_total_paise: number;
}

export interface OrderListResponse {
  rows: OrderJson[];
  total: number;
  page: number;
  limit: number;
  totals: {
    total_paise: number;
    received_paise: number;
    balance_paise: number;
  };
}

export interface OrderDetailResponse {
  order: OrderJson;
  items: OrderItemJson[];
}
```

- [ ] **Step 2: Create the orders page**

`frontend/src/app/(app)/store/orders/page.tsx`:

```tsx
import { OrderTable } from "@/components/store/order-table";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type { OrderListResponse } from "@/lib/types";

export default async function OrdersPage() {
  const to = todayISO();
  const from = addDaysISO(to, -29);
  const orders = await apiGetServer<OrderListResponse>(
    `/orders?from=${from}&to=${to}&page=1&limit=25`
  );
  return <OrderTable initialData={orders} initialFrom={from} initialTo={to} />;
}
```

- [ ] **Step 3: Create the order table component**

Create `frontend/src/components/store/order-table.tsx` as a client component. It must:

- Accept `initialData`, `initialFrom`, `initialTo`.
- Keep state for `page`, `from`, `to`, `status` (`"all"` or a value), `paymentStatus` (`"all"` or a value), `search`, and the applied filter object.
- Query `apiGet<OrderListResponse>("/orders?" + params)` with `page`, `limit=25`, `from`, `to`, `q`, `status` (when not `"all"`), and `paymentStatus` (when not `"all"`). Use `initialData` only when page is 1 and no applied filters differ from the initial values.
- Render a filter form with two date inputs, status and payment-status selects, a search input, and a Search button; changing a filter and submitting resets the page to 1.
- Render three summary cards: Total (`formatINR(totals.total_paise)`), Received, Balance.
- Render a table with columns: Order (`#id`), Date (`formatDateTime(created_at)`), Customer (`client_name ?? "Walk-in"`), Store, Items (`item_count`), Total, Received, Balance, Payment status badge, Status badge, and a **View** link to `/store/orders/${id}`.
- Use `Badge` with a destructive variant for `cancelled`/`failed`, a secondary variant for `pending`, and the default variant otherwise.
- Render pagination identical to `record-table.tsx` (Previous, Page X of Y, Next).
- Show a retry banner on query error, as `expense-table.tsx` does.

- [ ] **Step 4: Create the detail page**

`frontend/src/app/(app)/store/orders/[id]/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/store/order-detail";
import { ApiError } from "@/lib/api";
import { apiGetServer } from "@/lib/api-server";
import type { OrderDetailResponse } from "@/lib/types";

export default async function OrderDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let data: OrderDetailResponse;
  try {
    data = await apiGetServer<OrderDetailResponse>(`/orders/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  return <OrderDetail order={data.order} items={data.items} />;
}
```

- [ ] **Step 5: Create the order detail component**

Create `frontend/src/components/store/order-detail.tsx` as a client component. It must:

- Accept `order: OrderJson` and `items: OrderItemJson[]`.
- Render a back link to `/store/orders`, the heading `Order #${order.id}`, and a status badge.
- Render a summary card with customer, phone, store, created date, total, received, balance, payment type, and payment status.
- Render an items table with Product, Qty, Unit price, and Line total (`formatINR(line_total_paise)`).
- Render an update form when `can(user, "store:write")` with selects for status (`pending|confirmed|collected|cancelled`), payment status (`pending|paid|cancelled|failed`), payment type (`Online|Cash|Card|UPI`), and a `MoneyInput` for the received amount initialized to `order.received_paise`.
- Submit with `apiSend(\`/orders/${order.id}\`, { method: "PATCH", csrfToken, body: { status, paymentStatus, paymentType, receivedPaise } })`; on success `toast.success`, `router.refresh()`, and invalidate `["orders"]`.
- Show the API error text next to the form.

- [ ] **Step 6: Verify the screens build**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: all pass and the build lists `/store/orders` and `/store/orders/[id]`.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/lib/types.ts "frontend/src/app/(app)/store/orders" frontend/src/components/store/order-table.tsx frontend/src/components/store/order-detail.tsx
git commit -m "feat(web): add order list and detail screens"
```

---

### Task 9: Course-order screen

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/app/(app)/store/course-orders/page.tsx`
- Create: `frontend/src/components/store/course-order-table.tsx`

**Interfaces:**
- Consumes: `GET /store/course-orders`, `formatDate`, `formatINR`.
- Produces: `/store/course-orders` read-only register with date range and search.

- [ ] **Step 1: Add the course-order types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface CourseOrderJson {
  [key: string]: unknown;
  id: number;
  joined_at: string;
  program_name: string;
  start_date: string | null;
  end_date: string | null;
  price_paise: number;
  client_id: number;
  client_code: string;
  client_name: string | null;
  phone: string | null;
  fee_status: "free" | "not_collected";
}

export interface CourseOrdersResponse {
  rows: CourseOrderJson[];
  summary: {
    count: number;
    value_paise: number;
    free_count: number;
  };
}
```

- [ ] **Step 2: Create the server page**

`frontend/src/app/(app)/store/course-orders/page.tsx`:

```tsx
import { CourseOrderTable } from "@/components/store/course-order-table";
import { apiGetServer } from "@/lib/api-server";
import type { CourseOrdersResponse } from "@/lib/types";

export default async function CourseOrdersPage() {
  const data = await apiGetServer<CourseOrdersResponse>("/store/course-orders");
  return <CourseOrderTable initialData={data} />;
}
```

- [ ] **Step 3: Create the table component**

Create `frontend/src/components/store/course-order-table.tsx` as a client component. It must:

- Accept `initialData`.
- Keep `from`, `to`, `search`, and applied filter state. The initial state is empty dates so the first render matches the server's all-records response.
- Query `apiGet<CourseOrdersResponse>("/store/course-orders?" + params)` with `from`, `to`, and `q` when set; use `initialData` only when no filters are applied.
- Render a filter form with two date inputs and a search input; Search and Clear buttons.
- Render three summary cards: Course orders (`summary.count`), Recorded value (`formatINR(summary.value_paise)`), Free enrolments (`summary.free_count`).
- Render a table with columns: Invoice date (`formatDate(joined_at)`), Member (`client_name ?? client_code`), Course, Start (`formatDate(start_date)`), Validity (`formatDate(end_date)`), Sale amount (`formatINR(price_paise)`), Payment status badge (`free` secondary, `not_collected` default).
- Render no create, edit, or delete controls.

- [ ] **Step 4: Verify the screen builds**

Run:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: all pass and the build lists `/store/course-orders`.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/types.ts "frontend/src/app/(app)/store/course-orders/page.tsx" frontend/src/components/store/course-order-table.tsx
git commit -m "feat(web): add the course-order register screen"
```

---

### Task 10: Full verification and evidence

**Files:**
- Create: `docs/superpowers/plans/2026-11-13-phase-3c-evidence.md`

- [ ] **Step 1: Run every gate**

Run each command and record the exact output:

```bash
npm --prefix api test
npm test
npm --prefix api run lint
npm --prefix api run build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: the full API suite passes (record the file and test counts), the legacy suite passes 23/23, API lint/build pass, and frontend typecheck/lint/build pass with `/store`, `/store/orders`, `/store/orders/[id]`, and `/store/course-orders` in the route list.

- [ ] **Step 2: Walk the screens in a browser**

Start the built apps in the background:

```bash
npm --prefix api start > /tmp/opencode/phase-3c-api.log 2>&1 &
npm --prefix frontend start -- -p 3101 > /tmp/opencode/phase-3c-web.log 2>&1 &
```

Then, using the Playwright browser tools:

1. Log in as `admin@ydl.local` / `admin123`.
2. Open `/store`, create a store, select it, and create a product; edit the product stock.
3. Open `/store/orders`, apply the default range, open the seeded order, change its status to `collected`, payment status to `paid`, received amount to the total, and save. Confirm the list reflects the change.
4. Open `/store/course-orders`; confirm the register renders and the summary cards show counts.
5. Log in as `sonam@ydl.local` / `admin123` (front desk); confirm the Store, Biometrics, and Messaging nav groups are hidden and that visiting `/store` renders the app's forbidden page.
6. Log in as `manager@ydl.local` / `admin123`; confirm the Store and Orders screens render and the order form is available.

Expected: no console errors, no provider or device connection attempt in the API log.

- [ ] **Step 3: Write the evidence file**

Create `docs/superpowers/plans/2026-11-13-phase-3c-evidence.md` with:

- A `## Slice 1 — Store, products, orders, course orders` heading.
- A gate table in the same format as `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`:

| Gate | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | FILL: test files and test counts |
| Legacy | `npm test` | FILL |
| API lint | `npm --prefix api run lint` | FILL |
| API build | `npm --prefix api run build` | FILL |
| Frontend types | `npm --prefix frontend run typecheck` | FILL |
| Frontend lint | `npm --prefix frontend run lint` | FILL |
| Frontend build | `npm --prefix frontend run build -- --webpack` | FILL; routes emitted |

- A browser walkthrough section listing each step and what was observed.
- A "Deviations" section (write "None" if none).
- A "Residual risks" section: orders with a null store are invisible by design; no real SMS/SMTP/device connection; order creation is out of scope.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/plans/2026-11-13-phase-3c-evidence.md
git commit -m "docs(evidence): record phase 3c slice 1 verification"
```

---

## Slice 2

Biometrics and messaging are planned separately in `docs/superpowers/plans/2026-11-13-phase-3c-biometrics-messaging.md` after Slice 1 is merged. The permissions, navigation, and seed work in Task 1 and Task 6 leave room for it; do not add biometric or messaging routes in this plan.

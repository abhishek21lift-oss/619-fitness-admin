# Payroll, Expenses and Vendors Implementation Plan (Phase 3b, Slice 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship monthly payroll generation and payment, expense records, and vendor management with branch scope, permissions, audits, and three Next.js admin screens.

**Architecture:** Three NestJS modules — `vendors`, `expenses`, `payroll` — follow the existing controller/service/schema/serializer layout. Payroll rows hang off `User`, so payroll generation reads active users and `staff_attendance` for the month, then upserts one row per user and month. The admin uses `RecordTable` for vendors and two focused client tables for the expense register and the payroll register.

**Tech Stack:** NestJS, Prisma/Postgres, Zod, Vitest/Supertest, Next.js App Router, React Query, Tailwind/shadcn components.

**Spec:** `docs/superpowers/specs/2026-11-11-phase-3b-remaining-modules-design.md`

## Global Constraints

- No database schema changes and no new runtime dependencies. Every table already exists.
- Responses use snake_case keys; request bodies use camelCase, matching `facility`.
- Strict Zod schemas; reject unknown keys. Validation errors use the shared `ZodValidationPipe` and produce `VALIDATION_FAILED`.
- Every write audits with `writeAudit` inside the same transaction.
- Branch scope always comes from `resolveBranchId(user)`. Never trust a branch id from the body.
- Lists return `{ rows, total, page, limit }`; pagination is `page` (default 1) and `limit` (default 25, max 200). Payroll returns a register shape `{ month, rows, summary }`.
- Money stays integer paise; dates stay ISO strings. Payroll `paid_at` uses the Asia/Kolkata date via `todayISO()`; month bounds use `monthRange()`.
- Permissions: add `payroll:read`, `payroll:write`, `expenses:read`, `expenses:write`, `vendors:read`, `vendors:write` to `GRANTABLE_PERMISSIONS`. Managers get `payroll:*`; their `expenses:*` and `vendors:*` defaults already exist. Front desk and trainers get none of the six.
- Vendor lists include branch rows and global rows (`branch_id = null`). Writes only touch rows owned by the resolved branch.
- Destructive deletes are limited to vendors and expenses; payroll rows are never deleted.
- Frontend verification is typecheck, lint, and production build (`-- --webpack`). There is no frontend test framework.
- Do not claim production or staging deployment; this slice only runs locally.

## Review Focus

- An expense pointing at another branch's vendor must fail with `400 VALIDATION_FAILED`; a global vendor must be accepted. Task 2 test.
- A non-divisible weekly salary and an absent-day deduction must round to whole paise, never float. Task 3 test.
- Absences on the first and last day of the month count; an absence dated in the next month does not. Task 3 test.
- Paid payroll rows must survive a regenerate, a `PATCH`, and a second pay attempt; the last two return `409 PAYROLL_PAID`. Task 4 test.
- Deleting a vendor must null the expense's `vendor_id` and keep the expense readable. Task 2 test.

---

### Task 1: Vendor API

**Files:**
- Create: `api/src/vendors/vendors.schemas.ts`
- Create: `api/src/vendors/vendors.serializers.ts`
- Create: `api/src/vendors/vendors.service.ts`
- Create: `api/src/vendors/vendors.controller.ts`
- Create: `api/src/vendors/vendors.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Modify: `api/src/auth/permissions.ts`
- Test: `api/test/payroll-expenses-vendors.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `SessionUser`, `ApiError`, `writeAudit`, `PrismaService`.
- Produces:
  - `vendorQuerySchema`, `vendorCreateSchema`, `vendorUpdateSchema` and their inferred types.
  - `serializeVendor(row)` returning `{ id, branch_id, name, phone, email, address, gst_no, created_at }`.
  - `VendorsService` methods: `list(user, query)`, `create(user, input)`, `update(user, id, input)`, `remove(user, id)`.
  - Routes: `GET/POST /api/v1/vendors`, `PATCH/DELETE /api/v1/vendors/:id`.
- The shared e2e file declared here is appended to by Tasks 2–4. Helpers available in it: `post(path, body, agent, csrf)`, `patch(path, body, agent, csrf)`, `remove(path, agent, csrf)`, and agents `manager`, `managerB`, `desk`, `trainer` with their CSRF tokens.

- [ ] **Step 1: Write the failing test**

Create `api/test/payroll-expenses-vendors.e2e-spec.ts` with the shared setup and the first case:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dateOnly, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("payroll, expenses and vendors", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerUser: { id: number };
  let trainerUser: { id: number };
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
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    trainerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com"
    });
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

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  it("creates, lists and updates branch and global vendors", async () => {
    const created = await post("/vendors", {
      name: "Metro Power",
      phone: "9999999999",
      email: "billing@metro.example",
      address: "12 Market Road",
      gstNo: "27ABCDE1234F1Z5"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      name: "Metro Power",
      phone: "9999999999",
      email: "billing@metro.example",
      address: "12 Market Road",
      gst_no: "27ABCDE1234F1Z5"
    });
    expect(created.body.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const other = await post("/vendors", { name: "Branch B supplies" }, managerB, managerBCsrf).expect(201);
    await ctx.prisma.vendor.create({ data: { name: "Global supplies", branchId: null } });

    const list = await manager.get("/api/v1/vendors").expect(200);
    expect(list.body).toMatchObject({ total: 2, page: 1, limit: 25 });
    expect(list.body.rows.map((row) => row.name)).toEqual(["Global supplies", "Metro Power"]);
    expect(list.body.rows.map((row) => row.id)).not.toContain(other.body.id);

    const found = await manager.get("/api/v1/vendors?q=metro").expect(200);
    expect(found.body.rows.map((row) => row.id)).toEqual([created.body.id]);

    const updated = await patch(`/vendors/${created.body.id}`, { phone: "8888888888" }).expect(200);
    expect(updated.body).toMatchObject({
      id: created.body.id,
      name: "Metro Power",
      phone: "8888888888"
    });

    await patch(`/vendors/${created.body.id}`, { name: "Nope" }, managerB, managerBCsrf).expect(404);
    await remove(`/vendors/${created.body.id}`, managerB, managerBCsrf).expect(404);

    const deleted = await remove(`/vendors/${created.body.id}`).expect(200);
    expect(deleted.body).toEqual({ deleted: true });

    for (const action of ["vendor.create", "vendor.update", "vendor.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "creates, lists and updates branch and global vendors"`

Expected: FAIL — `/api/v1/vendors` returns 404 because the module does not exist.

- [ ] **Step 3: Write the schemas**

In `api/src/vendors/vendors.schemas.ts`:

```ts
import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const vendorQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const vendorCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    phone: optionalText(30),
    email: optionalText(160),
    address: optionalText(500),
    gstNo: optionalText(30)
  })
  .strict();

export const vendorUpdateSchema = vendorCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type VendorQuery = z.infer<typeof vendorQuerySchema>;
export type VendorCreateInput = z.infer<typeof vendorCreateSchema>;
export type VendorUpdateInput = z.infer<typeof vendorUpdateSchema>;
```

- [ ] **Step 4: Write the serializer**

In `api/src/vendors/vendors.serializers.ts`:

```ts
import type { Vendor } from "../generated/prisma/client.js";

export function serializeVendor(row: Vendor) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    gst_no: row.gstNo,
    created_at: row.createdAt.toISOString()
  };
}
```

- [ ] **Step 5: Write the service**

In `api/src/vendors/vendors.service.ts`, follow `FacilityService`:

- `list`: resolve the branch, then filter with `AND: [{ OR: [{ branchId }, { branchId: null }] }, searchWhere]`. `searchWhere` searches `name`, `phone`, `email`, `gstNo` with case-insensitive `contains`. Order by `name asc, id asc`; paginate.
- `create`: `branchId` from the resolved branch; trim optional text to `null` with a local `nullableText` helper; audit `vendor.create` in the same transaction.
- `update`: load with `findFirst({ where: { id, branchId } })`; `404 NOT_FOUND` when absent; build an `UncheckedUpdateInput` from the defined fields; audit `vendor.update`.
- `remove`: load the same way; delete; audit `vendor.delete`; return `{ deleted: true }`.

- [ ] **Step 6: Write the controller and module**

`api/src/vendors/vendors.controller.ts` uses `@Controller("vendors")`, `@UseGuards(SessionGuard, PermissionGuard)`, `@RequirePermission("vendors:read")` for `GET`, and `@RequirePermission("vendors:write")` plus `@UseGuards(CsrfGuard)` for `POST`, `PATCH`, `DELETE`. Pass `req.user!` to the service.

`api/src/vendors/vendors.module.ts` imports `AuthModule` and provides `VendorsService` and `VendorsController`.

- [ ] **Step 7: Register the module and permissions**

- Add `VendorsModule` to `api/src/app.module.ts`.
- Add `"vendors:read"` and `"vendors:write"` to `GRANTABLE_PERMISSIONS` in `api/src/staff/staff.schemas.ts` (manager defaults already contain `vendors:*`).

- [ ] **Step 8: Run test to verify it passes**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "creates, lists and updates branch and global vendors"`

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/vendors api/src/app.module.ts api/src/staff/staff.schemas.ts api/test/payroll-expenses-vendors.e2e-spec.ts
git commit -m "feat(api): add vendor records"
```

---

### Task 2: Expense API

**Files:**
- Create: `api/src/expenses/expenses.schemas.ts`
- Create: `api/src/expenses/expenses.serializers.ts`
- Create: `api/src/expenses/expenses.service.ts`
- Create: `api/src/expenses/expenses.controller.ts`
- Create: `api/src/expenses/expenses.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Test: `api/test/payroll-expenses-vendors.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 1's vendor endpoints and module; `resolveBranchId`, `dateOnly`, `Prisma`, `writeAudit`.
- Produces:
  - `expenseQuerySchema`, `expenseCreateSchema`, `expenseUpdateSchema`.
  - `serializeExpense(row)` returning `{ id, branch_id, category, vendor_id, vendor_name, amount_paise, date, mode, notes, created_by, created_at }`.
  - `ExpensesService` methods: `list(user, query)`, `create(user, input)`, `update(user, id, input)`, `remove(user, id)`.
  - Routes: `GET/POST /api/v1/expenses`, `PATCH/DELETE /api/v1/expenses/:id`.

- [ ] **Step 1: Append the failing test**

Append this case inside the same `describe` block:

```ts
  it("records expenses with vendor names and keeps branch scope", async () => {
    const vendor = await post("/vendors", { name: "Metro Power" }).expect(201);
    const global = await ctx.prisma.vendor.create({ data: { name: "Global supplies", branchId: null } });
    const foreign = await post("/vendors", { name: "Other branch" }, managerB, managerBCsrf).expect(201);

    const created = await post("/expenses", {
      category: "Electricity Bills",
      vendorId: vendor.body.id,
      amountPaise: 125050,
      date: "2026-01-15",
      mode: "Online",
      notes: "January bill"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      category: "Electricity Bills",
      vendor_id: vendor.body.id,
      vendor_name: "Metro Power",
      amount_paise: 125050,
      date: "2026-01-15",
      mode: "Online",
      notes: "January bill",
      created_by: managerUser.id
    });

    await post("/expenses", {
      category: "Stationery",
      vendorId: global.id,
      amountPaise: 5000,
      date: "2026-01-16"
    }).expect(201);
    await post("/expenses", {
      category: "Bad vendor",
      vendorId: foreign.body.id,
      amountPaise: 5000,
      date: "2026-01-16"
    }).expect(400);

    const list = await manager.get("/api/v1/expenses").expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.rows[0]).toMatchObject({ category: "Stationery", vendor_name: "Global supplies" });

    const found = await manager.get("/api/v1/expenses?q=electricity").expect(200);
    expect(found.body.rows.map((row) => row.id)).toEqual([created.body.id]);
    const byVendor = await manager.get("/api/v1/expenses?q=metro").expect(200);
    expect(byVendor.body.rows.map((row) => row.id)).toEqual([created.body.id]);

    const updated = await patch(`/expenses/${created.body.id}`, {
      amountPaise: 130000,
      mode: "Cash",
      notes: null
    }).expect(200);
    expect(updated.body).toMatchObject({ amount_paise: 130000, mode: "Cash", notes: null });

    expect((await managerB.get("/api/v1/expenses").expect(200)).body.total).toBe(0);
    await patch(`/expenses/${created.body.id}`, { notes: "Nope" }, managerB, managerBCsrf).expect(404);
    await remove(`/expenses/${created.body.id}`, managerB, managerBCsrf).expect(404);

    await remove(`/vendors/${vendor.body.id}`).expect(200);
    const afterVendorDelete = await manager.get("/api/v1/expenses?q=electricity").expect(200);
    expect(afterVendorDelete.body.rows[0]).toMatchObject({ vendor_id: null, vendor_name: null });

    await remove(`/expenses/${created.body.id}`).expect(200);
    expect(await ctx.prisma.auditLog.count({ where: { action: "expense.create", branchId: branchA.id } })).toBe(2);
    for (const action of ["expense.update", "expense.delete"]) {
      expect(await ctx.prisma.auditLog.count({ where: { action, branchId: branchA.id } })).toBe(1);
    }
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "records expenses with vendor names and keeps branch scope"`

Expected: FAIL — `/api/v1/expenses` returns 404.

- [ ] **Step 3: Write the schemas**

In `api/src/expenses/expenses.schemas.ts`:

```ts
import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const money = z.number().int().min(1, "Amount must be greater than zero");

export const expenseQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const expenseCreateSchema = z
  .object({
    category: z.string().trim().min(1, "Category is required").max(80),
    vendorId: z.number().int().positive().nullable().optional(),
    amountPaise: money,
    date: dateString,
    mode: z.string().trim().max(40).nullable().optional(),
    notes: optionalText(2000)
  })
  .strict();

export const expenseUpdateSchema = expenseCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type ExpenseQuery = z.infer<typeof expenseQuerySchema>;
export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;
```

- [ ] **Step 4: Write the serializer**

In `api/src/expenses/expenses.serializers.ts`:

```ts
import { isoDate } from "../common/dates.js";
import type { Expense, Vendor } from "../generated/prisma/client.js";

type ExpenseWithVendor = Expense & { vendor: Pick<Vendor, "name"> | null };

export function serializeExpense(row: ExpenseWithVendor) {
  return {
    id: row.id,
    branch_id: row.branchId,
    category: row.category,
    vendor_id: row.vendorId,
    vendor_name: row.vendor?.name ?? null,
    amount_paise: row.amountPaise,
    date: isoDate(row.date),
    mode: row.mode,
    notes: row.notes,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString()
  };
}
```

- [ ] **Step 5: Write the service**

In `api/src/expenses/expenses.service.ts`:

- `list`: branch scope plus optional `q` matching `category`, `notes`, or `vendor.name` (case-insensitive). Include `{ vendor: { select: { name: true } } }`; order by `date desc, id desc`; paginate.
- `assertVendor(tx, branchId, vendorId)`: accept a vendor when `id = vendorId` and (`branchId = branchId` or `branchId = null`); otherwise throw `ApiError(400, "VALIDATION_FAILED", "Validation failed", { vendorId: "Choose a vendor in this branch" })`. Call it inside the write transaction whenever `vendorId` is non-null.
- `create`: branch from `resolveBranchId`; `date: dateOnly(input.date)`; `mode: input.mode === undefined ? "Cash" : nullableText(input.mode)`; `createdBy: user.id`; audit `expense.create`.
- `update`: load `{ id, branchId }` or `404`; build an `UncheckedUpdateInput` from the defined fields; validate the new vendor inside the transaction; audit `expense.update`.
- `remove`: load `{ id, branchId }` or `404`; delete; audit `expense.delete`; return `{ deleted: true }`.

- [ ] **Step 6: Write the controller and module**

`api/src/expenses/expenses.controller.ts` uses `@Controller("expenses")` with the same guard/permission pattern as vendors, using `expenses:read` and `expenses:write`. `api/src/expenses/expenses.module.ts` imports `AuthModule`.

- [ ] **Step 7: Register the module and permissions**

- Add `ExpensesModule` to `api/src/app.module.ts`.
- Add `"expenses:read"` and `"expenses:write"` to `GRANTABLE_PERMISSIONS` (manager defaults already contain `expenses:*`).

- [ ] **Step 8: Run test to verify it passes**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "records expenses with vendor names and keeps branch scope"`

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/expenses api/src/app.module.ts api/src/staff/staff.schemas.ts api/test/payroll-expenses-vendors.e2e-spec.ts
git commit -m "feat(api): add expense records"
```

---

### Task 3: Payroll generation and register

**Files:**
- Create: `api/src/payroll/payroll.schemas.ts`
- Create: `api/src/payroll/payroll.serializers.ts`
- Create: `api/src/payroll/payroll.service.ts`
- Create: `api/src/payroll/payroll.controller.ts`
- Create: `api/src/payroll/payroll.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Modify: `api/src/auth/permissions.ts`
- Test: `api/test/payroll-expenses-vendors.e2e-spec.ts`

**Interfaces:**
- Consumes: `monthRange`, `dateOnly`, `todayISO`, `resolveBranchId`, `writeAudit`, `PrismaService`.
- Produces:
  - `payrollQuerySchema` (`month` defaults to the current Asia/Kolkata month), `payrollGenerateSchema`.
  - `serializePayroll(row)` returning `{ id, user_id, name, role, month, base_paise, incentives_paise, deductions_paise, net_paise, status, paid_at }`.
  - `PayrollService` methods: `list(user, query)`, `generate(user, input)`; Task 4 adds `update` and `pay`.
  - Routes: `GET /api/v1/payroll`, `POST /api/v1/payroll/generate`.
  - Response: `{ month, rows, summary: { base_paise, incentives_paise, deductions_paise, net_paise } }`.

- [ ] **Step 1: Append the failing tests**

Append these cases inside the same `describe` block:

```ts
  it("generates monthly payroll with converted weekly and daily salaries", async () => {
    const weekly = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "weekly@example.com"
    });
    const daily = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "trainer",
      email: "daily@example.com"
    });
    await ctx.prisma.user.update({
      where: { id: managerUser.id },
      data: { salaryPaise: 5_000_000, salaryPeriod: "month" }
    });
    await ctx.prisma.user.update({
      where: { id: weekly.id },
      data: { salaryPaise: 1_000_001, salaryPeriod: "week" }
    });
    await ctx.prisma.user.update({
      where: { id: daily.id },
      data: { salaryPaise: 300_000, salaryPeriod: "day" }
    });

    const generated = await post("/payroll/generate", { month: "2026-01" }).expect(200);
    const rowFor = (userId: number) =>
      generated.body.rows.find((row: { user_id: number }) => row.user_id === userId);
    expect(rowFor(managerUser.id)).toMatchObject({
      base_paise: 5_000_000,
      incentives_paise: 0,
      deductions_paise: 0,
      net_paise: 5_000_000,
      status: "pending",
      paid_at: null
    });
    expect(rowFor(weekly.id)).toMatchObject({ base_paise: 4_333_338, net_paise: 4_333_338 });
    expect(rowFor(daily.id)).toMatchObject({ base_paise: 9_000_000, net_paise: 9_000_000 });
    expect(generated.body.summary).toEqual({
      base_paise: 18_333_338,
      incentives_paise: 0,
      deductions_paise: 0,
      net_paise: 18_333_338
    });

    const second = await post("/payroll/generate", { month: "2026-01" }).expect(200);
    expect(second.body.rows.map((row: { id: number }) => row.id).sort()).toEqual(
      generated.body.rows.map((row: { id: number }) => row.id).sort()
    );
    expect(await ctx.prisma.payroll.count({ where: { month: "2026-01" } })).toBe(6);
  });

  it("deducts absent days inside the month only", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000, salaryPeriod: "month", deductAbsent: true }
    });
    for (const date of ["2026-02-01", "2026-02-15", "2026-02-28", "2026-03-01"]) {
      await ctx.prisma.staffAttendance.create({
        data: { branchId: branchA.id, userId: trainerUser.id, date: dateOnly(date), status: "absent" }
      });
    }
    await ctx.prisma.staffAttendance.create({
      data: {
        branchId: branchA.id,
        userId: trainerUser.id,
        date: dateOnly("2026-02-10"),
        status: "leave"
      }
    });

    const generated = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );
    expect(row).toMatchObject({
      base_paise: 300_000,
      deductions_paise: 30_000,
      net_paise: 270_000
    });
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "generates monthly payroll with converted weekly and daily salaries"`

Expected: FAIL — `/api/v1/payroll/generate` returns 404.

- [ ] **Step 3: Write the schemas**

In `api/src/payroll/payroll.schemas.ts`:

```ts
import { z } from "zod";
import { todayISO } from "../common/dates.js";

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");
const money = z.number().int().min(0);

export const payrollQuerySchema = z
  .object({ month: monthString.default(todayISO().slice(0, 7)) })
  .strict();

export const payrollGenerateSchema = z.object({ month: monthString }).strict();

export const payrollUpdateSchema = z
  .object({ incentivesPaise: money.optional(), deductionsPaise: money.optional() })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type PayrollQuery = z.infer<typeof payrollQuerySchema>;
export type PayrollGenerateInput = z.infer<typeof payrollGenerateSchema>;
export type PayrollUpdateInput = z.infer<typeof payrollUpdateSchema>;
```

- [ ] **Step 4: Write the serializer**

In `api/src/payroll/payroll.serializers.ts`:

```ts
import { isoDate } from "../common/dates.js";
import type { Payroll, User } from "../generated/prisma/client.js";

type PayrollWithUser = Payroll & { user: Pick<User, "name" | "role"> };

export function serializePayroll(row: PayrollWithUser) {
  return {
    id: row.id,
    user_id: row.userId,
    name: row.user.name,
    role: row.user.role,
    month: row.month,
    base_paise: row.basePaise,
    incentives_paise: row.incentivesPaise,
    deductions_paise: row.deductionsPaise,
    net_paise: row.netPaise,
    status: row.status,
    paid_at: row.paidAt ? isoDate(row.paidAt) : null
  };
}
```

- [ ] **Step 5: Write the payroll service**

In `api/src/payroll/payroll.service.ts`:

- `monthlyBase(paise, period)`: `week` returns `Math.round((paise * 52) / 12)`; `day` returns `paise * 30`; `month`, `session`, `hour`, and null/unknown return `paise`. Add the one-line comment: `// session/hour have no conversion data; treat them as monthly.`
- `list`: resolve the branch; `findMany({ where: { month: query.month, user: { branchId } }, include: { user: { select: { name: true, role: true } } }, orderBy: { user: { name: "asc" } } })`. Return `{ month, rows: rows.map(serializePayroll), summary }`, where `summary` sums the four paise fields with `reduce`.
- `generate`: resolve the branch and `monthRange(input.month)`. Load active users in the branch (`id`, `salaryPaise`, `salaryPeriod`, `deductAbsent`). Group `staffAttendance` by `userId` where `branchId`, `status: "absent"`, `date` between `dateOnly(from)` and `dateOnly(to)`, and `userId in` the staff ids; read `_count._all`.
- Inside one `$transaction`, for each user: read the existing `payroll` row for `(userId, month)`; skip when `status === "paid"`; compute `base`, then `deductions = user.deductAbsent ? Math.round((base * absentDays) / 30) : 0`; preserve an existing pending row's `incentivesPaise`; `net = Math.max(0, base + incentives - deductions)`.
- For an existing pending row use `updateMany({ where: { id, status: "pending" }, data: { basePaise: base, deductionsPaise: deductions, netPaise: net } })` so a row paid concurrently is not changed. For a missing row use `create` with `incentivesPaise: 0`, `deductionsPaise: deductions`, `status: "pending"`.
- Audit `payroll.generate` once inside the transaction with `{ month, staff: staff.length }`. Return `this.list(user, { month: input.month })`.

- [ ] **Step 6: Write the controller and module**

`api/src/payroll/payroll.controller.ts` uses `@Controller("payroll")`, `@UseGuards(SessionGuard, PermissionGuard)`, `payroll:read` for `GET`, and `payroll:write` plus `CsrfGuard` for the write routes. `POST generate` uses `@HttpCode(200)`.

`api/src/payroll/payroll.module.ts` imports `AuthModule`.

- [ ] **Step 7: Register the module and permissions**

- Add `PayrollModule` to `api/src/app.module.ts`.
- Add `"payroll:read"` and `"payroll:write"` to `GRANTABLE_PERMISSIONS`.
- Add `"payroll:*"` to the manager defaults in `api/src/auth/permissions.ts`.

- [ ] **Step 8: Run tests to verify they pass**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "payroll"`

Expected: both payroll cases PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/payroll api/src/app.module.ts api/src/staff/staff.schemas.ts api/src/auth/permissions.ts api/test/payroll-expenses-vendors.e2e-spec.ts
git commit -m "feat(api): generate monthly payroll"
```

---

### Task 4: Payroll edits, payment and boundaries

**Files:**
- Modify: `api/src/payroll/payroll.service.ts`
- Modify: `api/src/payroll/payroll.controller.ts`
- Test: `api/test/payroll-expenses-vendors.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `PayrollService.update(user, id, input)` and `PayrollService.pay(user, id)`.
  - Routes: `PATCH /api/v1/payroll/:id`, `POST /api/v1/payroll/:id/pay` (HTTP 200).
  - Both return the serialized payroll row; both return `409 PAYROLL_PAID` for a paid row and `404 NOT_FOUND` outside the branch.

- [ ] **Step 1: Append the failing tests**

Append these cases inside the same `describe` block:

```ts
  it("edits pending payroll, pays it, and leaves paid rows immutable", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000, salaryPeriod: "month", deductAbsent: true }
    });
    await ctx.prisma.staffAttendance.create({
      data: {
        branchId: branchA.id,
        userId: trainerUser.id,
        date: dateOnly("2026-02-05"),
        status: "absent"
      }
    });
    const generated = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );

    const updated = await patch(`/payroll/${row.id}`, {
      incentivesPaise: 50_000,
      deductionsPaise: 40_000
    }).expect(200);
    expect(updated.body).toMatchObject({
      base_paise: 300_000,
      incentives_paise: 50_000,
      deductions_paise: 40_000,
      net_paise: 310_000,
      status: "pending"
    });

    const paid = await post(`/payroll/${row.id}/pay`, {}).expect(200);
    expect(paid.body).toMatchObject({ status: "paid", paid_at: todayISO() });

    const refused = await patch(`/payroll/${row.id}`, { incentivesPaise: 1 }).expect(409);
    expect(refused.body.error.code).toBe("PAYROLL_PAID");
    const refusedPay = await post(`/payroll/${row.id}/pay`, {}).expect(409);
    expect(refusedPay.body.error.code).toBe("PAYROLL_PAID");

    const again = await post("/payroll/generate", { month: "2026-02" }).expect(200);
    expect(
      again.body.rows.find((entry: { user_id: number }) => entry.user_id === trainerUser.id)
    ).toMatchObject({
      id: row.id,
      base_paise: 300_000,
      incentives_paise: 50_000,
      deductions_paise: 40_000,
      net_paise: 310_000,
      status: "paid",
      paid_at: todayISO()
    });

    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.generate", branchId: branchA.id } })).toBe(2);
    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.update", branchId: branchA.id } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: "payroll.pay", branchId: branchA.id } })).toBe(1);
  });

  it("enforces payroll, expense and vendor permissions and branch scope", async () => {
    await ctx.prisma.user.update({
      where: { id: trainerUser.id },
      data: { salaryPaise: 300_000 }
    });
    const generated = await post("/payroll/generate", { month: "2026-03" }).expect(200);
    const row = generated.body.rows.find(
      (entry: { user_id: number }) => entry.user_id === trainerUser.id
    );
    await post("/vendors", { name: "Metro Power" }).expect(201);

    for (const agent of [desk, trainer]) {
      await agent.get("/api/v1/payroll").expect(403);
      await agent.get("/api/v1/expenses").expect(403);
      await agent.get("/api/v1/vendors").expect(403);
    }
    await desk
      .post("/api/v1/payroll/generate")
      .set("x-csrf-token", deskCsrf)
      .send({ month: "2026-03" })
      .expect(403);
    await desk
      .post("/api/v1/expenses")
      .set("x-csrf-token", deskCsrf)
      .send({ category: "X", amountPaise: 1, date: "2026-03-01" })
      .expect(403);
    await trainer
      .post("/api/v1/vendors")
      .set("x-csrf-token", trainerCsrf)
      .send({ name: "X" })
      .expect(403);
    await trainer
      .patch(`/api/v1/payroll/${row.id}`)
      .set("x-csrf-token", trainerCsrf)
      .send({ incentivesPaise: 1 })
      .expect(403);

    const branchBView = await managerB.get("/api/v1/payroll?month=2026-03").expect(200);
    expect(branchBView.body.rows).toEqual([]);
    await patch(`/payroll/${row.id}`, { incentivesPaise: 1 }, managerB, managerBCsrf).expect(404);
    await post(`/payroll/${row.id}/pay`, {}, managerB, managerBCsrf).expect(404);

    expect((await manager.get("/api/v1/payroll?month=2026-03").expect(200)).body.rows).toHaveLength(4);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts -t "edits pending payroll"`

Expected: FAIL — `PATCH /api/v1/payroll/:id` returns 404.

- [ ] **Step 3: Implement update and pay**

In `api/src/payroll/payroll.service.ts`:

- `update`: `findFirst({ where: { id, user: { branchId } }, include: { user: { select: { name: true, role: true } } } })`; `404` when absent; throw `new ApiError(409, "PAYROLL_PAID", "Paid payroll rows cannot be changed.")` when `status === "paid"`. Keep unchanged values for fields the input omits; `net = Math.max(0, base + incentives - deductions)`; update inside a transaction with audit `payroll.update`; return `serializePayroll(updatedRow)`.
- `pay`: load the same way; `404` when absent; `409 PAYROLL_PAID` when already paid; update `{ status: "paid", paidAt: dateOnly(todayISO()) }` in a transaction with audit `payroll.pay`; return the serialized row.

- [ ] **Step 4: Add the controller routes**

In `api/src/payroll/payroll.controller.ts`:

- `@Patch(":id")` with `payroll:write` and `CsrfGuard`.
- `@Post(":id/pay")` with `@HttpCode(200)`, `payroll:write`, and `CsrfGuard`.
- Validate bodies with `ZodValidationPipe(payrollUpdateSchema)`; the pay route takes no body.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm --prefix api test -- test/payroll-expenses-vendors.e2e-spec.ts`

Expected: all eight cases PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/payroll api/test/payroll-expenses-vendors.e2e-spec.ts
git commit -m "feat(api): edit and pay payroll rows"
```

---

### Task 5: Vendor screen

**Files:**
- Create: `frontend/src/app/(app)/expenses/vendors/page.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces: `VendorJson`, `VendorListResponse`; the `/expenses/vendors` route and a Vendors nav item guarded by `vendors:read`.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface VendorJson {
  [key: string]: unknown;
  id: number;
  branch_id: number | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  gst_no: string | null;
  created_at: string;
}

export interface VendorListResponse {
  rows: VendorJson[];
  total: number;
  page: number;
  limit: number;
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/expenses/vendors/page.tsx`:

```tsx
import { RecordTable } from "@/components/records/record-table";
import { apiGetServer } from "@/lib/api-server";
import type { VendorListResponse } from "@/lib/types";

export default async function VendorsPage() {
  const data = await apiGetServer<VendorListResponse>("/vendors?page=1&limit=25");
  return (
    <RecordTable
      endpoint="/vendors"
      title="Vendors"
      singular="Vendor"
      initialData={data}
      writePermission="vendors:write"
      searchPlaceholder="Search name, phone, email or GST"
      columns={[
        { key: "name", label: "Name" },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email" },
        { key: "gst_no", label: "GST number" }
      ]}
      fields={[
        { name: "name", label: "Vendor name", type: "text", required: true },
        { name: "phone", label: "Phone", type: "text" },
        { name: "email", label: "Email", type: "text" },
        { name: "address", label: "Address", type: "textarea" },
        { name: "gstNo", label: "GST number", type: "text", rowKey: "gst_no" }
      ]}
    />
  );
}
```

- [ ] **Step 3: Add the navigation item**

In the `Payroll & expenses` group in `frontend/src/lib/navigation.ts`, add:

```ts
{ label: "Vendors", href: "/expenses/vendors", phase: "3b", permission: "vendors:read" }
```

- [ ] **Step 4: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/expenses/vendors`.

- [ ] **Step 5: Commit**

```bash
git add "frontend/src/app/(app)/expenses/vendors/page.tsx" frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add the vendor list screen"
```

---

### Task 6: Expense register screen

**Files:**
- Create: `frontend/src/app/(app)/expenses/page.tsx`
- Create: `frontend/src/components/expenses/expense-table.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces: `ExpenseJson`, `ExpensesResponse`; `ExpenseTable` with props `{ initialData: ExpensesResponse; vendors: Array<{ id: number; name: string }> }`; the `/expenses` route.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface ExpenseJson {
  [key: string]: unknown;
  id: number;
  branch_id: number;
  category: string;
  vendor_id: number | null;
  vendor_name: string | null;
  amount_paise: number;
  date: string;
  mode: string | null;
  notes: string | null;
  created_by: number | null;
  created_at: string;
}

export interface ExpensesResponse {
  rows: ExpenseJson[];
  total: number;
  page: number;
  limit: number;
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/expenses/page.tsx`:

```tsx
import { ExpenseTable } from "@/components/expenses/expense-table";
import { apiGetServer } from "@/lib/api-server";
import type { ExpensesResponse, VendorListResponse } from "@/lib/types";

export default async function ExpensesPage() {
  const [data, vendors] = await Promise.all([
    apiGetServer<ExpensesResponse>("/expenses?page=1&limit=25"),
    apiGetServer<VendorListResponse>("/vendors?page=1&limit=200")
  ]);
  return (
    <ExpenseTable
      initialData={data}
      vendors={vendors.rows.map(({ id, name }) => ({ id, name }))}
    />
  );
}
```

- [ ] **Step 3: Write the expense table**

Create `frontend/src/components/expenses/expense-table.tsx` as a client component. Follow `RecordTable` for the list, search, pagination, delete dialog, and error rendering, with these specifics:

- Props: `{ initialData: ExpensesResponse; vendors: Array<{ id: number; name: string }> }`.
- `canWrite = can(user, "expenses:write")`; `todayISO` comes from `@/lib/format`.
- Query key `["expenses", page, appliedQ]`; fetch `` `/expenses?${params}` `` with `page`, `limit=25`, and optional `q`.
- Form state: `{ category: string; vendorId: string; amountPaise: number; date: string; mode: string; notes: string }`. The vendor sentinel is `"none"`; modes are `Cash`, `Online`, `Credit Card`, `Debit Card`, `Paytm`.
- New-expense defaults: category `""`, vendorId `"none"`, amountPaise `0`, date `todayISO()`, mode `"Cash"`, notes `""`.
- Edit maps `vendor_id == null ? "none" : String(vendor_id)`, `mode ?? "Cash"`, `notes ?? ""`.
- Save payload: `{ category: form.category.trim(), vendorId: form.vendorId === "none" ? null : Number(form.vendorId), amountPaise: form.amountPaise, date: form.date, mode: form.mode, notes: form.notes }`. `POST /expenses` for create, `PATCH /expenses/:id` for edit. After success: toast, close dialog, invalidate `["expenses"]`, `router.refresh()`.
- Delete: `DELETE /expenses/:id`, then the same invalidation.
- Table columns: Date (`formatDate`), Category, Vendor (`vendor_name ?? "—"`), Mode, Amount (`formatINR`), Notes, Actions when `canWrite`.
- Dialog fields: category text (required), vendor select, amount `MoneyInput`, date input `type="date"`, mode select, notes textarea.
- Title `Expenses`; empty state `No expenses yet.`

- [ ] **Step 4: Add the navigation permission**

In `frontend/src/lib/navigation.ts`, add `permission: "expenses:read"` to the Expenses item.

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/expenses`.

- [ ] **Step 6: Commit**

```bash
git add "frontend/src/app/(app)/expenses/page.tsx" frontend/src/components/expenses/expense-table.tsx frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add the expense register"
```

---

### Task 7: Payroll register screen

**Files:**
- Create: `frontend/src/app/(app)/payroll/page.tsx`
- Create: `frontend/src/components/payroll/payroll-table.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces: `PayrollRow`, `PayrollSummary`, `PayrollResponse`; `PayrollTable` with props `{ initialData: PayrollResponse }`; the `/payroll` route.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface PayrollRow {
  id: number;
  user_id: number;
  name: string;
  role: string;
  month: string;
  base_paise: number;
  incentives_paise: number;
  deductions_paise: number;
  net_paise: number;
  status: "pending" | "paid";
  paid_at: string | null;
}

export interface PayrollSummary {
  base_paise: number;
  incentives_paise: number;
  deductions_paise: number;
  net_paise: number;
}

export interface PayrollResponse {
  month: string;
  rows: PayrollRow[];
  summary: PayrollSummary;
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/payroll/page.tsx`:

```tsx
import { PayrollTable } from "@/components/payroll/payroll-table";
import { apiGetServer } from "@/lib/api-server";
import type { PayrollResponse } from "@/lib/types";

export default async function PayrollPage() {
  const data = await apiGetServer<PayrollResponse>("/payroll");
  return <PayrollTable initialData={data} />;
}
```

- [ ] **Step 3: Write the payroll table**

Create `frontend/src/components/payroll/payroll-table.tsx` as a client component:

- Props: `{ initialData: PayrollResponse }`; state `month` starts at `initialData.month`; `drafts` is `Record<number, { incentivesPaise: number; deductionsPaise: number }>`.
- `canWrite = can(user, "payroll:write")`.
- Query key `["payroll", month]`; fetch `` `/payroll?month=${encodeURIComponent(month)}` ``; keep `initialData` only for the initial month; use `placeholderData: (previous) => previous`.
- Generate mutation: `apiSend<PayrollResponse>("/payroll/generate", { csrfToken, body: { month } })`; on success set the query data, clear drafts, toast `Payroll generated`, `router.refresh()`.
- Save mutation (one row): `PATCH /payroll/:id` with `{ incentivesPaise, deductionsPaise }`, using the draft when present and the row values otherwise; clear that draft, invalidate `["payroll"]`, `router.refresh()`, toast `Payroll saved`.
- Pay mutation: `POST /payroll/:id/pay`; invalidate, refresh, toast `Payroll paid`.
- Header: title `Payroll`, month input `type="month"`, Generate button for `canWrite`, disabled while generating.
- Table columns: Staff (name), Role, Base (`formatINR(row.base_paise)`), Incentives and Deductions (`MoneyInput` for pending rows when `canWrite`, `formatINR` otherwise), Net (`formatINR`), Status (Badge), Actions.
- Actions per pending row when `canWrite`: Save (disabled unless a draft exists) and Pay. Paid rows show no actions.
- Totals: four cards or a four-column footer showing `data.summary` with labels Base, Incentives, Deductions, Net.
- Empty state: `No payroll rows for this month. Generate payroll to create them.`

- [ ] **Step 4: Add the navigation permission**

In `frontend/src/lib/navigation.ts`, add `permission: "payroll:read"` to the Payroll item.

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/payroll`.

- [ ] **Step 6: Commit**

```bash
git add "frontend/src/app/(app)/payroll/page.tsx" frontend/src/components/payroll/payroll-table.tsx frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add the payroll register"
```

---

### Task 8: Exit evidence and browser walkthrough

**Files:**
- Modify: `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`

**Interfaces:**
- Consumes every route and screen from Tasks 1–7 and the local dev database seeded by `api/prisma/seed.ts` (`admin@ydl.local`, `narayan@ydl.local`, `sonam@ydl.local`, password `admin123`). A `manager@ydl.local` account exists locally; if its password is unknown, the owner resets it through `/staff` before the manager checks.

- [ ] **Step 1: Run the full suite**

Run:

```bash
npm --prefix api test && npm test && npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack
```

Expected: all API tests pass (including the 8 new cases), the legacy suite passes, and typecheck/lint/build pass. Record the actual counts.

- [ ] **Step 2: Start the local stack**

```bash
docker start phase-3-reports-settings-postgres-1 phase-3-reports-settings-redis-1
npm --prefix api run build
npm --prefix api start > /tmp/opencode/slice2-api.log 2>&1 &
npm --prefix frontend start -- -p 3101 > /tmp/opencode/slice2-web.log 2>&1 &
```

Wait until `http://localhost:3101/login` responds. Record the PIDs and stop both servers before finishing.

- [ ] **Step 3: Walk the routes in a browser**

Open `http://localhost:3101` and check:

| Account | Check |
|---|---|
| Unauthenticated | `/payroll`, `/expenses`, `/expenses/vendors` redirect to `/login` |
| `admin@ydl.local` | `/staff` → edit a trainer: salary `30000`, period `month`, deduct absent on; save |
| `admin@ydl.local` | `/payroll` → Generate creates the row; edit incentives `500`, deductions `200`, Save; Net shows the updated amount; Pay marks it Paid; refresh keeps Paid |
| `admin@ydl.local` | `/expenses/vendors` → create `Metro Power`; row appears; edit and delete work |
| `admin@ydl.local` | `/expenses` → create an expense against `Metro Power`; row shows vendor name and INR amount; edit and delete work |
| `manager@ydl.local` | `/payroll`, `/expenses`, `/expenses/vendors` load; the Payroll & expenses nav group is visible |
| `sonam@ydl.local` (front desk) | each of the three routes returns the 403 page; the nav group is absent |
| `narayan@ydl.local` (trainer) | each of the three routes returns the 403 page; the nav group is absent |

- [ ] **Step 4: Record the evidence**

Append to `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`:

```markdown
## Slice 2: Payroll, expenses, vendors

Completed 2026-11-11.

### Scope shipped

- Monthly payroll generation from active staff salary, weekly/day conversion, and absent-day deduction.
- Pending payroll edits, payment, paid-row immutability, and the payroll register.
- Expense records with vendor, date, mode, notes, money, and branch scope.
- Vendor management including global vendor reads.
- Permissions `payroll:read/write`, `expenses:read/write`, `vendors:read/write`; manager defaults include payroll.
- Three screens: `/payroll`, `/expenses`, `/expenses/vendors`.

### Files added

- `api/src/vendors/*`
- `api/src/expenses/*`
- `api/src/payroll/*`
- `api/test/payroll-expenses-vendors.e2e-spec.ts`
- `frontend/src/app/(app)/payroll/page.tsx`
- `frontend/src/app/(app)/expenses/page.tsx`
- `frontend/src/app/(app)/expenses/vendors/page.tsx`
- `frontend/src/components/payroll/payroll-table.tsx`
- `frontend/src/components/expenses/expense-table.tsx`

### Files modified

- `api/src/app.module.ts` — register the three modules.
- `api/src/staff/staff.schemas.ts` — grantable permissions.
- `api/src/auth/permissions.ts` — manager payroll default.
- `frontend/src/lib/navigation.ts` — permissions and the Vendors item.
- `frontend/src/lib/types.ts` — payroll, expense and vendor types.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | FILL: test files and test counts |
| Legacy | `npm test` | FILL |
| Frontend types | `npm --prefix frontend run typecheck` | FILL |
| Frontend lint | `npm --prefix frontend run lint` | FILL |
| Frontend build | `npm --prefix frontend run build -- --webpack` | FILL; routes `/payroll`, `/expenses`, `/expenses/vendors` emitted |

### Browser walkthrough

FILL the table from Step 3 with PASS/FAIL per row.

### Notes

- No schema migration was written or run.
- No dependency was added.
- Regenerating payroll recalculates base and absent-day deduction for pending rows; incentives are preserved and paid rows are untouched.
- Payroll pays every active user in the branch, including the owner, matching the legacy register.
```

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/plans/2026-11-11-phase-3b-evidence.md
git commit -m "docs: record the Phase 3b payroll slice exit"
```

---

## Self-Review

- Spec coverage: payroll generation/editing/payment, expenses, vendors, permissions, three screens, nav, exit test and evidence all map to Tasks 1–8.
- Interfaces are consistent: `payrollQuerySchema.month` is a required string after the default; `serializePayroll` includes `user`; all list shapes match the frontend types.
- The five Review Focus items each have a named test in Tasks 2–4.
- Frontend verification is typecheck/lint/build plus the Task 8 browser walkthrough; there is no frontend test framework.

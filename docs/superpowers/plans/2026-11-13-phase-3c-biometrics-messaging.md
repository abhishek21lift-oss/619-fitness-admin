# Phase 3c Slice 2 — Biometrics and Messaging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the biometrics settings/devices and SMS/email settings, balance, recharge, bulk, and outbox screens on the existing schema, with no provider connection.

**Architecture:** Two new Nest modules over the existing `Setting`, `BiometricDevice`, `SmsRecharge`, and `Message` tables. Settings are read-modify-write JSON in `settings` (`fc_settings`, `biometric_extended`, `sms_activation`, `dlt_otp`, `email_settings`), preserving unknown keys. Bulk SMS reuses the notification recipient query through a shared helper. The existing outbox is the only message store; every row stays `local-outbox`.

**Tech Stack:** NestJS 11, Prisma, Zod, Vitest/Supertest, Next.js App Router, TanStack Query, shadcn/ui.

**Spec:** `docs/superpowers/specs/2026-11-13-phase-3c-store-biometrics-messaging-design.md`

## Global Constraints

- No schema migration and no new runtime dependency.
- Money is integer paise; dates are ISO `YYYY-MM-DD`; timestamps are ISO strings.
- Branch scope comes from `resolveBranchId(user)`, never from a body.
- Every write is audited in the same transaction.
- Missing or cross-branch rows return `404 NOT_FOUND`; missing permission returns `403 PERMISSION_DENIED`.
- The legacy JSON keys are the source of truth; keep their exact snake_case names and defaults.
- Every queued message uses provider `local-outbox`; no SMS, SMTP, or device connection is attempted.
- Permission pairs: `biometrics:read/write` and `sms:read/write`; managers have write, front desk has neither.
- Lists return `{ rows, total, page, limit }` where paged, or `{ rows }` for bounded registers.

## Review Focus

- PATCH biometrics settings must preserve unrelated `fc_settings` keys; test in Task 2.
- Bulk SMS must not relabel older queued notification rows; test in Task 3.
- Credits and balance are branch-scoped and may go negative; test in Task 3.
- A service id from another branch and a cross-branch device id must be rejected; tests in Tasks 2 and 3.
- OTP bounds and invalid email recipients must return 400, not 500; tests in Tasks 3 and 4.

---

### Task 1: Shared notification recipient helper

**Files:**
- Create: `api/src/notifications/recipients.ts`
- Modify: `api/src/notifications/notifications.service.ts`
- Test: `api/test/notifications.e2e-spec.ts` (existing suite must stay green)

**Interfaces:**
- Consumes: `PrismaService`, `Prisma`, `NotificationInput["group"]`.
- Produces:
  - `recipientConditions(branchId: number, group: NotificationInput["group"], serviceId?: number): Prisma.Sql[]`
  - `findRecipients(prisma: PrismaService, branchId: number, group: NotificationInput["group"], serviceId?: number): Promise<Array<{ id: number; firstName: string; phone: string | null }>>`

- [ ] **Step 1: Extract the helper**

Move the body of `recipientConditions` from `notifications.service.ts` verbatim into `recipients.ts`. Add `findRecipients` that runs the existing raw query:

```ts
export async function findRecipients(
  prisma: PrismaService,
  branchId: number,
  group: NotificationInput["group"],
  serviceId?: number
) {
  return prisma.$queryRaw<Array<{ id: number; firstName: string; phone: string | null }>>(Prisma.sql`
    SELECT c.id, c.first_name AS "firstName", c.phone
    FROM clients c
    WHERE ${Prisma.join(recipientConditions(branchId, group, serviceId), " AND ")}
    ORDER BY c.id ASC
  `);
}
```

- [ ] **Step 2: Use it in `NotificationsService.queue`**

Replace the local function and the inline `$queryRaw` with `findRecipients(this.prisma, branchId, input.group, input.serviceId)`. Keep the transaction, audit, and `{{name}}` replacement unchanged.

- [ ] **Step 3: Run the existing suite**

Run: `npm --prefix api test -- test/notifications.e2e-spec.ts`
Expected: all notification tests pass, including the four `it.each` group cases and the service filter.

- [ ] **Step 4: Commit**

```bash
git add api/src/notifications/recipients.ts api/src/notifications/notifications.service.ts
git commit -m "refactor(notifications): share the recipient query"
```

---

### Task 2: Biometrics API

**Files:**
- Create: `api/src/biometrics/biometrics.schemas.ts`
- Create: `api/src/biometrics/biometrics.serializers.ts`
- Create: `api/src/biometrics/biometrics.service.ts`
- Create: `api/src/biometrics/biometrics.controller.ts`
- Create: `api/src/biometrics/biometrics.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/biometrics.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `writeAudit`, `PrismaService`, `ZodValidationPipe`, `SessionGuard`, `PermissionGuard`, `CsrfGuard`, `RequirePermission`.
- Produces:
  - `biometricsSettingsSchema`
  - `biometricDeviceCreateSchema`
  - `BiometricsService.get(user)` → `{ basic, extended, devices }`
  - `BiometricsService.updateSettings(user, input)` → `{ basic, extended }`
  - `BiometricsService.createDevice(user, input)` → device
  - `BiometricsService.deleteDevice(user, id)` → `void`
  - `GET /api/v1/biometrics`, `PATCH /api/v1/biometrics/settings`, `POST /api/v1/biometrics/devices`, `DELETE /api/v1/biometrics/devices/:id`

- [ ] **Step 1: Write the failing tests**

Create `api/test/biometrics.e2e-spec.ts` with this setup:

```ts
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
```

Run: `npm --prefix api test -- test/biometrics.e2e-spec.ts`
Expected: FAIL with `Cannot GET /api/v1/biometrics`.

- [ ] **Step 2: Add the schemas**

`biometrics.schemas.ts`:

```ts
import { z } from "zod";

const bool = z.boolean().optional();
const text = (max: number) => z.string().trim().max(max).optional();

const basicSchema = z
  .object({
    has_biometric: bool,
    essl_server: text(120),
    biometric_serial: text(120),
    biometric_serial_two: text(120),
    enable_pt_biometric: bool,
    biometric_email_alert: bool,
    biometric_alert_email: text(160),
    has_vital: bool,
    vital_device_id: text(120),
    vital_mqtt_client_id: text(120),
    vital_display_message: text(500),
    vital_display_ou_id: text(120)
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

const extendedSchema = z
  .object({
    block_expired: bool,
    checkout_mode: z.enum(["Alternate", "Direct"]).optional(),
    block_balance: bool,
    block_freeze: bool,
    record_checkout: bool,
    stop_staff_duplicate: bool,
    stop_trainer_duplicate: bool,
    personal_training_filter: bool,
    checkout_time: z.number().int().min(0).max(1440).optional(),
    alert_email: text(160)
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const biometricsSettingsSchema = z
  .object({ basic: basicSchema.optional(), extended: extendedSchema.optional() })
  .strict()
  .refine((input) => input.basic !== undefined || input.extended !== undefined, "Provide basic or extended settings");

export const biometricDeviceCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    serialNumber: z.string().trim().max(120).nullable().optional(),
    deviceType: z.string().trim().max(60).optional(),
    server: z.string().trim().max(60).optional()
  })
  .strict();

export type BiometricsSettingsInput = z.infer<typeof biometricsSettingsSchema>;
export type BiometricDeviceCreateInput = z.infer<typeof biometricDeviceCreateSchema>;
```

- [ ] **Step 3: Add the serializer and service**

`biometrics.serializers.ts` exports `serializeDevice(row: BiometricDevice)` with `id`, `name`, `serial_number`, `device_type`, `server`, `active`, `created_at`.

`biometrics.service.ts` holds the defaults and read-modify-write:

```ts
const BASIC_DEFAULTS = {
  has_biometric: false,
  essl_server: "EPUSH SERVER",
  biometric_serial: "",
  biometric_serial_two: "",
  enable_pt_biometric: false,
  biometric_email_alert: false,
  biometric_alert_email: "",
  has_vital: false,
  vital_device_id: "",
  vital_mqtt_client_id: "",
  vital_display_message: "",
  vital_display_ou_id: ""
};

const EXTENDED_DEFAULTS = {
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
};
```

Rules:
- `get` reads both setting rows plus `biometricDevice.findMany({ where: { branchId }, orderBy: { id: "desc" } })`.
- `view` merges defaults with stored JSON; booleans use `value === true || value === 1 || value === "1"`; text is trimmed; `checkout_time` is `Math.max(0, Math.floor(Number(value) || 0))`.
- `updateSettings` reads both rows, merges only the provided keys, stores booleans as `1`/`0` and text trimmed, upserts each provided section, writes one audit `biometric.settings` entity `settings`, and returns `{ basic, extended }`.
- `createDevice` writes the row with `deviceType ?? "Attendance"`, `server ?? "ESSL"`, `serialNumber` trimmed or null, and audits `biometric.device.create` entity `biometric_device`.
- `deleteDevice` uses `deleteMany({ where: { id, branchId } })`; if `count === 0` throw 404; audit `biometric.device.delete` in the same transaction.

- [ ] **Step 4: Add the controller and module**

`biometrics.controller.ts`:

```ts
@Controller("biometrics")
@UseGuards(SessionGuard, PermissionGuard)
export class BiometricsController {
  @Get()
  @RequirePermission("biometrics:read")
  get(@Req() req: SessionRequest) { ... }

  @Patch("settings")
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  updateSettings(@Req() req, @Body(new ZodValidationPipe(biometricsSettingsSchema)) body) { ... }

  @Post("devices")
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  createDevice(@Req() req, @Body(new ZodValidationPipe(biometricDeviceCreateSchema)) body) { ... }

  @Delete("devices/:id")
  @RequirePermission("biometrics:write")
  @UseGuards(CsrfGuard)
  deleteDevice(@Req() req, @Param("id", ParseIntPipe) id: number) { ... }
}
```

`biometrics.module.ts` imports `AuthModule`, declares the controller and service. Register `BiometricsModule` in `api/src/app.module.ts` after `StoreModule`.

- [ ] **Step 5: Run the tests**

Run: `npm --prefix api test -- test/biometrics.e2e-spec.ts`
Expected: 5 tests pass.

- [ ] **Step 6: Commit**

```bash
git add api/src/biometrics api/src/app.module.ts api/test/biometrics.e2e-spec.ts
git commit -m "feat(biometrics): add settings and device APIs"
```

---

### Task 3: Messaging SMS API

**Files:**
- Create: `api/src/messaging/messaging.schemas.ts`
- Create: `api/src/messaging/messaging.serializers.ts`
- Create: `api/src/messaging/messaging.service.ts`
- Create: `api/src/messaging/messaging.controller.ts`
- Create: `api/src/messaging/messaging.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/messaging.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `writeAudit`, `PrismaService`, `findRecipients`, `NOTIFICATION_GROUPS`, `serializeMessage`, `kolkataDayStart`, `kolkataDayEnd`.
- Produces:
  - `smsSettingsSchema`, `smsRechargeSchema`, `smsBulkSchema`, `smsHistoryQuerySchema`
  - `MessagingService.get(user)` → `{ sms, email, groups, services }`
  - `MessagingService.updateSmsSettings(user, input)` → `{ activation, dlt_otp }`
  - `MessagingService.recharge(user, input)` → recharge row
  - `MessagingService.bulk(user, input)` → `{ queued }`
  - `MessagingService.smsHistory(user, query)` → `{ rows, total, page, limit }`
  - `GET /api/v1/messaging`, `PATCH /api/v1/messaging/sms/settings`, `POST /api/v1/messaging/sms/recharges`, `POST /api/v1/messaging/sms/bulk`, `GET /api/v1/messaging/sms/history`

- [ ] **Step 1: Write the failing SMS tests**

Create `api/test/messaging.e2e-spec.ts` with this setup:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("messaging", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerId: number;
  let fitnessService: { id: number };
  let yogaService: { id: number };
  let branchBService: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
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
    const managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    managerId = managerUser.id;
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });

    fitnessService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Fitness", active: true }
    });
    yogaService = await ctx.prisma.service.create({
      data: { branchId: branchA.id, name: "Yoga", active: true }
    });
    branchBService = await ctx.prisma.service.create({
      data: { branchId: branchB.id, name: "Branch B service", active: true }
    });

    await makeClient({ firstName: "Aarav", gender: "Male", status: "active" }, [fitnessService.id]);
    await makeClient({ firstName: "Diya", gender: "Female", status: "active" });
    await makeClient({ firstName: "Kabir", gender: "Male", status: "expired" });
    await makeClient({ firstName: "Meera", gender: "Female", status: "enquiry" });
    await makeClient({ firstName: "Rohan", gender: "Male", status: "deleted" });
    await makeClient({ firstName: "Isha", gender: "Female", status: "active" }, [yogaService.id]);

    await ctx.prisma.smsRecharge.create({
      data: { branchId: branchA.id, credits: 100, amountPaise: 50000, reference: "First", createdBy: managerId }
    });
    await ctx.prisma.smsRecharge.create({
      data: { branchId: branchB.id, credits: 50, amountPaise: 25000, reference: "Other" }
    });
    await ctx.prisma.setting.create({
      data: {
        branchId: branchA.id,
        key: "sms_activation",
        value: JSON.stringify({ entity_id: "OLD", custom: "keep" })
      }
    });
    await ctx.prisma.message.createMany({
      data: [
        { branchId: branchA.id, channel: "sms", recipient: "9000000001", status: "queued", provider: "local-outbox", relatedType: "notification", body: "One" },
        { branchId: branchA.id, channel: "sms", recipient: "9000000002", status: "queued", provider: "local-outbox", relatedType: "campaign", body: "Two" },
        { branchId: branchA.id, channel: "sms", recipient: "9000000003", status: "failed", provider: "local-outbox", relatedType: "campaign", body: "Three" },
        { branchId: branchA.id, channel: "email", recipient: "a@example.com", status: "queued", provider: "local-outbox", relatedType: "test", body: "Email" },
        { branchId: branchB.id, channel: "sms", recipient: "9999999999", status: "queued", provider: "local-outbox", relatedType: "notification", body: "Other" }
      ]
    });

    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
  });

  async function makeClient(overrides: Record<string, unknown>, categories?: number[]) {
    const sequence = await ctx.prisma.client.count();
    const client = await ctx.prisma.client.create({
      data: {
        branchId: branchA.id,
        code: `YDL-${String(sequence + 1).padStart(4, "0")}`,
        phone: `98765${String(sequence + 1).padStart(5, "0")}`,
        ...overrides
      }
    });
    if (categories) {
      const plan = await ctx.prisma.membershipPlan.create({
        data: {
          branchId: branchA.id,
          name: `Plan ${client.id}`,
          categoriesJson: categories,
          pricePaise: 100000,
          totalPricePaise: 100000
        }
      });
      await ctx.prisma.subscription.create({
        data: {
          branchId: branchA.id,
          code: `SUB-${client.id}`,
          clientId: client.id,
          planId: plan.id,
          startDate: new Date("2026-01-01T00:00:00Z"),
          endDate: new Date("2026-12-31T00:00:00Z"),
          status: "active"
        }
      });
    }
    return client;
  }
```

Then the SMS tests:

```ts
  it("returns SMS defaults, balance, recharges, history, groups and services", async () => {
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.activation).toEqual({ entity_id: "OLD", sender_id: "", template_id: "" });
    expect(res.body.sms.dlt_otp).toMatchObject({
      operator: "VIL POWER",
      otp_length: 6,
      otp_expiry_minutes: 10,
      otp_message: "Your verification code is {{otp}}. It expires in {{minutes}} minutes."
    });
    expect(res.body.sms.credits).toBe(100);
    expect(res.body.sms.used).toBe(3);
    expect(res.body.sms.balance).toBe(97);
    expect(res.body.sms.recharges.map((row: { reference: string }) => row.reference)).toEqual(["First"]);
    expect(res.body.sms.history).toHaveLength(3);
    expect(res.body.sms.history.every((row: { channel: string }) => row.channel === "sms")).toBe(true);
    expect(res.body.groups).toHaveLength(7);
    expect(res.body.services.map((row: { name: string }) => row.name)).toEqual(["Fitness", "Yoga"]);
    const other = await managerB.get("/api/v1/messaging").expect(200);
    expect(other.body.sms.credits).toBe(50);
    expect(other.body.sms.used).toBe(1);
    expect(other.body.sms.history).toHaveLength(1);
  });

  it("roundtrips SMS settings, preserves unknown keys and audits once", async () => {
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        activation: { entity_id: "ENT-1", sender_id: "SND-1", template_id: "TPL-1" },
        dlt_otp: { operator: "Airtel", otp_length: 8, otp_expiry_minutes: 60, whatsapp_otp: true }
      })
      .expect(200);
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.activation).toEqual({
      entity_id: "ENT-1",
      sender_id: "SND-1",
      template_id: "TPL-1"
    });
    expect(res.body.sms.dlt_otp).toMatchObject({
      operator: "Airtel",
      otp_length: 8,
      otp_expiry_minutes: 60,
      whatsapp_otp: true,
      firebase_otp: false
    });
    const activation = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "sms_activation" } }
    });
    expect(JSON.parse(activation.value)).toMatchObject({ custom: "keep", entity_id: "ENT-1" });
    expect(await ctx.prisma.auditLog.count({ where: { action: "sms.settings" } })).toBe(1);
  });

  it("rejects empty, unknown and out-of-range SMS settings", async () => {
    await manager.patch("/api/v1/messaging/sms/settings").set("x-csrf-token", managerCsrf).send({}).expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ dlt_otp: { otp_length: 3 } })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ dlt_otp: { otp_expiry_minutes: 61 } })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/sms/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ activation: { unknown: "x" } })
      .expect(400);
  });

  it("records a recharge, validates it and audits it", async () => {
    const created = await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 25, amountPaise: 12500, reference: "  UPI  " })
      .expect(201);
    expect(created.body).toMatchObject({ credits: 25, amount_paise: 12500, reference: "UPI" });
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.sms.credits).toBe(125);
    expect(res.body.sms.balance).toBe(122);
    expect(await ctx.prisma.auditLog.count({ where: { action: "sms.recharge" } })).toBe(1);

    await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 0 })
      .expect(400);
    await manager
      .post("/api/v1/messaging/sms/recharges")
      .set("x-csrf-token", managerCsrf)
      .send({ credits: 1, amountPaise: -1 })
      .expect(400);
  });

  it("queues one campaign SMS per recipient without relabeling older rows", async () => {
    const before = await ctx.prisma.message.findFirstOrThrow({
      where: { branchId: branchA.id, channel: "sms", relatedType: "notification" }
    });
    const res = await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", body: "Hi {{name}}, offer today" })
      .expect(201);
    expect(res.body).toEqual({ queued: 3 });

    const rows = await ctx.prisma.message.findMany({
      where: { branchId: branchA.id, channel: "sms", relatedType: "campaign" },
      orderBy: { id: "asc" }
    });
    expect(rows).toHaveLength(5);
    expect(rows.slice(2).map((row) => row.body)).toEqual([
      "Hi Aarav, offer today",
      "Hi Diya, offer today",
      "Hi Isha, offer today"
    ]);
    expect(rows.slice(2).every((row) => row.provider === "local-outbox")).toBe(true);
    expect(rows.slice(2).every((row) => row.status === "queued")).toBe(true);
    expect(await ctx.prisma.message.findUniqueOrThrow({ where: { id: before.id } })).toMatchObject({
      relatedType: "notification"
    });

    const yoga = await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", serviceId: yogaService.id, body: "Yoga only" })
      .expect(201);
    expect(yoga.body).toEqual({ queued: 1 });
    await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", serviceId: branchBService.id, body: "No" })
      .expect(400);
    await manager
      .post("/api/v1/messaging/sms/bulk")
      .set("x-csrf-token", managerCsrf)
      .send({ group: "all_members", body: "" })
      .expect(400);
    const audit = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: "sms.bulk", branchId: branchA.id }
    });
    expect(audit.detailsJson).toMatchObject({ group: "all_members", count: 3 });
  });

  it("filters SMS history by type, status and date", async () => {
    const campaigns = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ relatedType: "campaign" })
      .expect(200);
    expect(campaigns.body.total).toBe(2);
    expect(campaigns.body.rows.every((row: { related_type: string }) => row.related_type === "campaign")).toBe(true);

    const failed = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ status: "failed" })
      .expect(200);
    expect(failed.body.rows).toHaveLength(1);

    const old = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ from: addDays(todayISO(), -60), to: addDays(todayISO(), -30) })
      .expect(200);
    expect(old.body.rows).toEqual([]);

    const paged = await manager
      .get("/api/v1/messaging/sms/history")
      .query({ page: 1, limit: 2 })
      .expect(200);
    expect(paged.body).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(paged.body.rows).toHaveLength(2);
  });

  it("denies front desk on every SMS route", async () => {
    await desk.get("/api/v1/messaging").expect(403);
    await desk.patch("/api/v1/messaging/sms/settings").set("x-csrf-token", deskCsrf).send({ activation: { entity_id: "X" } }).expect(403);
    await desk.post("/api/v1/messaging/sms/recharges").set("x-csrf-token", deskCsrf).send({ credits: 1 }).expect(403);
    await desk.post("/api/v1/messaging/sms/bulk").set("x-csrf-token", deskCsrf).send({ group: "all_members", body: "X" }).expect(403);
    await desk.get("/api/v1/messaging/sms/history").expect(403);
  });
```

Run: `npm --prefix api test -- test/messaging.e2e-spec.ts`
Expected: FAIL with `Cannot GET /api/v1/messaging`.

- [ ] **Step 2: Add the schemas**

`messaging.schemas.ts` holds the SMS parts:

```ts
import { z } from "zod";
import { NOTIFICATION_GROUPS } from "../notifications/notifications.schemas.js";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const GROUP_VALUES = NOTIFICATION_GROUPS.map((group) => group.value) as [
  (typeof NOTIFICATION_GROUPS)[number]["value"],
  ...(typeof NOTIFICATION_GROUPS)[number]["value"][]
];
const text = (max: number) => z.string().trim().max(max).optional();

const activationSchema = z
  .object({ entity_id: text(80), sender_id: text(80), template_id: text(120) })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

const dltOtpSchema = z
  .object({
    operator: text(80),
    entity_id: text(80),
    header_id: text(80),
    template_id: text(120),
    vendor_otp_template_id: text(120),
    vendor_api_key: text(200),
    customer_app_name: text(120),
    customer_app_hash: text(200),
    trainer_app_name: text(120),
    trainer_app_hash: text(200),
    sender_id: text(80),
    otp_message: text(500),
    otp_length: z.number().int().min(4).max(8).optional(),
    otp_expiry_minutes: z.number().int().min(1).max(60).optional(),
    whatsapp_otp: z.boolean().optional(),
    firebase_otp: z.boolean().optional(),
    truecaller: z.boolean().optional(),
    allow_abroad_otp: z.boolean().optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const smsSettingsSchema = z
  .object({ activation: activationSchema.optional(), dlt_otp: dltOtpSchema.optional() })
  .strict()
  .refine((input) => input.activation !== undefined || input.dlt_otp !== undefined, "Provide activation or DLT settings");

export const smsRechargeSchema = z
  .object({
    credits: z.number().int().min(1).max(1_000_000),
    amountPaise: z.number().int().min(0).optional(),
    reference: z.string().trim().max(100).nullable().optional()
  })
  .strict();

export const smsBulkSchema = z
  .object({
    group: z.enum(GROUP_VALUES),
    serviceId: z.number().int().positive().optional(),
    body: z.string().trim().min(1, "Message is required").max(2000)
  })
  .strict();

export const smsHistoryQuerySchema = z
  .object({
    relatedType: z.string().trim().max(40).optional(),
    from: dateString.optional(),
    to: dateString.optional(),
    status: z.enum(["queued", "sent", "failed"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(500).default(100)
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "End date must be on or after the start date" });
    }
  });

export type SmsSettingsInput = z.infer<typeof smsSettingsSchema>;
export type SmsRechargeInput = z.infer<typeof smsRechargeSchema>;
export type SmsBulkInput = z.infer<typeof smsBulkSchema>;
export type SmsHistoryQuery = z.infer<typeof smsHistoryQuerySchema>;
```

- [ ] **Step 3: Add the serializer and service**

`messaging.serializers.ts` exports `serializeRecharge(row: SmsRecharge)` with `id`, `credits`, `amount_paise`, `reference`, `created_at`, and re-exports `serializeMessage` from notifications for controller use.

`messaging.service.ts`:

```ts
const SMS_ACTIVATION_DEFAULTS = { entity_id: "", sender_id: "", template_id: "" };
const DLT_DEFAULTS = {
  operator: "VIL POWER",
  entity_id: "",
  header_id: "",
  template_id: "",
  vendor_otp_template_id: "",
  vendor_api_key: "",
  customer_app_name: "",
  customer_app_hash: "",
  trainer_app_name: "",
  trainer_app_hash: "",
  sender_id: "",
  otp_message: "Your verification code is {{otp}}. It expires in {{minutes}} minutes.",
  otp_length: 6,
  otp_expiry_minutes: 10,
  whatsapp_otp: false,
  firebase_otp: false,
  truecaller: false,
  allow_abroad_otp: false
};
```

Rules:
- `get` reads the six SMS/email settings rows, computes `credits` (sum), `used` (count `channel: "sms"`), `balance = credits - used`, `recharges` (last 50, id desc), `smsHistory` (last 200, id desc), `emailHistory` (last 100, id desc), plus `groups: NOTIFICATION_GROUPS.map(...)` and active branch services ordered by name.
- `updateSmsSettings` read-modify-writes `sms_activation` and `dlt_otp`, preserving unknown keys, storing booleans as `1`/`0`, trimming text, and upserting each provided section in one transaction with audit `sms.settings`.
- `recharge` creates the row with `amountPaise ?? 0`, `reference` trimmed or null, audits `sms.recharge`, returns the serialized row.
- `bulk` validates `serviceId` against active branch services (400 `VALIDATION_FAILED` with `{ serviceId: "Service not found" }`), calls `findRecipients`, creates messages in one transaction with `channel: "sms"`, `subject: "Bulk campaign"`, `body` after `{{name}}` replacement, `status: "queued"`, `provider: "local-outbox"`, `relatedType: "campaign"`, `createdBy`, and audits `sms.bulk` with `{ group, serviceId ?? null, count }`. Return `{ queued: recipients.length }`.
- `smsHistory` builds `{ branchId, channel: "sms", relatedType?, status?, createdAt? }`, runs `findMany` + `count` in a transaction with `skip`/`take`, and returns `{ rows, total, page, limit }`.

- [ ] **Step 4: Add the controller and module**

`messaging.controller.ts`:

```ts
@Controller("messaging")
@UseGuards(SessionGuard, PermissionGuard)
export class MessagingController {
  @Get()
  @RequirePermission("sms:read")
  get(@Req() req: SessionRequest) { ... }

  @Patch("sms/settings")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  updateSmsSettings(@Req() req, @Body(new ZodValidationPipe(smsSettingsSchema)) body) { ... }

  @Post("sms/recharges")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  recharge(@Req() req, @Body(new ZodValidationPipe(smsRechargeSchema)) body) { ... }

  @Post("sms/bulk")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  bulk(@Req() req, @Body(new ZodValidationPipe(smsBulkSchema)) body) { ... }

  @Get("sms/history")
  @RequirePermission("sms:read")
  history(@Req() req, @Query(new ZodValidationPipe(smsHistoryQuerySchema)) query) { ... }
}
```

`messaging.module.ts` imports `AuthModule`, declares the controller and service. Register `MessagingModule` in `api/src/app.module.ts` after `BiometricsModule`.

- [ ] **Step 5: Run the tests**

Run: `npm --prefix api test -- test/messaging.e2e-spec.ts`
Expected: 7 tests pass.

- [ ] **Step 6: Commit**

```bash
git add api/src/messaging api/src/app.module.ts api/test/messaging.e2e-spec.ts
git commit -m "feat(messaging): add SMS settings, balance, bulk and history"
```

---

### Task 4: Messaging email API

**Files:**
- Modify: `api/src/messaging/messaging.schemas.ts`
- Modify: `api/src/messaging/messaging.service.ts`
- Modify: `api/src/messaging/messaging.controller.ts`
- Test: `api/test/messaging.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 3's `MessagingService`, `serializeMessage`.
- Produces:
  - `emailSettingsSchema`, `emailTestSchema`
  - `MessagingService.updateEmailSettings(user, input)` → email settings
  - `MessagingService.sendTestEmail(user, input)` → `{ queued: 1 }`
  - `MessagingService.emailHistory(user)` → `{ rows }`
  - `PATCH /api/v1/messaging/email/settings`, `POST /api/v1/messaging/email/test`, `GET /api/v1/messaging/email/history`

- [ ] **Step 1: Add the failing email tests**

Append to `api/test/messaging.e2e-spec.ts`:

```ts
  it("returns email defaults and branch-scoped history", async () => {
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.email.settings).toEqual({
      hostname: "",
      port: 587,
      security: "TLS (587)",
      username: "",
      sender_name: "",
      sender_email: ""
    });
    expect(res.body.email.history).toHaveLength(1);
    expect(res.body.email.history[0]).toMatchObject({
      channel: "email",
      recipient: "a@example.com",
      related_type: "test"
    });
  });

  it("roundtrips email settings, preserves unknown keys and audits once", async () => {
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({
        hostname: "  smtp.example.com  ",
        port: 465,
        security: "SSL (465)",
        username: "mailer",
        senderName: "Demo Gym",
        senderEmail: "noreply@example.com"
      })
      .expect(200);
    const res = await manager.get("/api/v1/messaging").expect(200);
    expect(res.body.email.settings).toEqual({
      hostname: "smtp.example.com",
      port: 465,
      security: "SSL (465)",
      username: "mailer",
      sender_name: "Demo Gym",
      sender_email: "noreply@example.com"
    });
    const row = await ctx.prisma.setting.findUniqueOrThrow({
      where: { branchId_key: { branchId: branchA.id, key: "email_settings" } }
    });
    expect(JSON.parse(row.value)).toMatchObject({ hostname: "smtp.example.com", port: 465 });
    expect(await ctx.prisma.auditLog.count({ where: { action: "email.settings" } })).toBe(1);
  });

  it("rejects invalid email settings and test recipients", async () => {
    await manager.patch("/api/v1/messaging/email/settings").set("x-csrf-token", managerCsrf).send({}).expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ port: 0 })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ security: "None" })
      .expect(400);
    await manager
      .patch("/api/v1/messaging/email/settings")
      .set("x-csrf-token", managerCsrf)
      .send({ senderEmail: "not-an-email" })
      .expect(400);
    await manager
      .post("/api/v1/messaging/email/test")
      .set("x-csrf-token", managerCsrf)
      .send({ recipient: "not-an-email" })
      .expect(400);
  });

  it("queues a local test email and audits it", async () => {
    const res = await manager
      .post("/api/v1/messaging/email/test")
      .set("x-csrf-token", managerCsrf)
      .send({ recipient: "  ops@example.com  " })
      .expect(201);
    expect(res.body).toEqual({ queued: 1 });
    const row = await ctx.prisma.message.findFirstOrThrow({
      where: { branchId: branchA.id, channel: "email", relatedType: "test" },
      orderBy: { id: "desc" }
    });
    expect(row).toMatchObject({
      recipient: "ops@example.com",
      subject: "Test email",
      body: "This is a local test message. Configure an SMTP provider to deliver it.",
      status: "queued",
      provider: "local-outbox"
    });
    expect(await ctx.prisma.auditLog.count({ where: { action: "email.test" } })).toBe(1);
    const history = await manager.get("/api/v1/messaging/email/history").expect(200);
    expect(history.body.rows).toHaveLength(2);
  });

  it("denies front desk on every email route", async () => {
    await desk.patch("/api/v1/messaging/email/settings").set("x-csrf-token", deskCsrf).send({ hostname: "x" }).expect(403);
    await desk.post("/api/v1/messaging/email/test").set("x-csrf-token", deskCsrf).send({ recipient: "a@example.com" }).expect(403);
    await desk.get("/api/v1/messaging/email/history").expect(403);
  });
```

- [ ] **Step 2: Add the schemas**

Append to `messaging.schemas.ts`:

```ts
const emailText = (max: number) => z.string().trim().max(max).optional();

export const emailSettingsSchema = z
  .object({
    hostname: emailText(160),
    port: z.number().int().min(1).max(65535).optional(),
    security: z.enum(["SSL (465)", "TLS (587)"]).optional(),
    username: emailText(160),
    senderName: emailText(160),
    senderEmail: z.union([z.literal(""), z.email().max(160)]).optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const emailTestSchema = z
  .object({ recipient: z.email("Enter a valid email address").max(160) })
  .strict();

export type EmailSettingsInput = z.infer<typeof emailSettingsSchema>;
export type EmailTestInput = z.infer<typeof emailTestSchema>;
```

- [ ] **Step 3: Add the service methods**

`EMAIL_DEFAULTS = { hostname: "", port: 587, security: "TLS (587)", username: "", sender_name: "", sender_email: "" }`.

- `updateEmailSettings` read-modify-writes `email_settings` (map `senderName` → `sender_name`, `senderEmail` → `sender_email`), preserves unknown keys, audits `email.settings`, returns the view.
- `sendTestEmail` inserts one `Message` with `channel: "email"`, `recipient`, `subject: "Test email"`, the exact legacy body, `status: "queued"`, `provider: "local-outbox"`, `relatedType: "test"`, `createdBy`, audits `email.test`, returns `{ queued: 1 }`.
- `emailHistory` returns `{ rows }` for `channel: "email"` ordered `id desc`, take 100.
- `get` already returns the email settings and history from Task 3; update it to use `EMAIL_DEFAULTS` and include `emailHistory`.

- [ ] **Step 4: Add the controller routes**

```ts
  @Patch("email/settings")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  updateEmailSettings(@Req() req, @Body(new ZodValidationPipe(emailSettingsSchema)) body) { ... }

  @Post("email/test")
  @RequirePermission("sms:write")
  @UseGuards(CsrfGuard)
  sendTestEmail(@Req() req, @Body(new ZodValidationPipe(emailTestSchema)) body) { ... }

  @Get("email/history")
  @RequirePermission("sms:read")
  emailHistory(@Req() req) { ... }
```

- [ ] **Step 5: Run the tests**

Run: `npm --prefix api test -- test/messaging.e2e-spec.ts`
Expected: 12 tests pass.

- [ ] **Step 6: Commit**

```bash
git add api/src/messaging api/test/messaging.e2e-spec.ts
git commit -m "feat(messaging): add email settings, test queue and history"
```

---

### Task 5: Seed demo biometric device and SMS recharge

**Files:**
- Modify: `api/prisma/seed.ts`

**Interfaces:**
- Consumes: the seeded branch and owner user.
- Produces: one device and one recharge on a fresh database; no duplicates on a second run.

- [ ] **Step 1: Add the seed block**

Append before `console.log("Seed complete.")`:

```ts
  const biometricDevice =
    (await prisma.biometricDevice.findFirst({
      where: { branchId: branch.id, name: "Main Gate ESSL" }
    })) ??
    (await prisma.biometricDevice.create({
      data: {
        branchId: branch.id,
        name: "Main Gate ESSL",
        serialNumber: "ESSL-001",
        deviceType: "Attendance",
        server: "ESSL"
      }
    }));

  const demoRecharge = await prisma.smsRecharge.findFirst({
    where: { branchId: branch.id, reference: "Demo recharge" }
  });
  if (!demoRecharge) {
    await prisma.smsRecharge.create({
      data: {
        branchId: branch.id,
        credits: 1000,
        amountPaise: 500000,
        reference: "Demo recharge",
        createdBy: owner.id
      }
    });
  }
```

Use the existing owner variable from the seed; if it is named differently, use the first `owner`/`admin` user already seeded.

- [ ] **Step 2: Run the seed twice**

Run: `npm --prefix api run db:seed && npm --prefix api run db:seed`
Expected: both runs print `Seed complete.` with no unique-constraint error.

- [ ] **Step 3: Verify counts**

Run:

```bash
docker exec phase-3b-community-wallet-postgres-1 psql -U postgres -d ydl -c "select count(*) from biometric_devices where name='Main Gate ESSL'; select count(*) from sms_recharges where reference='Demo recharge';"
```

Expected: `1` and `1`.

- [ ] **Step 4: Commit**

```bash
git add api/prisma/seed.ts
git commit -m "feat(seed): add a demo biometric device and SMS recharge"
```

---

### Task 6: Biometrics screen

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/app/(app)/biometrics/page.tsx`
- Create: `frontend/src/components/biometrics/biometrics-manager.tsx`

**Interfaces:**
- Consumes: `apiGetServer`, `apiGet`, `apiSend`, `useSession`, `can`, `apiErrorText`, shadcn `Table`, `Dialog`, `Card`, `Badge`, `Input`, `Label`, `Button`, `Select`.
- Produces: `/biometrics` with basic settings, extended settings, and a device list with add/remove.

- [ ] **Step 1: Add the frontend types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface BiometricBasicSettings {
  [key: string]: unknown;
  has_biometric: boolean;
  essl_server: string;
  biometric_serial: string;
  biometric_serial_two: string;
  enable_pt_biometric: boolean;
  biometric_email_alert: boolean;
  biometric_alert_email: string;
  has_vital: boolean;
  vital_device_id: string;
  vital_mqtt_client_id: string;
  vital_display_message: string;
  vital_display_ou_id: string;
}

export interface BiometricExtendedSettings {
  [key: string]: unknown;
  block_expired: boolean;
  checkout_mode: "Alternate" | "Direct";
  block_balance: boolean;
  block_freeze: boolean;
  record_checkout: boolean;
  stop_staff_duplicate: boolean;
  stop_trainer_duplicate: boolean;
  personal_training_filter: boolean;
  checkout_time: number;
  alert_email: string;
}

export interface BiometricDeviceJson {
  id: number;
  name: string;
  serial_number: string | null;
  device_type: string | null;
  server: string | null;
  active: boolean;
  created_at: string;
}

export interface BiometricsResponse {
  basic: BiometricBasicSettings;
  extended: BiometricExtendedSettings;
  devices: BiometricDeviceJson[];
}
```

- [ ] **Step 2: Add the page**

`frontend/src/app/(app)/biometrics/page.tsx`:

```tsx
import { BiometricsManager } from "@/components/biometrics/biometrics-manager";
import { apiGetServer } from "@/lib/api-server";
import type { BiometricsResponse } from "@/lib/types";

export default async function BiometricsPage() {
  const data = await apiGetServer<BiometricsResponse>("/biometrics");
  return <BiometricsManager initialData={data} />;
}
```

- [ ] **Step 3: Add the component**

`biometrics-manager.tsx` is a client component. Requirements:
- `canWrite = can(user, "biometrics:write")`.
- Local state for `basic` and `extended`, seeded from props.
- Basic card: checkboxes for `has_biometric`, `enable_pt_biometric`, `biometric_email_alert`, `has_vital`; text inputs for `essl_server`, `biometric_serial`, `biometric_serial_two`, `biometric_alert_email`, `vital_device_id`, `vital_mqtt_client_id`, `vital_display_message`, `vital_display_ou_id`. Save button calls `PATCH /biometrics/settings` with `{ basic }`, toasts "Biometric settings saved", updates state from the response, calls `router.refresh()`.
- Extended card: checkboxes for `block_expired`, `block_balance`, `block_freeze`, `record_checkout`, `stop_staff_duplicate`, `stop_trainer_duplicate`, `personal_training_filter`; a `Select` for `checkout_mode` (`Alternate`, `Direct`); a number input for `checkout_time` (min 0, max 1440); an email input for `alert_email`. Save calls `PATCH /biometrics/settings` with `{ extended }`.
- Devices card: table columns Name, Serial, Type, Server, Added (`formatDateTime(created_at)`); Add device button opens a dialog with `name` (required), `serialNumber`, `deviceType` (default `Attendance`), `server` (default `ESSL`). Submit calls `POST /biometrics/devices`, toasts "Device added", closes, refreshes. Delete icon calls `window.confirm(\`Remove ${device.name} from the local list?\`)` then `DELETE /biometrics/devices/:id`, toasts "Device removed".
- Read-only users see no Save/Add/Delete controls.
- Render API errors with `apiErrorText` in a destructive box.
- The copy must say these are local records and no device connection is attempted.

- [ ] **Step 4: Run the gates**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint`
Expected: both pass.

- [ ] **Step 5: Build and confirm the route**

Run: `npm --prefix frontend run build -- --webpack`
Expected: `/biometrics` appears in the route list.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/types.ts 'frontend/src/app/(app)/biometrics/page.tsx' frontend/src/components/biometrics/biometrics-manager.tsx
git commit -m "feat(web): add the biometrics screen"
```

---

### Task 7: Messaging screen

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Create: `frontend/src/app/(app)/messaging/page.tsx`
- Create: `frontend/src/components/messaging/messaging-manager.tsx`

**Interfaces:**
- Consumes: `apiGetServer`, `apiGet`, `apiSend`, `useSession`, `can`, `apiErrorText`, `formatINR`, `formatDateTime`, `MessageJson`, shadcn `Table`, `Card`, `Input`, `Label`, `Button`, `Select`, `Textarea`, `Badge`, `MoneyInput`.
- Produces: `/messaging` with an SMS section (balance, activation, DLT OTP, bulk, history) and an email section (settings, test, history).

- [ ] **Step 1: Add the frontend types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface SmsActivationJson {
  entity_id: string;
  sender_id: string;
  template_id: string;
}

export interface DltOtpSettingsJson {
  [key: string]: unknown;
  operator: string;
  entity_id: string;
  header_id: string;
  template_id: string;
  vendor_otp_template_id: string;
  vendor_api_key: string;
  customer_app_name: string;
  customer_app_hash: string;
  trainer_app_name: string;
  trainer_app_hash: string;
  sender_id: string;
  otp_message: string;
  otp_length: number;
  otp_expiry_minutes: number;
  whatsapp_otp: boolean;
  firebase_otp: boolean;
  truecaller: boolean;
  allow_abroad_otp: boolean;
}

export interface SmsRechargeJson {
  id: number;
  credits: number;
  amount_paise: number;
  reference: string | null;
  created_at: string;
}

export interface EmailSettingsJson {
  [key: string]: unknown;
  hostname: string;
  port: number;
  security: "SSL (465)" | "TLS (587)";
  username: string;
  sender_name: string;
  sender_email: string;
}

export interface SmsHistoryResponse {
  rows: MessageJson[];
  total: number;
  page: number;
  limit: number;
}

export interface MessagingResponse {
  sms: {
    activation: SmsActivationJson;
    dlt_otp: DltOtpSettingsJson;
    credits: number;
    used: number;
    balance: number;
    recharges: SmsRechargeJson[];
    history: MessageJson[];
  };
  email: {
    settings: EmailSettingsJson;
    history: MessageJson[];
  };
  groups: { value: string; label: string }[];
  services: { id: number; name: string }[];
}
```

- [ ] **Step 2: Add the page**

`frontend/src/app/(app)/messaging/page.tsx`:

```tsx
import { MessagingManager } from "@/components/messaging/messaging-manager";
import { apiGetServer } from "@/lib/api-server";
import type { MessagingResponse } from "@/lib/types";

export default async function MessagingPage() {
  const data = await apiGetServer<MessagingResponse>("/messaging");
  return <MessagingManager initialData={data} />;
}
```

- [ ] **Step 3: Add the component**

`messaging-manager.tsx` is a client component. Requirements:
- `canWrite = can(user, "sms:write")`.
- Keep the full `MessagingResponse` in state. Refetch `/messaging` after a successful write with `queryClient.invalidateQueries` + `router.refresh()`.
- SMS section:
  - Three summary cards: Credits, Used, Balance (`formatINR` is wrong for credits; show plain numbers for credits/used and `formatINR` only for money values such as recharge amount).
  - Activation form: `entity_id`, `sender_id`, `template_id`; Save calls `PATCH /messaging/sms/settings` with `{ activation }`, toast "SMS activation saved".
  - DLT OTP form: text inputs for all 12 text keys, number inputs for `otp_length` (4–8) and `otp_expiry_minutes` (1–60), checkboxes for the four booleans; Save calls `PATCH /messaging/sms/settings` with `{ dlt_otp }`, toast "DLT OTP settings saved". Include the note "No OTP provider is connected."
  - Bulk form: `Select` group from `data.groups`, optional `Select` service from `data.services` with an "All services" option, `Textarea` body (max 2000), Send button calls `POST /messaging/sms/bulk` with `{ group, serviceId?, body }`, toast `${queued} SMS queued in the local outbox`, refreshes.
  - History: filter row with `relatedType` select (`all`, `campaign`, `notification`, `test`) and status select (`all`, `queued`, `sent`, `failed`), calling `GET /messaging/sms/history` with the filters and `limit=200`; table columns Date (`formatDateTime`), Recipient, Subject, Body, Status, Type. Default rows from `data.sms.history`.
- Email section:
  - Settings form: `hostname`, `port` (number), `security` select (`TLS (587)`, `SSL (465)`), `username`, `sender_name`, `sender_email`; Save calls `PATCH /messaging/email/settings` with camelCase `senderName`/`senderEmail`, toast "Email settings saved".
  - Test form: recipient email input, Send test button calls `POST /messaging/email/test`, toast "Test email queued locally".
  - History table: Date, Recipient, Subject, Status, Type from `data.email.history`.
- Read-only users see no Save/Send controls.
- Copy must say every message stays in the local outbox and no SMS/SMTP provider is connected.

- [ ] **Step 4: Run the gates**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint`
Expected: both pass.

- [ ] **Step 5: Build and confirm the route**

Run: `npm --prefix frontend run build -- --webpack`
Expected: `/messaging` appears in the route list.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/types.ts 'frontend/src/app/(app)/messaging/page.tsx' frontend/src/components/messaging/messaging-manager.tsx
git commit -m "feat(web): add the messaging screen"
```

---

### Task 8: SMS recharge screen

**Files:**
- Create: `frontend/src/app/(app)/messaging/sms-recharges/page.tsx`
- Create: `frontend/src/components/messaging/sms-recharge-manager.tsx`

**Interfaces:**
- Consumes: `apiGetServer` on `/messaging`, `apiSend`, `useSession`, `can`, `formatINR`, `formatDateTime`, `MoneyInput`, `MessagingResponse`, `SmsRechargeJson`.
- Produces: `/messaging/sms-recharges` with a recharge form and history.

- [ ] **Step 1: Add the page**

```tsx
import { SmsRechargeManager } from "@/components/messaging/sms-recharge-manager";
import { apiGetServer } from "@/lib/api-server";
import type { MessagingResponse } from "@/lib/types";

export default async function SmsRechargesPage() {
  const data = await apiGetServer<MessagingResponse>("/messaging");
  return <SmsRechargeManager initialRecharges={data.sms.recharges} credits={data.sms.credits} used={data.sms.used} balance={data.sms.balance} />;
}
```

- [ ] **Step 2: Add the component**

`sms-recharge-manager.tsx` is a client component. Requirements:
- Summary cards for Credits, Used, Balance.
- Recharge form: `credits` number input (min 1), `amountPaise` via `MoneyInput`, `reference` text (max 100). Submit calls `POST /messaging/sms/recharges` with `{ credits, amountPaise, reference }`, toasts `${credits} SMS credits recorded locally`, clears the form, and refreshes.
- History table: Date (`formatDateTime`), Credits, Amount (`formatINR`), Reference.
- `canWrite = can(user, "sms:write")`; hide the form for read-only users.
- Copy must say credits are recorded locally and no SMS provider is connected.

- [ ] **Step 3: Run the gates**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint`
Expected: both pass.

- [ ] **Step 4: Build and confirm the route**

Run: `npm --prefix frontend run build -- --webpack`
Expected: `/messaging/sms-recharges` appears in the route list.

- [ ] **Step 5: Commit**

```bash
git add 'frontend/src/app/(app)/messaging/sms-recharges/page.tsx' frontend/src/components/messaging/sms-recharge-manager.tsx
git commit -m "feat(web): add the SMS recharge screen"
```

---

### Task 9: Full verification and evidence

**Files:**
- Modify: `docs/superpowers/plans/2026-11-13-phase-3c-evidence.md`

- [ ] **Step 1: Run every gate**

```bash
npm --prefix api test
npm test
npm --prefix api run lint
npm --prefix api run build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build -- --webpack
```

Expected: the full API suite passes (record file and test counts), the legacy suite passes 23/23, API lint/build pass, and frontend typecheck/lint/build pass with `/biometrics`, `/messaging`, and `/messaging/sms-recharges` in the route list.

- [ ] **Step 2: Walk the screens in a browser**

Start the built apps in the background:

```bash
npm --prefix api start > /tmp/opencode/phase-3c-api.log 2>&1 &
npm --prefix frontend start -- -p 3101 > /tmp/opencode/phase-3c-web.log 2>&1 &
```

Using the Playwright browser tools:
1. Sign in as `admin@ydl.local` / `admin123`.
2. `/biometrics`: verify the defaults, toggle `has_biometric`, set `essl_server` to `ESSL Cloud`, set extended `checkout_mode` to `Direct` and `checkout_time` to 20, save, reload and verify. Add a device `Walkthrough Gate` with serial `WG-1`, verify the row, then remove it.
3. `/messaging`: verify the seeded 1000 credits and balance; save activation `ENT-1` / `SND-1` / `TPL-1`; set `otp_length` to 6 and save; send a bulk SMS to Active members and verify the toast and the campaign row; save email settings `smtp.example.com`, port 587, TLS, sender `Demo Gym` / `noreply@example.com`; send a test email to `ops@example.com` and verify the test row in email history.
4. `/messaging/sms-recharges`: record 100 credits for ₹500 with reference `Walkthrough`, verify the history row and the increased balance.
5. Sign in as `sonam@ydl.local` (front desk): verify the Biometrics and SMS & email nav groups are absent and `/biometrics`, `/messaging`, and `/messaging/sms-recharges` return the 403 page.
6. Sign in as `manager@ydl.local`: verify the same screens render and the write controls are present.
7. Check `/tmp/opencode/phase-3c-api.log` for any SMTP, SMS gateway, or biometric connection attempt. There must be none.

- [ ] **Step 3: Append the evidence**

Add a `## Slice 2 — Biometrics and messaging` section to the evidence file with:
- Scope shipped (bulleted).
- Files added/modified.
- Suite results table with the exact counts.
- Browser walkthrough table with one row per check above.
- A line stating no provider connection was attempted.
- Deviations and residual risks (negative balance possible; local-only records; no real delivery).

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/plans/2026-11-13-phase-3c-evidence.md
git commit -m "docs(evidence): record phase 3c slice 2 verification"
```

---

## Self-Review

**Spec coverage:** Biometrics GET/PATCH/devices (Task 2), SMS GET/settings/recharge/bulk/history (Task 3), email settings/test/history (Task 4), shared recipient helper (Task 1), seed (Task 5), three screens (Tasks 6–8), permissions/nav (already shipped in Slice 1), verification/evidence (Task 9). No gaps.

**Type consistency:** `findRecipients` is used by both notification and messaging services; `MessageJson` is reused; snake_case legacy keys are preserved in storage and API responses, camelCase only in request bodies for device/email fields where the codebase already uses camelCase inputs.

**Review Focus tests:** all five lines have a test in Tasks 2–4.

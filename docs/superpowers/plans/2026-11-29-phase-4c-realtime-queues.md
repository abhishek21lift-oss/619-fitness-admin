# Phase 4c — Realtime and Queues Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the background and live pieces the front desk feels: daily renewal and balance reminders, capped webhook retries, and check-in, class-capacity, payment, and task events pushed to open browser tabs.

**Architecture:** BullMQ workers start inside the API process after `listen`, with two queues (`reminders`, `webhooks`). A per-branch job scheduler runs at 08:00 branch-local; a webhook sweeper runs every ten minutes. Socket.io lives in the same process, authenticates the session cookie on handshake, joins one room per accessible branch, and emits IDs-only events after transactions commit. The frontend mounts one listener that invalidates React Query keys and debounces `router.refresh()`.

**Tech Stack:** NestJS 12, Prisma 7/Postgres, BullMQ 6, Socket.io 4.8, `@nestjs/websockets`, `@nestjs/platform-socket.io`, Next 16/React 19, TanStack Query.

**Spec:** `docs/superpowers/specs/2026-11-29-phase-4c-realtime-queues-design.md`

## Global Constraints

- One API process. No worker container, no Socket.io Redis adapter, no horizontal scale-out in 4c.
- Two queues only: `reminders` and `webhooks`.
- New dependencies only: `bullmq`, `socket.io`, `@nestjs/websockets`, `@nestjs/platform-socket.io`, and `socket.io-client` (frontend and API tests). No others.
- Tests never hit the network and never start BullMQ queues. They call `runForBranch` and `retryFailed` directly. Local Postgres and Redis only.
- Socket payloads carry IDs and counts only: no amounts, names, phone numbers, or message bodies.
- Emit after the transaction commits, never inside it.
- No outbound messages. No Tasks page. No manual task-completion endpoint in 4c.
- Additive migration only. Do not touch `inspection/COMPARISON-MYGYMAGENT.md`.
- Money is integer paise. Dates are `YYYY-MM-DD`; reminder windows use the branch timezone.
- Existing suites stay green. Commit after every task.

## Review Focus

1. **Failed check-in must not emit:** a check-in that rolls back (no active subscription, duplicate open visit) must push nothing to the branch room. Test in Task 5.
2. **Early renewal must stop reminding:** after the Renew button links a successor through `previousSubscriptionId`, the old subscription must not produce a new `renewal_due` task the next morning. Test in Task 2.
3. **Done is final:** a task marked `done` must never flip back to `open`; a later run creates a new row if the subscription is still due. Test in Task 2.
4. **Desk payment closes the reminder:** a payment that brings the balance to zero must close the `balance_due` task in the same transaction. Test in Task 3.
5. **No cookie, no events:** an unauthenticated socket must be disconnected before it can join a branch room or receive an event. Test in Task 5.

**Before Task 1:** confirm `git status` shows no uncommitted changes under `docs/superpowers/`; the design and this plan are committed.

---

### Task 1: Webhook retry and attempt tracking

**Files:**
- Modify: `api/prisma/schema.prisma` (`WebhookEvent`)
- Create: `api/prisma/migrations/20261129130000_phase_4c_realtime_queues/migration.sql`
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Modify: `api/src/payments/payments.module.ts`
- Test: `api/test/webhook-retry.e2e-spec.ts`

**Interfaces:**
- Consumes: existing `GatewayWebhooksService.dispatchAndFinish(eventId)` and `WebhookEvent` rows.
- Produces: `GatewayWebhooksService.retryFailed(): Promise<{ retried: number; failed: number }>`.
- Produces: `WebhookEvent.attempts: number` (Prisma field, default 0).

- [ ] **Step 1: Add the schema field and migration**

In `api/prisma/schema.prisma`, add `attempts Int @default(0)` to `WebhookEvent` directly after `status`.

Create `api/prisma/migrations/20261129130000_phase_4c_realtime_queues/migration.sql`:

```sql
-- AlterTable
ALTER TABLE "webhook_events" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
```

Run:

```bash
cd api && npx prisma migrate deploy && npx prisma generate
```

Expected: the migration applies and the client regenerates.

- [ ] **Step 2: Write the failing retry tests**

```ts
// api/test/webhook-retry.e2e-spec.ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GatewayWebhooksService } from "../src/payments/gateway-webhooks.service.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("webhook retry", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let service: GatewayWebhooksService;
  let branchId: number;
  let clientId: number;
  let seq = 0;

  beforeAll(async () => {
    ctx = await createTestApp();
    service = ctx.app.get(GatewayWebhooksService);
  });
  afterAll(async () => ctx.close());
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 0;
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const client = await ctx.prisma.client.create({
      data: { branchId, code: "C-1", firstName: "Aarav", phone: "9876543210" }
    });
    clientId = client.id;
  });

  async function failedPaymentEvent(
    overrides: { attempts?: number; createdAt?: Date } = {}
  ) {
    const n = ++seq;
    const gatewayOrderId = `order_retry_${n}`;
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId,
        clientId,
        purpose: "dues",
        receipt: `PO-${n}`,
        amountPaise: 100000,
        gatewayOrderId,
        status: "pending"
      }
    });
    return ctx.prisma.webhookEvent.create({
      data: {
        gateway: "razorpay",
        eventId: `evt_retry_${n}`,
        eventType: "payment.failed",
        payload: {
          event: "payment.failed",
          payload: {
            payment: {
              entity: {
                id: `pay_retry_${n}`,
                order_id: order.gatewayOrderId,
                amount: 100000,
                error_description: "Card declined"
              }
            }
          }
        },
        status: "failed",
        ...overrides
      }
    });
  }

  it("retries a failed event once and marks it processed", async () => {
    const event = await failedPaymentEvent();
    await expect(service.retryFailed()).resolves.toEqual({ retried: 1, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("processed");
    expect(row.attempts).toBe(1);
  });

  it("skips an event at the attempt cap", async () => {
    const event = await failedPaymentEvent({ attempts: 5 });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(5);
  });

  it("leaves a malformed event failed and counts the attempt", async () => {
    const event = await ctx.prisma.webhookEvent.create({
      data: {
        gateway: "razorpay",
        eventId: "evt_bad",
        eventType: "payment.captured",
        payload: { event: "payment.captured", payload: { payment: { entity: {} } } },
        status: "failed"
      }
    });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 1 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(1);
  });

  it("skips an event older than 24 hours", async () => {
    const event = await failedPaymentEvent({
      createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000)
    });
    await expect(service.retryFailed()).resolves.toEqual({ retried: 0, failed: 0 });
    const row = await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(row.attempts).toBe(0);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/webhook-retry.e2e-spec.ts`

Expected: FAIL because `retryFailed` is not a function.

- [ ] **Step 4: Implement `retryFailed`**

In `api/src/payments/gateway-webhooks.service.ts`, add `Logger` to the Nest import and a `private readonly logger = new Logger(GatewayWebhooksService.name);` field. Add the method:

```ts
async retryFailed(): Promise<{ retried: number; failed: number }> {
  const events = await this.prisma.webhookEvent.findMany({
    where: {
      status: "failed",
      attempts: { lt: 5 },
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    },
    orderBy: { id: "asc" },
    take: 20,
    select: { eventId: true }
  });
  let retried = 0;
  let failed = 0;
  for (const event of events) {
    const claimed = await this.prisma.webhookEvent.updateMany({
      where: { eventId: event.eventId, status: "failed", attempts: { lt: 5 } },
      data: { status: "processing", attempts: { increment: 1 } }
    });
    if (!claimed.count) continue;
    try {
      await this.dispatchAndFinish(event.eventId);
      retried += 1;
    } catch (error) {
      failed += 1;
      this.logger.error(
        `Webhook retry failed for ${event.eventId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
  return { retried, failed };
}
```

In `api/src/payments/payments.module.ts`, add `exports: [GatewayWebhooksService]`.

- [ ] **Step 5: Run the retry tests and the existing payment suite**

Run: `cd api && npx vitest run test/webhook-retry.e2e-spec.ts test/payments.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/prisma/schema.prisma api/prisma/migrations/20261129130000_phase_4c_realtime_queues \
  api/src/payments/gateway-webhooks.service.ts api/src/payments/payments.module.ts \
  api/test/webhook-retry.e2e-spec.ts
git commit -m "feat(payments): retry failed webhooks with attempt tracking"
```

---

### Task 2: Reminder selection and lifecycle

**Files:**
- Move: `api/src/payments/staff-tasks.ts` → `api/src/common/staff-tasks.ts`
- Modify: `api/src/payments/gateway-webhooks.service.ts` (import)
- Modify: `api/src/common/dates.ts`
- Modify: `api/test/dates.spec.ts`
- Modify: `api/src/billing/billing-settings.service.ts`
- Modify: `api/src/members/members.serializer.ts`
- Create: `api/src/reminders/reminders.service.ts`
- Create: `api/src/reminders/reminders.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/reminders.e2e-spec.ts`

**Interfaces:**
- Produces: `upsertStaffTask(tx, input): Promise<{ id: number; created: boolean }>` in `api/src/common/staff-tasks.ts`.
- Produces: `todayISO(now?: Date, timeZone?: string): string`, default timezone `Asia/Kolkata`.
- Produces: `RemindersService.runForBranch(branchId: number): Promise<{ renewal: number; balance: number; closed: number }>`.
- `renewal` and `balance` count tasks created, not updated.

- [ ] **Step 1: Write the failing date and reminder tests**

Add to `api/test/dates.spec.ts`:

```ts
it("formats the calendar day in a branch timezone", () => {
  const instant = new Date("2026-11-29T20:00:00.000Z");
  expect(todayISO(instant, "Asia/Kolkata")).toBe("2026-11-30");
  expect(todayISO(instant, "America/New_York")).toBe("2026-11-29");
});
```

Write `api/test/reminders.e2e-spec.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { RemindersService } from "../src/reminders/reminders.service.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("reminders", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let service: RemindersService;
  let branchId: number;
  let seq = 0;
  const today = todayISO();

  beforeAll(async () => {
    ctx = await createTestApp();
    service = ctx.app.get(RemindersService);
  });
  afterAll(async () => ctx.close());
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 0;
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A", timezone: "Asia/Kolkata" }
    });
    branchId = branch.id;
  });

  async function member(input: {
    endDate: string;
    startDate?: string;
    totalPaise?: number;
    paidPaise?: number;
    status?: string;
    oneTime?: boolean;
    previousSubscriptionId?: number;
    clientId?: number;
    name?: string;
    planName?: string;
  }) {
    const n = ++seq;
    const client = input.clientId
      ? await ctx.prisma.client.findUniqueOrThrow({ where: { id: input.clientId } })
      : await ctx.prisma.client.create({
          data: {
            branchId,
            code: `C-${n}`,
            firstName: input.name ?? `Member${n}`,
            phone: `98765${String(n).padStart(5, "0")}`
          }
        });
    const plan = await ctx.prisma.membershipPlan.create({
      data: {
        branchId,
        name: input.planName ?? `Plan${n}`,
        isOneTime: input.oneTime ?? false,
        pricePaise: 200000,
        discountPricePaise: 200000,
        totalPricePaise: 200000,
        tenureValue: 1,
        tenureUnit: "months"
      }
    });
    const total = input.totalPaise ?? 0;
    const subscription = await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: `SUB-${n}`,
        clientId: client.id,
        planId: plan.id,
        startDate: dateOnly(input.startDate ?? addDays(today, -10)),
        endDate: dateOnly(input.endDate),
        totalAmountPaise: total,
        status: input.status ?? "active",
        previousSubscriptionId: input.previousSubscriptionId ?? null
      }
    });
    const paid = input.paidPaise ?? total;
    if (paid > 0) {
      await ctx.prisma.payment.create({
        data: {
          branchId,
          receiptNo: `R-${n}`,
          clientId: client.id,
          subscriptionId: subscription.id,
          amountPaise: paid,
          totalPaise: total,
          mode: "Cash",
          status: "paid",
          paidAt: dateOnly(today)
        }
      });
    }
    return { client, plan, subscription };
  }

  it("creates a renewal task with the draft in the body", async () => {
    const endDate = addDays(today, 3);
    const { client, subscription } = await member({
      endDate,
      name: "Aarav",
      planName: "Gold"
    });
    await expect(service.runForBranch(branchId)).resolves.toEqual({
      renewal: 1,
      balance: 0,
      closed: 0
    });
    const task = await ctx.prisma.staffTask.findFirstOrThrow({
      where: { branchId, kind: "renewal_due" }
    });
    expect(task).toMatchObject({
      clientId: client.id,
      status: "open",
      title: `Renewal due: Aarav (${endDate})`,
      dueDate: dateOnly(endDate)
    });
    expect(task.body).toBe(
      `Hi Aarav, your Gold membership ends on ${endDate}. Reply to renew.`
    );
    expect(task.metadata).toMatchObject({
      subscriptionId: subscription.id,
      clientId: client.id,
      endDate
    });
  });

  it("creates a balance task with the amount in the body", async () => {
    await member({
      endDate: addDays(today, 30),
      totalPaise: 200000,
      paidPaise: 100000,
      name: "Aarav",
      planName: "Gold"
    });
    await expect(service.runForBranch(branchId)).resolves.toEqual({
      renewal: 0,
      balance: 1,
      closed: 0
    });
    const task = await ctx.prisma.staffTask.findFirstOrThrow({
      where: { branchId, kind: "balance_due" }
    });
    expect(task.title).toBe("Balance due: Aarav (₹1,000)");
    expect(task.body).toBe(
      "Hi Aarav, ₹1,000 is pending on your Gold membership. Reply to pay."
    );
    expect(task.dueDate).toEqual(dateOnly(today));
  });

  it("keeps one open task per subscription across runs", async () => {
    await member({ endDate: addDays(today, 3) });
    await service.runForBranch(branchId);
    await expect(service.runForBranch(branchId)).resolves.toEqual({
      renewal: 0,
      balance: 0,
      closed: 0
    });
    expect(
      await ctx.prisma.staffTask.count({ where: { kind: "renewal_due", status: "open" } })
    ).toBe(1);
  });

  it("does not remind a renewed subscription with a linked successor", async () => {
    const old = await member({ endDate: addDays(today, 3) });
    await service.runForBranch(branchId);
    await member({
      clientId: old.client.id,
      startDate: addDays(today, 4),
      endDate: addDays(today, 34),
      previousSubscriptionId: old.subscription.id
    });
    const result = await service.runForBranch(branchId);
    expect(result.closed).toBe(1);
    expect(
      await ctx.prisma.staffTask.count({ where: { kind: "renewal_due", status: "open" } })
    ).toBe(0);
  });

  it("does not remind a future-dated or one-time subscription", async () => {
    await member({ startDate: addDays(today, 2), endDate: addDays(today, 5) });
    await member({ endDate: addDays(today, 3), oneTime: true });
    await expect(service.runForBranch(branchId)).resolves.toEqual({
      renewal: 0,
      balance: 0,
      closed: 0
    });
  });

  it("closes open tasks for cancelled or expired subscriptions", async () => {
    const cancelled = await member({ endDate: addDays(today, 3) });
    const expired = await member({ endDate: addDays(today, 3) });
    await service.runForBranch(branchId);
    await ctx.prisma.subscription.update({
      where: { id: cancelled.subscription.id },
      data: { status: "cancelled" }
    });
    await ctx.prisma.subscription.update({
      where: { id: expired.subscription.id },
      data: { endDate: dateOnly(addDays(today, -1)) }
    });
    await expect(service.runForBranch(branchId)).resolves.toEqual({
      renewal: 0,
      balance: 0,
      closed: 2
    });
  });

  it("never reopens a done task and creates a new one on a later run", async () => {
    await member({ endDate: addDays(today, 3) });
    await service.runForBranch(branchId);
    await ctx.prisma.staffTask.updateMany({
      where: { kind: "renewal_due" },
      data: { status: "done" }
    });
    await service.runForBranch(branchId);
    expect(
      await ctx.prisma.staffTask.count({ where: { kind: "renewal_due", status: "done" } })
    ).toBe(1);
    expect(
      await ctx.prisma.staffTask.count({ where: { kind: "renewal_due", status: "open" } })
    ).toBe(1);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/dates.spec.ts test/reminders.e2e-spec.ts`

Expected: FAIL because `todayISO` ignores the second argument and `RemindersService` does not exist.

- [ ] **Step 4: Move the staff-task helper and return the created flag**

Run:

```bash
git mv api/src/payments/staff-tasks.ts api/src/common/staff-tasks.ts
```

In `api/src/common/staff-tasks.ts`, change the `dateOnly` import to `./dates.js`, change the return type to `Promise<{ id: number; created: boolean }>`, return `{ id: existing.id, created: false }` on update, and `{ id: created.id, created: true }` after create.

In `api/src/payments/gateway-webhooks.service.ts`, change the import to `from "../common/staff-tasks.js"`. Existing callers ignore the return value.

- [ ] **Step 5: Generalize `todayISO`, expose settings, and include the plan flag**

In `api/src/common/dates.ts`:

```ts
export function todayISO(now = new Date(), timeZone = KOLKATA): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}
```

In `api/src/billing/billing-settings.service.ts`, change `private async read` to `async read`.

In `api/src/members/members.serializer.ts`, add `isOneTime: true` to the `plan.select` inside `subscriptionInclude`.

- [ ] **Step 6: Implement `RemindersService`**

Create `api/src/reminders/reminders.service.ts`:

```ts
import { Injectable, Logger } from "@nestjs/common";
import { BillingSettingsService } from "../billing/billing-settings.service.js";
import { writeAudit } from "../common/audit.js";
import { addDays, isoDate, todayISO } from "../common/dates.js";
import { upsertStaffTask } from "../common/staff-tasks.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeSubscription, subscriptionInclude } from "../members/members.serializer.js";

const reminderInclude = {
  ...subscriptionInclude,
  renewals: {
    where: { status: { notIn: ["cancelled", "deleted"] } },
    select: { id: true }
  }
} satisfies Prisma.SubscriptionInclude;

export type ReminderRunResult = { renewal: number; balance: number; closed: number };

function rupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(paise / 100);
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: BillingSettingsService
  ) {}

  async runForBranch(branchId: number): Promise<ReminderRunResult> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, timezone: true }
    });
    if (!branch) return { renewal: 0, balance: 0, closed: 0 };

    const today = todayISO(new Date(), branch.timezone);
    const expiringDays = Math.max(0, (await this.settings.read(branchId)).expiring_days);
    const endLimit = addDays(today, expiringDays);
    const rows = await this.prisma.subscription.findMany({
      where: {
        branchId,
        status: { notIn: ["cancelled", "deleted"] },
        client: { status: { not: "deleted" } }
      },
      include: reminderInclude
    });

    const renewals = rows.filter(
      (row) =>
        row.status === "active" &&
        !row.plan.isOneTime &&
        isoDate(row.startDate) <= today &&
        isoDate(row.endDate) >= today &&
        isoDate(row.endDate) <= endLimit &&
        row.renewals.length === 0
    );
    const balances = rows
      .map((row) => ({ row, balance: serializeSubscription(row).balance_paise }))
      .filter((entry) => entry.balance > 0);
    const renewalIds = new Set(renewals.map((row) => row.id));
    const balanceIds = new Set(balances.map((entry) => entry.row.id));

    const result = await this.prisma.$transaction(async (tx) => {
      const open = await tx.staffTask.findMany({
        where: {
          branchId,
          kind: { in: ["renewal_due", "balance_due"] },
          status: "open"
        }
      });
      let closed = 0;
      for (const task of open) {
        const meta =
          task.metadata && typeof task.metadata === "object" && !Array.isArray(task.metadata)
            ? task.metadata
            : null;
        const subscriptionId =
          typeof meta?.subscriptionId === "number" ? meta.subscriptionId : null;
        if (subscriptionId == null) continue;
        const due = task.kind === "renewal_due" ? renewalIds : balanceIds;
        if (due.has(subscriptionId)) continue;
        await tx.staffTask.update({ where: { id: task.id }, data: { status: "done" } });
        closed += 1;
      }

      let renewal = 0;
      for (const row of renewals) {
        const endDate = isoDate(row.endDate);
        const name = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ");
        const saved = await upsertStaffTask(tx, {
          branchId,
          clientId: row.clientId,
          kind: "renewal_due",
          title: `Renewal due: ${name} (${endDate})`,
          body: `Hi ${row.client.firstName}, your ${row.plan.name} membership ends on ${endDate}. Reply to renew.`,
          dueDate: endDate,
          metadata: { subscriptionId: row.id, clientId: row.clientId, endDate },
          dedupePath: ["subscriptionId"],
          dedupeValue: row.id
        });
        if (saved.created) renewal += 1;
      }

      let balance = 0;
      for (const entry of balances) {
        const row = entry.row;
        const name = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ");
        const amount = rupees(entry.balance);
        const saved = await upsertStaffTask(tx, {
          branchId,
          clientId: row.clientId,
          kind: "balance_due",
          title: `Balance due: ${name} (₹${amount})`,
          body: `Hi ${row.client.firstName}, ₹${amount} is pending on your ${row.plan.name} membership. Reply to pay.`,
          dueDate: today,
          metadata: {
            subscriptionId: row.id,
            clientId: row.clientId,
            balancePaise: entry.balance
          },
          dedupePath: ["subscriptionId"],
          dedupeValue: row.id
        });
        if (saved.created) balance += 1;
      }

      await writeAudit(tx, {
        branchId,
        userId: null,
        action: "reminders.run",
        entity: "branch",
        entityId: branchId,
        details: { renewal, balance, closed }
      });
      return { renewal, balance, closed };
    });

    this.logger.log(
      `Reminders ${branchId}: ${result.renewal} renewal, ${result.balance} balance, ${result.closed} closed`
    );
    return result;
  }
}
```

Create `api/src/reminders/reminders.module.ts`:

```ts
import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module.js";
import { RemindersService } from "./reminders.service.js";

@Module({
  imports: [BillingModule],
  providers: [RemindersService],
  exports: [RemindersService]
})
export class RemindersModule {}
```

Add `RemindersModule` to `api/src/app.module.ts` imports.

- [ ] **Step 7: Run the reminder tests and the existing billing suite**

Run: `cd api && npx vitest run test/dates.spec.ts test/reminders.e2e-spec.ts test/billing.e2e-spec.ts test/payments.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src/common/staff-tasks.ts api/src/payments/staff-tasks.ts \
  api/src/payments/gateway-webhooks.service.ts api/src/common/dates.ts api/test/dates.spec.ts \
  api/src/billing/billing-settings.service.ts api/src/members/members.serializer.ts \
  api/src/reminders api/src/app.module.ts api/test/reminders.e2e-spec.ts
git commit -m "feat(reminders): create daily renewal and balance tasks"
```

---

### Task 3: Reminder closure on payment and renewal

**Files:**
- Modify: `api/src/billing/billing.service.ts`
- Modify: `api/test/reminders.e2e-spec.ts`

**Interfaces:**
- Consumes: `closeStaffTasks(tx, branchId, kind, dedupePath, dedupeValue)` from `api/src/common/staff-tasks.ts`.
- Produces: no new signature; `addPaymentInTx` closes `balance_due` at zero balance, `createSaleInTx` closes `renewal_due` for `previousSubscriptionId`.

- [ ] **Step 1: Add the failing closure tests**

Append to `api/test/reminders.e2e-spec.ts` (inside the `describe`):

```ts
it("closes a balance task when a desk payment clears the balance", async () => {
  const { client, subscription } = await member({
    endDate: addDays(today, 30),
    totalPaise: 200000,
    paidPaise: 100000
  });
  await service.runForBranch(branchId);
  const owner = await ctx.prisma.user.create({
    data: {
      branchId,
      role: "owner",
      name: "Owner",
      email: "owner@example.com",
      passwordHash: "x"
    }
  });
  const billing = ctx.app.get(BillingService);
  await ctx.prisma.$transaction((tx) =>
    billing.addPaymentInTx(
      tx,
      { branchId, actorUserId: owner.id, canDiscount: false },
      subscription.id,
      { amountPaise: 100000, mode: "Cash", paidAt: today }
    )
  );
  const task = await ctx.prisma.staffTask.findFirstOrThrow({
    where: { kind: "balance_due", clientId: client.id }
  });
  expect(task.status).toBe("done");
});

it("closes the previous renewal task when a renewal is sold", async () => {
  const old = await member({ endDate: addDays(today, 3) });
  await service.runForBranch(branchId);
  const plan = await ctx.prisma.membershipPlan.create({
    data: {
      branchId,
      name: "Renewal plan",
      pricePaise: 200000,
      discountPricePaise: 200000,
      totalPricePaise: 200000,
      tenureValue: 1,
      tenureUnit: "months"
    }
  });
  const owner = await ctx.prisma.user.create({
    data: {
      branchId,
      role: "owner",
      name: "Owner",
      email: "owner@example.com",
      passwordHash: "x"
    }
  });
  const billing = ctx.app.get(BillingService);
  await ctx.prisma.$transaction((tx) =>
    billing.createSaleInTx(
      tx,
      { branchId, actorUserId: owner.id, canDiscount: true },
      {
        clientId: old.client.id,
        planId: plan.id,
        startDate: addDays(today, 4),
        previousSubscriptionId: old.subscription.id
      }
    )
  );
  const task = await ctx.prisma.staffTask.findFirstOrThrow({
    where: { kind: "renewal_due", clientId: old.client.id }
  });
  expect(task.status).toBe("done");
  const result = await service.runForBranch(branchId);
  expect(result.renewal).toBe(0);
  expect(
    await ctx.prisma.staffTask.count({ where: { kind: "renewal_due", status: "open" } })
  ).toBe(0);
});
```

Add the imports at the top of the test file:

```ts
import { BillingService } from "../src/billing/billing.service.js";
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/reminders.e2e-spec.ts`

Expected: FAIL because both tasks stay `open`.

- [ ] **Step 3: Implement the closures**

In `api/src/billing/billing.service.ts`, import `closeStaffTasks` from `../common/staff-tasks.js`.

In `addPaymentInTx`, after `tx.subscription.update` (the `paymentStatus` update), add:

```ts
if (balance - amount <= 0) {
  await closeStaffTasks(tx, branchId, "balance_due", ["subscriptionId"], subscription.id);
}
```

In `createSaleInTx`, after the subscription is created and its code updated, add:

```ts
if (input.previousSubscriptionId) {
  await closeStaffTasks(
    tx,
    branchId,
    "renewal_due",
    ["subscriptionId"],
    input.previousSubscriptionId
  );
}
```

- [ ] **Step 4: Run the reminder and billing tests**

Run: `cd api && npx vitest run test/reminders.e2e-spec.ts test/billing.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/src/billing/billing.service.ts api/test/reminders.e2e-spec.ts
git commit -m "feat(billing): close reminders on payment and renewal"
```

---

### Task 4: Jobs runtime

**Files:**
- Modify: `api/package.json` / `api/package-lock.json`
- Create: `api/src/jobs/jobs.service.ts`
- Create: `api/src/jobs/jobs.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/main.ts`
- Modify: `api/src/branches/branches.service.ts`
- Modify: `api/src/branches/branches.module.ts`

**Interfaces:**
- Consumes: `RemindersService.runForBranch(branchId)`, `GatewayWebhooksService.retryFailed()`.
- Produces: `JobsService.start(): Promise<void>`, `JobsService.syncBranch(branch: { id: number; timezone: string }): Promise<void>`.

- [ ] **Step 1: Install BullMQ**

Run: `cd api && npm install bullmq@6.7.10`

- [ ] **Step 2: Implement `JobsService`**

Create `api/src/jobs/jobs.service.ts`:

```ts
import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";
import { GatewayWebhooksService } from "../payments/gateway-webhooks.service.js";
import { RemindersService } from "../reminders/reminders.service.js";

const JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 60_000 }
};

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private remindersQueue?: Queue;
  private webhooksQueue?: Queue;
  private workers: Worker[] = [];
  private started = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reminders: RemindersService,
    private readonly webhooks: GatewayWebhooksService
  ) {}

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    try {
      const connection = { url: loadEnv().REDIS_URL };
      this.remindersQueue = new Queue("reminders", { connection });
      this.webhooksQueue = new Queue("webhooks", { connection });
      const branches = await this.prisma.branch.findMany({
        select: { id: true, timezone: true }
      });
      for (const branch of branches) await this.syncBranch(branch);
      await this.webhooksQueue.upsertJobScheduler(
        "webhook-retry",
        { pattern: "*/10 * * * *" },
        { name: "retry", opts: JOB_OPTIONS }
      );
      this.workers = [
        new Worker<{ branchId: number }>(
          "reminders",
          (job) => this.reminders.runForBranch(job.data.branchId),
          { connection, concurrency: 2 }
        ),
        new Worker("webhooks", () => this.webhooks.retryFailed(), {
          connection,
          concurrency: 1
        })
      ];
      for (const worker of this.workers) {
        worker.on("failed", (job, error) =>
          this.logger.error(`Job ${job?.name ?? "unknown"} failed`, error.stack)
        );
      }
    } catch (error) {
      this.logger.error(
        "Jobs failed to start",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async syncBranch(branch: { id: number; timezone: string }): Promise<void> {
    if (!this.remindersQueue) return;
    try {
      await this.remindersQueue.upsertJobScheduler(
        `reminders:${branch.id}`,
        { pattern: "0 8 * * *", tz: branch.timezone },
        { name: "daily", data: { branchId: branch.id }, opts: JOB_OPTIONS }
      );
    } catch (error) {
      this.logger.error(
        `Reminder schedule failed for branch ${branch.id}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    await Promise.all([this.remindersQueue?.close(), this.webhooksQueue?.close()]);
  }
}
```

Create `api/src/jobs/jobs.module.ts`:

```ts
import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module.js";
import { RemindersModule } from "../reminders/reminders.module.js";
import { JobsService } from "./jobs.service.js";

@Module({
  imports: [RemindersModule, PaymentsModule],
  providers: [JobsService],
  exports: [JobsService]
})
export class JobsModule {}
```

- [ ] **Step 3: Start jobs after listen and sync new branches**

In `api/src/main.ts`, import `JobsService` and add after `await app.listen(env.PORT);`:

```ts
await app.get(JobsService).start();
```

In `api/src/branches/branches.service.ts`, inject `JobsService` and, in both `create` and `update`, wrap the transaction result:

```ts
const result = await this.prisma.$transaction(async (tx) => {
  // existing body
});
await this.jobs.syncBranch({
  id: result.branch.id,
  timezone: result.branch.timezone
});
return result;
```

In `api/src/branches/branches.module.ts`, add `JobsModule` to imports.

Add `JobsModule` to `api/src/app.module.ts` imports.

- [ ] **Step 4: Build and smoke-test the runtime**

Run:

```bash
docker compose --profile dev up -d
cd api && npm run build && npm run db:deploy
( node dist/main.js & echo $! > /tmp/ydl-api.pid )
sleep 4
curl -fsS http://localhost:3002/api/v1/health/live
docker compose --profile dev exec -T redis redis-cli keys 'bull:reminders:repeat*'
docker compose --profile dev exec -T redis redis-cli keys 'bull:webhooks:repeat*'
kill "$(cat /tmp/ydl-api.pid)"
```

Expected: health returns `{"status":"ok"}`; both key listings include at least one scheduler key (`bull:reminders:repeat:*`, `bull:webhooks:repeat:*`).

- [ ] **Step 5: Run the branch tests**

Run: `cd api && npx vitest run test/branches.e2e-spec.ts`

Expected: PASS. `syncBranch` is a no-op because jobs never start in tests.

- [ ] **Step 6: Commit**

```bash
git add api/package.json api/package-lock.json api/src/jobs api/src/app.module.ts \
  api/src/main.ts api/src/branches
git commit -m "feat(jobs): start reminder and webhook schedulers with the API"
```

---

### Task 5: Realtime gateway and attendance events

**Files:**
- Modify: `api/package.json` / `api/package-lock.json`
- Modify: `api/src/config/env.ts`
- Modify: `api/.env.example`
- Create: `api/src/realtime/realtime.gateway.ts`
- Create: `api/src/realtime/realtime.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/attendance/attendance.service.ts`
- Test: `api/test/realtime.e2e-spec.ts`

**Interfaces:**
- Consumes: `AuthService.loadSession(raw)`, `accessibleBranchIds(user)`, `SESSION_COOKIE`.
- Produces: `RealtimeGateway.emitToBranch(branchId: number, type: RealtimeEventType, data: Record<string, unknown>): void`.
- Produces: `RealtimeEventType = "attendance.checkin" | "attendance.checkout" | "class.capacity" | "payment.received" | "task.created"`.
- Handshake: after joining rooms, the gateway emits `ready` with `{ branches: number[] }`.

- [ ] **Step 1: Install Socket.io dependencies**

Run:

```bash
cd api && npm install @nestjs/websockets@12.4.0 @nestjs/platform-socket.io@12.4.0 socket.io@4.8.4
cd api && npm install -D socket.io-client@4.8.4
```

- [ ] **Step 2: Add the realtime origin setting**

In `api/src/config/env.ts`, add:

```ts
REALTIME_ORIGIN: z.string().url().default("http://localhost:3001"),
```

In `api/.env.example`, add `REALTIME_ORIGIN=http://localhost:3001`.

- [ ] **Step 3: Write the failing realtime tests**

```ts
// api/test/realtime.e2e-spec.ts
import type { AddressInfo } from "node:net";
import request from "supertest";
import { io, type Socket } from "socket.io-client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { RealtimeGateway } from "../src/realtime/realtime.gateway.js";
import { createUser } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

function waitFor<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 5000);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe("realtime", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let branchId: number;
  let clientId: number;
  let noPlanClientId: number;
  let port: number;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    port = (ctx.app.getHttpServer().address() as AddressInfo).port;
  });
  afterAll(async () => ctx.close());
  afterEach(() => {
    for (const socket of sockets) socket.disconnect();
    sockets.length = 0;
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const user = await createUser(ctx.prisma, {
      branchId,
      role: "owner",
      email: "owner@example.com"
    });
    const plan = await ctx.prisma.membershipPlan.create({
      data: { branchId, name: "Monthly" }
    });
    const client = await ctx.prisma.client.create({
      data: { branchId, code: "C-1", firstName: "Aarav", phone: "9876543210" }
    });
    clientId = client.id;
    await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: "SUB-1",
        clientId,
        planId: plan.id,
        startDate: dateOnly(addDays(todayISO(), -1)),
        endDate: dateOnly(addDays(todayISO(), 30)),
        status: "active",
        createdBy: user.id
      }
    });
    const noPlan = await ctx.prisma.client.create({
      data: { branchId, code: "C-2", firstName: "Bela", phone: "9876543211" }
    });
    noPlanClientId = noPlan.id;
  });

  async function login() {
    const agent = request.agent(ctx.app.getHttpServer());
    const me = await agent.get("/api/v1/auth/me").expect(200);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", me.body.csrfToken)
      .send({ email: "owner@example.com", password: "admin123" })
      .expect(200);
    const setCookie = login.headers["set-cookie"] as unknown as string[] | string;
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    const cookie = cookies
      .find((row) => row.startsWith("ydl_session="))!
      .split(";")[0];
    return { agent, csrfToken: login.body.csrfToken as string, cookie };
  }

  it("pushes a check-in to the branch room after commit", async () => {
    const { agent, csrfToken, cookie } = await login();
    const socket = io(`http://127.0.0.1:${port}/realtime`, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: { cookie }
    });
    sockets.push(socket);
    await expect(waitFor(socket, "ready")).resolves.toEqual({ branches: [branchId] });

    const event = waitFor<{
      type: string;
      branchId: number;
      data: { attendanceId: number; clientId: number };
    }>(socket, "event");
    const res = await agent
      .post("/api/v1/attendance/check-in")
      .set("x-csrf-token", csrfToken)
      .send({ clientId })
      .expect(201);
    await expect(event).resolves.toMatchObject({
      type: "attendance.checkin",
      branchId,
      data: { attendanceId: res.body.attendance.id, clientId }
    });
  });

  it("disconnects a socket without a session cookie", async () => {
    const socket = io(`http://127.0.0.1:${port}/realtime`, {
      transports: ["websocket"],
      reconnection: false
    });
    sockets.push(socket);
    const reason = await new Promise<string>((resolve) => {
      socket.on("disconnect", (value) => resolve(value));
    });
    expect(reason).toBe("io server disconnect");
  });

  it("does not emit when a check-in rolls back", async () => {
    const { agent, csrfToken } = await login();
    const realtime = ctx.app.get(RealtimeGateway);
    const emit = vi.spyOn(realtime, "emitToBranch");
    await agent
      .post("/api/v1/attendance/check-in")
      .set("x-csrf-token", csrfToken)
      .send({ clientId: noPlanClientId })
      .expect(400);
    expect(emit).not.toHaveBeenCalledWith(
      branchId,
      "attendance.checkin",
      expect.anything()
    );
  });
});
```

- [ ] **Step 4: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/realtime.e2e-spec.ts`

Expected: FAIL because the gateway and the attendance emission do not exist.

- [ ] **Step 5: Implement the gateway and module**

Create `api/src/realtime/realtime.gateway.ts`:

```ts
import { Logger } from "@nestjs/common";
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { accessibleBranchIds } from "../auth/branch-scope.js";
import { AuthService } from "../auth/auth.service.js";
import { SESSION_COOKIE } from "../auth/auth.types.js";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";

export type RealtimeEventType =
  | "attendance.checkin"
  | "attendance.checkout"
  | "class.capacity"
  | "payment.received"
  | "task.created";

function sessionCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return rest.join("=");
  }
  return undefined;
}

@WebSocketGateway({
  namespace: "/realtime",
  cors: { origin: loadEnv().REALTIME_ORIGIN, credentials: true }
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayInit {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() private server!: Server;

  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService
  ) {}

  afterInit(server: Server) {
    this.server = server;
  }

  async handleConnection(client: Socket) {
    try {
      const loaded = await this.auth.loadSession(
        sessionCookie(client.handshake.headers.cookie)
      );
      if (!loaded?.user) {
        client.disconnect(true);
        return;
      }
      const user = loaded.user;
      const ids =
        user.role === "owner" || user.role === "admin"
          ? (await this.prisma.branch.findMany({ select: { id: true } })).map(
              (row) => row.id
            )
          : accessibleBranchIds(user);
      await Promise.all(ids.map((id) => client.join(`branch:${id}`)));
      await client.join(`user:${user.id}`);
      client.emit("ready", { branches: ids });
    } catch (error) {
      this.logger.error(
        "Realtime authentication failed",
        error instanceof Error ? error.stack : undefined
      );
      client.disconnect(true);
    }
  }

  emitToBranch(
    branchId: number,
    type: RealtimeEventType,
    data: Record<string, unknown>
  ) {
    if (!this.server) return;
    this.server.to(`branch:${branchId}`).emit("event", {
      type,
      branchId,
      at: new Date().toISOString(),
      data
    });
  }
}
```

Create `api/src/realtime/realtime.module.ts`:

```ts
import { Global, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { RealtimeGateway } from "./realtime.gateway.js";

@Global()
@Module({
  imports: [AuthModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway]
})
export class RealtimeModule {}
```

Add `RealtimeModule` to `api/src/app.module.ts` imports.

- [ ] **Step 6: Emit attendance events after commit**

In `api/src/attendance/attendance.service.ts`, inject `RealtimeGateway` in the constructor. Change `checkIn` to:

```ts
const result = await this.prisma.$transaction(async (tx) => {
  // existing body
});
this.realtime.emitToBranch(branchId, "attendance.checkin", {
  attendanceId: result.attendance.id,
  clientId: result.attendance.client_id
});
return result;
```

Change `checkOut` the same way with `"attendance.checkout"`.

- [ ] **Step 7: Run the realtime tests and the attendance suite**

Run: `cd api && npx vitest run test/realtime.e2e-spec.ts test/attendance.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add api/package.json api/package-lock.json api/src/config/env.ts api/.env.example \
  api/src/realtime api/src/app.module.ts api/src/attendance/attendance.service.ts \
  api/test/realtime.e2e-spec.ts
git commit -m "feat(realtime): authenticate sockets and emit attendance events"
```

---

### Task 6: Class, payment, and reminder events

**Files:**
- Modify: `api/src/classes/classes.service.ts`
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Modify: `api/src/reminders/reminders.service.ts`
- Test: `api/test/realtime-emissions.e2e-spec.ts`

**Interfaces:**
- Consumes: `RealtimeGateway.emitToBranch(branchId, type, data)`.
- Produces: `class.capacity` `{ sessionId }` after a booking change; `payment.received` `{ paymentId, orderId }` after a captured or charged payment; `task.created` `{ count }` after a reminder run that created tasks.

- [ ] **Step 1: Write the failing emission tests**

```ts
// api/test/realtime-emissions.e2e-spec.ts
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dateOnly, todayISO } from "../src/common/dates.js";
import { ClassesService } from "../src/classes/classes.service.js";
import { GatewayWebhooksService } from "../src/payments/gateway-webhooks.service.js";
import { RealtimeGateway } from "../src/realtime/realtime.gateway.js";
import { RemindersService } from "../src/reminders/reminders.service.js";
import { createUser } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("realtime emissions", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let branchId: number;
  let user: {
    id: number;
    branchIds: number[];
    activeBranchId: number;
    role: string;
    name: string;
    email: string;
  };
  let emit: ReturnType<typeof vi.spyOn>;
  let seq = 0;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => ctx.close());
  afterEach(() => vi.restoreAllMocks());
  beforeEach(async () => {
    await resetDb(ctx.prisma);
    seq = 0;
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    branchId = branch.id;
    const owner = await createUser(ctx.prisma, {
      branchId,
      role: "owner",
      email: "owner@example.com"
    });
    user = { ...owner, branchIds: [branchId], activeBranchId: branchId };
    emit = vi.spyOn(ctx.app.get(RealtimeGateway), "emitToBranch");
  });

  async function client() {
    const n = ++seq;
    return ctx.prisma.client.create({
      data: {
        branchId,
        code: `C-${n}`,
        firstName: `Member${n}`,
        phone: `98765${String(n).padStart(5, "0")}`
      }
    });
  }

  it("emits class capacity after a booking", async () => {
    const member = await client();
    const batch = await ctx.prisma.batch.create({
      data: { branchId, name: "Morning" }
    });
    const session = await ctx.prisma.classSession.create({
      data: {
        batchId: batch.id,
        date: dateOnly(todayISO()),
        startTime: "06:00",
        endTime: "07:00",
        capacity: 10
      }
    });
    const classes = ctx.app.get(ClassesService);
    const booked = await classes.book(user as never, session.id, { clientId: member.id });
    expect(emit).toHaveBeenCalledWith(branchId, "class.capacity", {
      sessionId: session.id
    });
    emit.mockClear();
    await classes.setBookingStatus(user as never, booked.booking.id, {
      status: "cancelled"
    });
    expect(emit).toHaveBeenCalledWith(branchId, "class.capacity", {
      sessionId: session.id
    });
  });

  it("emits a received payment after a mock capture", async () => {
    const member = await client();
    const plan = await ctx.prisma.membershipPlan.create({
      data: { branchId, name: "Monthly" }
    });
    const subscription = await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: "SUB-1",
        clientId: member.id,
        planId: plan.id,
        startDate: dateOnly(addDays(todayISO(), -10)),
        endDate: dateOnly(addDays(todayISO(), 20)),
        totalAmountPaise: 200000,
        status: "active"
      }
    });
    await ctx.prisma.payment.create({
      data: {
        branchId,
        receiptNo: "R-1",
        clientId: member.id,
        subscriptionId: subscription.id,
        amountPaise: 100000,
        totalPaise: 200000,
        mode: "Cash",
        status: "paid",
        paidAt: dateOnly(todayISO())
      }
    });
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId,
        clientId: member.id,
        subscriptionId: subscription.id,
        purpose: "dues",
        receipt: "PO-1",
        amountPaise: 100000,
        gatewayOrderId: "order_emit_1",
        status: "created",
        createdBy: user.id
      }
    });
    const webhooks = ctx.app.get(GatewayWebhooksService);
    await webhooks.processMock(user as never, order.id, "captured");
    expect(emit).toHaveBeenCalledWith(branchId, "payment.received", {
      paymentId: expect.any(Number),
      orderId: order.id
    });
  });

  it("emits task.created after a reminder run creates tasks", async () => {
    const member = await client();
    const plan = await ctx.prisma.membershipPlan.create({
      data: { branchId, name: "Monthly" }
    });
    await ctx.prisma.subscription.create({
      data: {
        branchId,
        code: "SUB-2",
        clientId: member.id,
        planId: plan.id,
        startDate: dateOnly(addDays(todayISO(), -10)),
        endDate: dateOnly(addDays(todayISO(), 3)),
        totalAmountPaise: 0,
        status: "active"
      }
    });
    const reminders = ctx.app.get(RemindersService);
    await reminders.runForBranch(branchId);
    expect(emit).toHaveBeenCalledWith(branchId, "task.created", { count: 1 });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/realtime-emissions.e2e-spec.ts`

Expected: FAIL because the three emission points are missing.

- [ ] **Step 3: Emit class capacity**

In `api/src/classes/classes.service.ts`, inject `RealtimeGateway`. In `book`, replace the direct return with:

```ts
const result = await this.prisma.$transaction(async (tx) => {
  // existing body
});
this.realtime.emitToBranch(branchId, "class.capacity", { sessionId });
return result;
```

In `setBookingStatus`, after the `attended` best-effort block, add:

```ts
this.realtime.emitToBranch(branchId, "class.capacity", {
  sessionId: updated.sessionId
});
```

- [ ] **Step 4: Emit received payments**

In `api/src/payments/gateway-webhooks.service.ts`, inject `RealtimeGateway`. In `dispatchAndFinish`, after the final `webhookEvent.update` that sets the result status, add:

```ts
await this.emitPayment(row.eventType, row.payload);
```

Add the private helper:

```ts
private async emitPayment(eventType: string, payload: Prisma.JsonValue) {
  if (eventType !== "payment.captured" && eventType !== "subscription.charged") return;
  const body =
    isRecord(payload) && isRecord(payload.payload) ? payload.payload : {};
  const payment = isRecord(body.payment) ? body.payment : null;
  const entity = payment && isRecord(payment.entity) ? payment.entity : null;
  const gatewayPaymentId = typeof entity?.id === "string" ? entity.id : null;
  if (!gatewayPaymentId) return;
  const row = await this.prisma.payment.findUnique({
    where: { gatewayPaymentId },
    select: { id: true, branchId: true }
  });
  if (!row) return;
  const order = await this.prisma.paymentOrder.findFirst({
    where: { gatewayPaymentId },
    select: { id: true }
  });
  this.realtime.emitToBranch(row.branchId, "payment.received", {
    paymentId: row.id,
    orderId: order?.id ?? null
  });
}
```

- [ ] **Step 5: Emit task.created**

In `api/src/reminders/reminders.service.ts`, inject `RealtimeGateway`. After the transaction returns `result`, add:

```ts
const created = result.renewal + result.balance;
if (created > 0) {
  this.realtime.emitToBranch(branchId, "task.created", { count: created });
}
```

- [ ] **Step 6: Run the emission, payment, class, and reminder tests**

Run: `cd api && npx vitest run test/realtime-emissions.e2e-spec.ts test/payments.e2e-spec.ts test/classes.e2e-spec.ts test/class-bookings.e2e-spec.ts test/reminders.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add api/src/classes/classes.service.ts api/src/payments/gateway-webhooks.service.ts \
  api/src/reminders/reminders.service.ts api/test/realtime-emissions.e2e-spec.ts
git commit -m "feat(realtime): emit class, payment, and task events"
```

---

### Task 7: Frontend realtime listener

**Files:**
- Modify: `frontend/package.json` / `frontend/package-lock.json`
- Create: `frontend/src/components/realtime-listener.tsx`
- Modify: `frontend/src/components/app-shell.tsx`
- Create: `frontend/.env.example`

**Interfaces:**
- Consumes: socket events `event` (`{ type, branchId, at, data }`) and `ready`.
- Produces: `RealtimeListener` component, mounted once in `AppShell`.

- [ ] **Step 1: Install the client**

Run: `cd frontend && npm install socket.io-client@4.8.4`

- [ ] **Step 2: Create the listener**

```tsx
// frontend/src/components/realtime-listener.tsx
"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

type RealtimeEvent = {
  type: string;
  branchId: number;
  at: string;
  data: Record<string, unknown>;
};

const INVALIDATE: Record<string, string[][]> = {
  "attendance.checkin": [["attendance"], ["dashboard"], ["member"]],
  "attendance.checkout": [["attendance"], ["dashboard"], ["member"]],
  "class.capacity": [["class-session"], ["class-sessions"], ["bookings"]],
  "payment.received": [["subscriptions"], ["dues"], ["payments"], ["member"], ["dashboard"]],
  "task.created": []
};

const REFRESH = new Set(["payment.received", "task.created"]);

export function RealtimeListener() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connected = useRef(false);

  useEffect(() => {
    const base =
      process.env.NEXT_PUBLIC_REALTIME_URL ||
      (process.env.NODE_ENV === "development" ? "http://localhost:3002" : "");
    const socket = io(`${base}/realtime`, { withCredentials: true });

    const refresh = () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 750);
    };

    socket.on("connect", () => {
      if (connected.current) {
        for (const keys of Object.values(INVALIDATE)) {
          for (const key of keys) {
            queryClient.invalidateQueries({ queryKey: key });
          }
        }
        refresh();
      }
      connected.current = true;
    });

    socket.on("event", (event: RealtimeEvent) => {
      for (const key of INVALIDATE[event.type] ?? []) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      if (REFRESH.has(event.type)) refresh();
    });

    return () => {
      socket.disconnect();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [queryClient, router]);

  return null;
}
```

- [ ] **Step 3: Mount it in the shell**

In `frontend/src/components/app-shell.tsx`, import `RealtimeListener` and render it as the first child inside the outer `<div className="min-h-svh bg-muted/30">`.

- [ ] **Step 4: Document the optional URL**

Create `frontend/.env.example`:

```bash
# Optional in development; defaults to http://localhost:3002.
NEXT_PUBLIC_REALTIME_URL=http://localhost:3002
```

- [ ] **Step 5: Verify the frontend**

Run: `cd frontend && npm run typecheck && npm run lint && npm run build`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/package.json frontend/package-lock.json \
  frontend/src/components/realtime-listener.tsx frontend/src/components/app-shell.tsx \
  frontend/.env.example
git commit -m "feat(frontend): refresh open screens from realtime events"
```

---

### Task 8: AI Today card body

**Files:**
- Modify: `api/src/ai/ai.types.ts`
- Modify: `api/src/ai/ai.service.ts`
- Modify: `api/test/ai.e2e-spec.ts`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/components/dashboard/ai-today-card.tsx`

**Interfaces:**
- Produces: `AiTodayResponse.tasks[].body: string | null`.
- Consumes: `staffTask.body` from Prisma.

- [ ] **Step 1: Update the failing API test**

In `api/test/ai.e2e-spec.ts`, add `body?: string` to the `createTask` overrides type, then change the task test:

```ts
const task = await createTask({
  title: "Call the electrician",
  kind: "Facility",
  body: "Ask about the broken treadmill."
});
...
expect(res.body.tasks).toEqual([
  {
    id: task.id,
    title: "Call the electrician",
    kind: "Facility",
    due_date: null,
    body: "Ask about the broken treadmill."
  }
]);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd api && npx vitest run test/ai.e2e-spec.ts`

Expected: FAIL because the response has no `body` field.

- [ ] **Step 3: Return the body**

In `api/src/ai/ai.types.ts`, change the tasks type to:

```ts
tasks: Array<{
  id: number;
  title: string;
  kind: string;
  due_date: string | null;
  body: string | null;
}>;
```

In `api/src/ai/ai.service.ts`, add `body: row.body` to the `tasks.map`.

- [ ] **Step 4: Show the body on the card**

In `frontend/src/lib/types.ts`, add `body: string | null` to the `AiTodayResponse.tasks` entry.

In `frontend/src/components/dashboard/ai-today-card.tsx`, render it between the title and the due date:

```tsx
<p className="text-sm font-medium">{task.title}</p>
{task.body && (
  <p className="line-clamp-1 text-xs text-muted-foreground">{task.body}</p>
)}
<p className="text-xs text-muted-foreground">
  {task.due_date ? `Due ${formatDate(task.due_date)}` : "No due date"}
</p>
```

- [ ] **Step 5: Verify both sides**

Run: `cd api && npx vitest run test/ai.e2e-spec.ts && npm run build && npm run lint`

Run: `cd frontend && npm run typecheck && npm run lint && npm run build`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/ai api/test/ai.e2e-spec.ts frontend/src/lib/types.ts \
  frontend/src/components/dashboard/ai-today-card.tsx
git commit -m "feat(ai): show staff-task draft text on the today card"
```

---

### Task 9: Full verification and evidence

**Files:**
- Create: `docs/superpowers/plans/2026-11-29-phase-4c-evidence.md`

- [ ] **Step 1: Run the full API gate**

```bash
cd api && npm test && npm run build && npm run lint && npm run check:schema
```

Expected: every test file passes; build, lint, and schema check are clean.

- [ ] **Step 2: Run the full frontend gate**

```bash
cd frontend && npm run typecheck && npm run lint && npm run build
```

Expected: PASS.

- [ ] **Step 3: Smoke-test the live system**

```bash
docker compose --profile dev up -d
cd api && npm run db:deploy && npm run build
( node dist/main.js & echo $! > /tmp/ydl-api.pid )
sleep 4
curl -fsS http://localhost:3002/api/v1/health/live
docker compose --profile dev exec -T redis redis-cli keys 'bull:reminders:repeat*'
docker compose --profile dev exec -T redis redis-cli keys 'bull:webhooks:repeat*'
```

Then run the frontend on port 3001, log in as the seeded owner, and confirm in two tabs:

- A check-in updates the attendance screen and the dashboard without a manual reload.
- A class booking updates the session bookings screen.
- A mock online payment updates the member billing panel.
- The AI Today card shows a reminder draft on the second line.

Stop the API and frontend when done.

- [ ] **Step 4: Write the evidence**

Create `docs/superpowers/plans/2026-11-29-phase-4c-evidence.md` with:

- the command list and result for each gate;
- the smoke observations (scheduler keys, socket events seen, screens updated);
- known limits: one API instance, no Redis adapter, production Caddy proxy still Phase 5, live Razorpay still unverified.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/plans/2026-11-29-phase-4c-evidence.md
git commit -m "docs(phase-4c): record implementation evidence"
```

---

## What is left to the builder

- The exact wording of the task copy is pinned above; adjust only if a product review asks.
- The reconciliation loads every non-cancelled subscription for the branch. Batch it only if a real branch proves slow.
- `expiring_days` is clamped to zero or more, not to a maximum.
- A permanent webhook failure after five attempts opens no staff task in 4c; 4b's review tasks cover the money cases.

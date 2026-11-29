import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BillingService } from "../src/billing/billing.service.js";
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
});

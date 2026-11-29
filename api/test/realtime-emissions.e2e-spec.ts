import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

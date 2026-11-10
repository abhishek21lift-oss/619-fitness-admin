import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { seedReportFixtures } from "./helpers/report-fixtures.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;
type Summary = { label: string; value: string | number; type?: string };
type ReportBody = { rows: Array<Record<string, unknown>>; summary: Summary[] };

const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };
const YEAR_END = { from: "2026-10-01", to: "2026-12-31" };

describe("report registers", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let fixtures: Awaited<ReturnType<typeof seedReportFixtures>>;
  let managerAgent: Agent;

  async function report(
    slug: string,
    range: { from: string; to: string },
    q?: string
  ): Promise<ReportBody> {
    const res = await managerAgent
      .get(`/api/v1/reports/${slug}`)
      .query({ ...range, ...(q ? { q } : {}) })
      .expect(200);
    return res.body as ReportBody;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    await createUser(ctx.prisma, {
      branchId: branch.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    fixtures = await seedReportFixtures(ctx.prisma, branch.id, "a");
    ({ agent: managerAgent } = await loginAgent(app, "manager@example.com"));
  });

  describe("collection report", () => {
    it("returns every receipt with paid, billed and cancelled totals", async () => {
      const body = await report("gym-collection-report", OCTOBER);

      expect(body.rows).toHaveLength(5);
      expect(body.rows.map((row) => row.receipt_no)).toEqual([
        fixtures.payments.p4.receiptNo,
        fixtures.payments.p5.receiptNo,
        fixtures.payments.p3.receiptNo,
        fixtures.payments.p2.receiptNo,
        fixtures.payments.p1.receiptNo
      ]);
      expect(Object.keys(body.rows[0])).toEqual([
        "receipt_no",
        "invoice_no",
        "client",
        "plan_name",
        "paid_at",
        "mode",
        "total_paise",
        "amount_paise",
        "status"
      ]);
      expect(body.rows[0]).toMatchObject({
        client: "Aarav",
        plan_name: "Standard",
        paid_at: "2026-10-20",
        mode: "Card",
        total_paise: 100000,
        amount_paise: 10000,
        status: "paid"
      });
      expect(body.rows[2]).toMatchObject({
        receipt_no: fixtures.payments.p3.receiptNo,
        paid_at: "2026-10-07",
        mode: "Cash",
        total_paise: 50000,
        amount_paise: 50000,
        status: "cancelled"
      });

      expect(body.summary).toEqual([
        { label: "Receipts", value: 5 },
        { label: "Collected", value: 350000, type: "money" },
        { label: "Billed", value: 550000, type: "money" },
        { label: "Cancelled", value: 1 }
      ]);
    });

    it("searches members and escapes wildcard characters", async () => {
      const searched = await report("gym-collection-report", OCTOBER, "Aarav");
      expect(searched.rows).toHaveLength(3);

      const wildcard = await report("gym-collection-report", OCTOBER, "%");
      expect(wildcard.rows).toHaveLength(0);
    });
  });

  describe("cash register", () => {
    it("returns cash receipts and excludes cancelled amounts from cash collected", async () => {
      const body = await report("cash-payment-register", OCTOBER);

      expect(body.rows).toHaveLength(2);
      expect(body.rows.map((row) => row.receipt_no)).toEqual([
        fixtures.payments.p3.receiptNo,
        fixtures.payments.p2.receiptNo
      ]);
      expect(body.rows[0]).toMatchObject({
        client: "Aarav",
        plan_name: "Standard",
        paid_at: "2026-10-07",
        total_paise: 50000,
        amount_paise: 50000,
        status: "cancelled"
      });
      expect(body.rows[1]).toMatchObject({
        client: "Diya",
        plan_name: "Premium",
        paid_at: "2026-10-06",
        total_paise: 200000,
        amount_paise: 200000,
        status: "paid"
      });

      expect(body.summary).toEqual([
        { label: "Cash receipts", value: 1 },
        { label: "Cash collected", value: 200000, type: "money" },
        { label: "Cancelled", value: 1 }
      ]);
    });
  });

  describe("tax register", () => {
    it("returns only receipts carrying CGST or SGST", async () => {
      const body = await report("gst-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        receipt_no: fixtures.payments.p2.receiptNo,
        invoice_no: fixtures.payments.p2.invoiceNo,
        client: "Diya",
        paid_at: "2026-10-06",
        total_paise: 200000,
        cgst_paise: 9000,
        sgst_paise: 9000,
        tax: 18000,
        status: "paid"
      });

      expect(body.summary).toEqual([
        { label: "Tax receipts", value: 1 },
        { label: "CGST", value: 9000, type: "money" },
        { label: "SGST", value: 9000, type: "money" },
        { label: "Total tax", value: 18000, type: "money" }
      ]);
    });
  });

  describe("write off register", () => {
    it("returns the written-off balance with its reason and recorder", async () => {
      const body = await report("write-off-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        date: "2026-10-04",
        client: "Aarav",
        amount_paise: 5000,
        reason: "Goodwill",
        created_by_name: "Desk One"
      });

      expect(body.summary).toEqual([
        { label: "Write offs", value: 1 },
        { label: "Total written off", value: 5000, type: "money" }
      ]);
    });
  });

  describe("balance due register", () => {
    it("returns subscriptions with an outstanding balance and the next due date", async () => {
      const body = await report("balance-due-register", YEAR_END);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        start_date: "2026-10-01",
        end_date: "2026-12-31",
        next_due_date: "2026-11-01",
        total_amount_paise: 100000,
        paid_paise: 50000,
        balance: 50000,
        payment_status: "partial"
      });

      expect(body.summary).toEqual([
        { label: "Members in arrears", value: 1 },
        { label: "Total balance", value: 50000, type: "money" },
        { label: "Largest balance", value: 50000, type: "money" }
      ]);
    });
  });

  describe("recurring payments register", () => {
    it("returns outstanding recurring plans with the next due date", async () => {      const body = await report("recurring-subs-register", YEAR_END);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        created_at: "2026-10-01",
        plan_name: "Standard",
        start_date: "2026-10-01",
        end_date: "2026-12-31",
        status: "active",
        total_amount_paise: 100000,
        balance: 50000,
        paid_paise: 50000,
        next_due_date: "2026-11-01"
      });

      expect(body.summary).toEqual([
        { label: "Recurring plans", value: 1 },
        { label: "Outstanding", value: 50000, type: "money" }
      ]);
    });

    it("shows the purchase date on the Kolkata calendar day", async () => {
      await ctx.prisma.subscription.create({
        data: {
          branchId: fixtures.clients.c1.branchId,
          code: "S-IST-1",
          clientId: fixtures.clients.c1.id,
          planId: fixtures.plans.standard.id,
          trainerId: fixtures.users.trainer1.id,
          startDate: new Date("2026-10-02T00:00:00.000Z"),
          endDate: new Date("2026-11-30T00:00:00.000Z"),
          totalAmountPaise: 100000,
          status: "active",
          paymentStatus: "pending",
          createdAt: new Date("2026-10-01T19:00:00.000Z")
        }
      });

      const body = await report("recurring-subs-register", YEAR_END);
      const row = body.rows.find((item) => item.start_date === "2026-10-02");

      expect(row?.created_at).toBe("2026-10-02");
    });
  });

  describe("subscriptions register", () => {
    it("returns subscription sales, collected totals and balances", async () => {
      const body = await report("sales-resgister", OCTOBER);

      expect(body.rows).toHaveLength(4);
      expect(body.rows.map((row) => row.code)).toEqual([
        fixtures.subscriptions.s5.code,
        fixtures.subscriptions.s4.code,
        fixtures.subscriptions.s2.code,
        fixtures.subscriptions.s1.code
      ]);
      expect(body.rows[0]).toMatchObject({
        client: "Aarav",
        plan_name: "Trial",
        start_date: "2026-10-15",
        end_date: "2026-10-24",
        total_amount_paise: 0,
        paid_paise: 0,
        balance: 0,
        status: "active",
        payment_status: "paid"
      });
      expect(body.rows[1]).toMatchObject({
        client: "Rohan",
        plan_name: "Standard",
        start_date: "2026-10-10",
        end_date: "2026-11-09",
        total_amount_paise: 100000,
        paid_paise: 100000,
        balance: 0,
        status: "deleted",
        payment_status: "paid"
      });
      expect(body.rows[2]).toMatchObject({
        client: "Diya",
        plan_name: "Premium",
        total_amount_paise: 200000,
        paid_paise: 200000,
        balance: 0,
        status: "expired"
      });
      expect(body.rows[3]).toMatchObject({
        client: "Aarav",
        plan_name: "Standard",
        total_amount_paise: 100000,
        paid_paise: 50000,
        balance: 50000,
        status: "active",
        payment_status: "partial"
      });

      expect(body.summary).toEqual([
        { label: "Subscriptions", value: 4 },
        { label: "Sale value", value: 400000, type: "money" },
        { label: "Collected", value: 350000, type: "money" },
        { label: "Balance", value: 50000, type: "money" }
      ]);
    });
  });

  describe("session register", () => {
    it("returns every session feedback with trainer and rating summary", async () => {
      const body = await report("pt-register", OCTOBER);

      expect(body.rows).toHaveLength(3);
      expect(body.rows.map((row) => row.client)).toEqual(["Aarav", "Diya", "Aarav"]);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        trainer_name: "Trainer One",
        rating: 3,
        comments: null,
        status: "deleted",
        created_at: "2026-10-10T04:30:00.000Z"
      });
      expect(body.rows[1]).toMatchObject({
        client: "Diya",
        trainer_name: "Trainer Two",
        rating: 5,
        status: "closed"
      });

      expect(body.summary).toEqual([
        { label: "Sessions", value: 3 },
        { label: "Average rating", value: "4.0" },
        { label: "Open requests", value: 1 }
      ]);
    });
  });

  describe("recorded session register", () => {
    it("returns only closed sessions", async () => {
      const body = await report("recorded_session", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Diya",
        trainer_name: "Trainer Two",
        rating: 5,
        comments: null,
        created_at: "2026-10-09T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Recorded sessions", value: 1 },
        { label: "Average rating", value: "5.0" }
      ]);
    });
  });

  describe("deleted session register", () => {
    it("returns only deleted sessions", async () => {
      const body = await report("delete-pt-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        trainer_name: "Trainer One",
        rating: 3,
        comments: null,
        created_at: "2026-10-10T04:30:00.000Z"
      });

      expect(body.summary).toEqual([{ label: "Deleted sessions", value: 1 }]);
    });
  });

  describe("coupon code register", () => {
    it("returns coupons with redemption and active totals", async () => {
      const body = await report("coupon-code-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        code: "SAVE10",
        name: "Save 10",
        type: "percent",
        value: 10,
        valid_from: "2026-10-01",
        valid_to: "2026-12-31",
        used_count: 3,
        usage_limit: 100,
        active: "active"
      });

      expect(body.summary).toEqual([
        { label: "Coupons", value: 1 },
        { label: "Redemptions", value: 3 },
        { label: "Active", value: 1 }
      ]);
    });

    it("filters on the Kolkata calendar day and escapes search wildcards", async () => {
      const branchId = fixtures.clients.c1.branchId;
      await ctx.prisma.coupon.create({
        data: {
          branchId,
          code: "IST-OCT",
          createdAt: new Date("2026-10-01T00:30:00+05:30")
        }
      });
      await ctx.prisma.coupon.create({
        data: {
          branchId,
          code: "IST-SEP",
          createdAt: new Date("2026-09-30T23:30:00+05:30")
        }
      });

      const boundary = await report("coupon-code-register", {
        from: "2026-10-01",
        to: "2026-10-01"
      });
      expect(boundary.rows).toHaveLength(1);
      expect(boundary.rows[0].code).toBe("IST-OCT");

      const wildcard = await report("coupon-code-register", OCTOBER, "%");
      expect(wildcard.rows).toHaveLength(0);

      const searched = await report("coupon-code-register", OCTOBER, "SAVE");
      expect(searched.rows).toHaveLength(1);
      expect(searched.rows[0].code).toBe("SAVE10");
    });
  });

  describe("expired membership register", () => {
    it("returns memberships ending in the range, excluding cancelled or deleted", async () => {
      const body = await report("expiry-membership-resgister", {
        from: "2026-09-01",
        to: "2026-10-31"
      });

      expect(body.rows.map((row) => row.client)).toEqual(["Aarav", "Diya", "Kabir"]);
      expect(body.rows[0]).toMatchObject({
        client: "Aarav",
        plan_name: "Trial",
        start_date: "2026-10-15",
        end_date: "2026-10-24",
        total_amount_paise: 0,
        paid_paise: 0,
        status: "active",
        payment_status: "paid"
      });
      expect(body.rows[1]).toMatchObject({
        client: "Diya",
        plan_name: "Premium",
        end_date: "2026-10-20",
        total_amount_paise: 200000,
        paid_paise: 200000,
        status: "expired",
        payment_status: "paid"
      });
      expect(body.rows[2]).toMatchObject({
        client: "Kabir",
        plan_name: "Standard",
        end_date: "2026-09-30",
        total_amount_paise: 100000,
        paid_paise: 0,
        status: "expired",
        payment_status: "pending"
      });

      expect(body.summary).toEqual([
        { label: "Expired memberships", value: 3 },
        { label: "Sale value", value: 300000, type: "money" },
        { label: "Outstanding", value: 100000, type: "money" }
      ]);
    });
  });

  describe("expired session register", () => {
    it("returns memberships ending in the range with remaining sessions", async () => {
      const body = await report("expiry-membership-resgister-future", OCTOBER);

      expect(body.rows.map((row) => row.client)).toEqual(["Diya", "Aarav"]);
      expect(body.rows[0]).toEqual({
        client: "Diya",
        plan_name: "Premium",
        start_date: "2026-10-05",
        end_date: "2026-10-20",
        sessions_used: 8,
        sessions_total: 8,
        total_amount_paise: 200000,
        status: "expired"
      });
      expect(body.rows[1]).toEqual({
        client: "Aarav",
        plan_name: "Trial",
        start_date: "2026-10-15",
        end_date: "2026-10-24",
        sessions_used: 1,
        sessions_total: 4,
        total_amount_paise: 0,
        status: "active"
      });

      expect(body.summary).toEqual([
        { label: "Expiring soon", value: 2 },
        { label: "Remaining sessions", value: 3 }
      ]);
    });
  });

  describe("deleted subscription register", () => {
    it("returns deleted subscriptions and their value", async () => {
      const body = await report("deleted-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        code: fixtures.subscriptions.s4.code,
        client: "Rohan",
        plan_name: "Standard",
        start_date: "2026-10-10",
        end_date: "2026-11-09",
        total_amount_paise: 100000,
        status: "deleted",
        client_status: "deleted"
      });

      expect(body.summary).toEqual([
        { label: "Deleted subscriptions", value: 1 },
        { label: "Value", value: 100000, type: "money" }
      ]);
    });
  });

  describe("trial register", () => {
    it("returns free-trial subscriptions", async () => {
      const body = await report("trial-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Trial",
        start_date: "2026-10-15",
        end_date: "2026-10-24",
        total_amount_paise: 0,
        status: "active",
        payment_status: "paid"
      });

      expect(body.summary).toEqual([
        { label: "Trials", value: 1 },
        { label: "Active trials", value: 1 },
        { label: "Converted / other", value: 0 }
      ]);
    });
  });

  describe("cancel subscription register", () => {
    it("returns cancellations with amount and fee", async () => {
      const body = await report("cancel-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        amount_paise: 1000,
        fee_paise: 100,
        reason: "Relocation",
        created_at: "2026-10-11T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 1000, type: "money" },
        { label: "Fees", value: 100, type: "money" }
      ]);
    });
  });

  describe("transfer register", () => {
    it("returns transfers with the receiving member", async () => {
      const body = await report("transfer-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        to_client: "Isha",
        amount_paise: 0,
        fee_paise: 500,
        reason: "Shift",
        created_at: "2026-10-12T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 0, type: "money" },
        { label: "Fees", value: 500, type: "money" }
      ]);
    });
  });

  describe("freeze register", () => {
    it("returns freezes with the frozen period", async () => {
      const body = await report("freeze-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        from_date: "2026-10-13",
        to_date: "2026-10-20",
        days: 7,
        amount_paise: 0,
        fee_paise: 200,
        reason: null,
        created_at: "2026-10-13T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 0, type: "money" },
        { label: "Fees", value: 200, type: "money" }
      ]);
    });
  });

  describe("upgrade register", () => {
    it("returns upgrades with the new plan and amount", async () => {
      const body = await report("upgrade-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        new_plan_name: "Premium",
        amount_paise: 50000,
        fee_paise: 0,
        reason: null,
        created_at: "2026-10-14T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 50000, type: "money" },
        { label: "Fees", value: 0, type: "money" }
      ]);
    });
  });

  describe("extension register", () => {
    it("returns extensions with added days and amount", async () => {
      const body = await report("extend-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        from_date: "2026-10-20",
        to_date: "2026-10-27",
        days: 7,
        amount_paise: 20000,
        fee_paise: 100,
        reason: null,
        created_at: "2026-10-15T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 20000, type: "money" },
        { label: "Fees", value: 100, type: "money" }
      ]);
    });
  });

  describe("downgrade register", () => {
    it("returns downgrades with the new plan and amount", async () => {
      const body = await report("downgrade-subs-register", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        client: "Aarav",
        plan_name: "Standard",
        new_plan_name: "Standard",
        amount_paise: 0,
        fee_paise: 0,
        reason: null,
        created_at: "2026-10-16T04:30:00.000Z"
      });

      expect(body.summary).toEqual([
        { label: "Records", value: 1 },
        { label: "Amount", value: 0, type: "money" },
        { label: "Fees", value: 0, type: "money" }
      ]);
    });
  });

  describe("course orders register", () => {
    it("returns program enrolments with the program price", async () => {
      const body = await report("course-my-orders", OCTOBER);

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toEqual({
        joined_at: "2026-10-02",
        client: "Aarav",
        program_name: "Foundation",
        start_date: "2026-10-01",
        end_date: "2026-10-31",
        price_paise: 150000,
        fee_status: "not_collected"
      });

      expect(body.summary).toEqual([
        { label: "Course orders", value: 1 },
        { label: "Recorded value", value: 150000, type: "money" },
        { label: "Free enrolments", value: 0 }
      ]);
    });

    it("shows the enrolled date on the Kolkata calendar day", async () => {
      await ctx.prisma.programMember.create({
        data: {
          programId: fixtures.program.pr1.id,
          clientId: fixtures.clients.c2.id,
          joinedAt: new Date("2026-10-01T00:30:00+05:30")
        }
      });

      const body = await report("course-my-orders", { from: "2026-10-01", to: "2026-10-01" });

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0]).toMatchObject({
        joined_at: "2026-10-01",
        client: "Diya",
        program_name: "Foundation"
      });
    });
  });

  describe("receipt register log", () => {
    it("ranges and orders by the creation time, not the receipt date", async () => {
      const body = await report("updated-receipt-register", OCTOBER);

      expect(body.rows.map((row) => row.receipt_no)).toEqual([
        fixtures.payments.p5.receiptNo,
        fixtures.payments.p3.receiptNo,
        fixtures.payments.p2.receiptNo,
        fixtures.payments.p1.receiptNo
      ]);
      expect(body.rows[0]).toMatchObject({
        invoice_no: fixtures.payments.p5.invoiceNo,
        paid_at: "2026-10-10",
        created_at: "2026-10-10T04:30:00.000Z",
        client: "Rohan",
        plan_name: "Standard",
        mode: "UPI",
        total_paise: 100000,
        amount_paise: 100000,
        status: "paid"
      });
      expect(body.rows.some((row) => row.receipt_no === fixtures.payments.p4.receiptNo)).toBe(
        false
      );

      expect(body.summary).toEqual([
        { label: "Receipts", value: 4 },
        { label: "Paid total", value: 340000, type: "money" }
      ]);
    });

    it("filters on the Kolkata calendar day", async () => {
      const branchId = fixtures.clients.c1.branchId;
      await ctx.prisma.payment.create({
        data: {
          branchId,
          receiptNo: "IST-OCT",
          clientId: fixtures.clients.c1.id,
          amountPaise: 1000,
          totalPaise: 1000,
          mode: "UPI",
          status: "paid",
          paidAt: new Date("2026-10-01T00:00:00.000Z"),
          createdAt: new Date("2026-10-01T00:30:00+05:30")
        }
      });
      await ctx.prisma.payment.create({
        data: {
          branchId,
          receiptNo: "IST-SEP",
          clientId: fixtures.clients.c1.id,
          amountPaise: 1000,
          totalPaise: 1000,
          mode: "UPI",
          status: "paid",
          paidAt: new Date("2026-09-30T00:00:00.000Z"),
          createdAt: new Date("2026-09-30T23:30:00+05:30")
        }
      });

      const body = await report("updated-receipt-register", {
        from: "2026-10-01",
        to: "2026-10-01"
      });

      expect(body.rows).toHaveLength(1);
      expect(body.rows[0].receipt_no).toBe("IST-OCT");
    });
  });
});

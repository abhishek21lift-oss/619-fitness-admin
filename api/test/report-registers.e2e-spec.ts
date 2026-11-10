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

describe("money registers", () => {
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
});

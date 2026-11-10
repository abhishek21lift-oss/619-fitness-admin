import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { seedBranchBFixtures, seedReportFixtures } from "./helpers/report-fixtures.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;
type Summary = { label: string; value: string | number; type?: string };
type ReportBody = { rows: Array<Record<string, unknown>>; summary: Summary[] };

const OCTOBER = { from: "2026-10-01", to: "2026-10-31" };

function byKey(rows: Array<Record<string, unknown>>, key: string): Map<string, Record<string, unknown>> {
  return new Map(rows.map((row) => [String(row[key]), row]));
}

describe("report analysis", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let fixtures: Awaited<ReturnType<typeof seedReportFixtures>>;
  let managerAgent: Agent;
  let managerBAgent: Agent;
  let deskAgent: Agent;

  async function report(slug: string, range = OCTOBER, q?: string): Promise<ReportBody> {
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
    const branchA = await ctx.prisma.branch.create({
      data: { name: "Branch A", code: "BRANCH-A" }
    });
    const branchB = await ctx.prisma.branch.create({
      data: { name: "Branch B", code: "BRANCH-B" }
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com",
      name: "Manager"
    });
    await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "front_desk",
      email: "desk@example.com",
      name: "Desk"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "manager",
      email: "manager-b@example.com",
      name: "Manager B"
    });
    fixtures = await seedReportFixtures(ctx.prisma, branchA.id, "a");
    await seedBranchBFixtures(ctx.prisma, branchB.id, "b");
    ({ agent: managerAgent } = await loginAgent(app, "manager@example.com"));
    ({ agent: deskAgent } = await loginAgent(app, "desk@example.com"));
    ({ agent: managerBAgent } = await loginAgent(app, "manager-b@example.com"));
  });

  describe("traffic analysis", () => {
    it("buckets check-ins by Kolkata day", async () => {
      const body = await report("gym-traffic");

      expect(body.rows).toEqual([
        { day: "2026-10-02", checkins: 1, visitors: 1, repeat_visits: 0 },
        { day: "2026-10-01", checkins: 2, visitors: 2, repeat_visits: 0 }
      ]);
      expect(body.summary).toEqual([
        { label: "Check-ins", value: 3 },
        { label: "Days with traffic", value: 2 },
        { label: "Average per day", value: "1.5" },
        { label: "Busiest day", value: "2026-10-01" }
      ]);
    });

    it("puts a 00:30 IST check-in on its Kolkata day and excludes the previous day", async () => {
      await ctx.prisma.attendance.createMany({
        data: [
          {
            branchId: fixtures.clients.c1.branchId,
            clientId: fixtures.clients.c1.id,
            checkinAt: new Date("2026-10-01T00:30:00+05:30"),
            checkoutAt: new Date("2026-10-01T01:30:00+05:30")
          },
          {
            branchId: fixtures.clients.c1.branchId,
            clientId: fixtures.clients.c1.id,
            checkinAt: new Date("2026-09-30T23:30:00+05:30"),
            checkoutAt: new Date("2026-10-01T00:15:00+05:30")
          }
        ]
      });

      const body = await report("gym-traffic", { from: "2026-10-01", to: "2026-10-01" });

      expect(body.rows).toEqual([
        { day: "2026-10-01", checkins: 3, visitors: 2, repeat_visits: 1 }
      ]);
    });
  });

  it("groups members by status and gender", async () => {
    const body = await report("gym-members-report");

    expect(body.rows).toHaveLength(5);
    const byStatusAndGender = new Map(
      body.rows.map((row) => [`${row.status}/${row.gender}`, row])
    );
    expect(byStatusAndGender.get("active/Female")).toMatchObject({ members: 2, active: 2 });
    expect(byStatusAndGender.get("active/Male")).toMatchObject({ members: 1, active: 1 });
    expect(byStatusAndGender.get("expired/Male")).toMatchObject({ members: 1, active: 0 });
    expect(byStatusAndGender.get("enquiry/Female")).toMatchObject({ members: 1, active: 0 });
    expect(byStatusAndGender.get("deleted/Male")).toMatchObject({ members: 1, active: 0 });
    expect(body.summary).toEqual([
      { label: "Members joined", value: 6 },
      { label: "Active", value: 3 },
      { label: "Groups", value: 5 }
    ]);
  });

  it("groups follow-ups by enquiry stage and status", async () => {
    const body = await report("gym-enquiry-report");

    expect(body.rows).toHaveLength(3);
    const groups = new Map(
      body.rows.map((row) => [`${row.stage}/${row.status}`, row.followups])
    );
    expect(groups.get("tapped/done")).toBe(1);
    expect(groups.get("untapped/open")).toBe(1);
    expect(groups.get("tapped/open")).toBe(1);
    expect(body.summary).toEqual([
      { label: "Follow-ups", value: 3 },
      { label: "Done", value: 1 },
      { label: "Open", value: 2 }
    ]);
  });

  it("totals collections by payment mode, including cancellations", async () => {
    const body = await report("gym-collection-analysis");

    expect(body.rows).toEqual([
      { mode: "Cash", receipts: 2, collected: 250000, cancelled: 50000 },
      { mode: "UPI", receipts: 2, collected: 140000, cancelled: 0 },
      { mode: "Card", receipts: 1, collected: 10000, cancelled: 0 }
    ]);
    expect(body.summary).toEqual([
      { label: "Receipts", value: 5 },
      { label: "Collected", value: 400000, type: "money" },
      { label: "Modes used", value: 3 }
    ]);
  });

  it("totals subscriptions and collections by plan", async () => {
    const body = await report("gym-subscription-analysis");

    expect(body.rows).toHaveLength(3);
    const plans = byKey(body.rows, "plan_name");
    expect(plans.get("Standard")).toMatchObject({
      subscriptions: 2,
      active: 1,
      value: 200000,
      collected: 150000
    });
    expect(plans.get("Premium")).toMatchObject({
      subscriptions: 1,
      active: 0,
      value: 200000,
      collected: 200000
    });
    expect(plans.get("Trial")).toMatchObject({
      subscriptions: 1,
      active: 1,
      value: 0,
      collected: 0
    });
    expect(body.summary).toEqual([
      { label: "Subscriptions", value: 4 },
      { label: "Sale value", value: 400000, type: "money" },
      { label: "Collected", value: 350000, type: "money" }
    ]);
  });

  it("measures follow-up workload by assignee", async () => {
    const body = await report("followup-analysis");

    expect(body.rows).toEqual([
      { staff: "Trainer One", followups: 2, done: 1, open: 1, completion: 50 },
      { staff: "Unassigned", followups: 1, done: 0, open: 1, completion: 0 }
    ]);
    expect(body.summary).toEqual([
      { label: "Follow-ups", value: 3 },
      { label: "Done", value: 1 },
      { label: "Completion", value: "33%" }
    ]);
  });

  it("measures enquiry conversion by lead source", async () => {
    const body = await report("conversion-analysis");

    expect(body.rows).toHaveLength(2);
    const sources = byKey(body.rows, "source");
    expect(sources.get("Facebook")).toMatchObject({ enquiries: 1, converted: 1, rate: 100 });
    expect(sources.get("Google")).toMatchObject({ enquiries: 1, converted: 0, rate: 0 });
    expect(body.summary).toEqual([
      { label: "Enquiries", value: 2 },
      { label: "Converted", value: 1 },
      { label: "Conversion", value: "50%" }
    ]);
  });

  it("groups enquiries by stage and status", async () => {
    const body = await report("enquiry-analysis");

    expect(body.rows).toHaveLength(2);
    const groups = new Map(
      body.rows.map((row) => [`${row.stage}/${row.status}`, row])
    );
    expect(groups.get("tapped/converted")).toMatchObject({ enquiries: 1, expected: 50000 });
    expect(groups.get("untapped/open")).toMatchObject({ enquiries: 1, expected: 30000 });
    expect(body.summary).toEqual([
      { label: "Enquiries", value: 2 },
      { label: "Expected value", value: 80000, type: "money" },
      { label: "Stages", value: 2 }
    ]);
  });

  it("measures enquiry conversion by handling staff member", async () => {
    const body = await report("staff-conversion-analysis");

    expect(body.rows).toHaveLength(2);
    const staff = byKey(body.rows, "staff");
    expect(staff.get("Desk One")).toMatchObject({ enquiries: 1, converted: 1, rate: 100 });
    expect(staff.get("Trainer One")).toMatchObject({ enquiries: 1, converted: 0, rate: 0 });
    expect(body.summary).toEqual([
      { label: "Enquiries", value: 2 },
      { label: "Converted", value: 1 },
      { label: "Conversion", value: "50%" }
    ]);
  });

  it("totals expenses by category", async () => {
    const body = await report("gym-expense-analysis");

    expect(body.rows).toEqual([
      { category: "Salary", entries: 1, total: 50000 },
      { category: "Rent", entries: 1, total: 30000 }
    ]);
    expect(body.summary).toEqual([
      { label: "Expenses", value: 80000, type: "money" },
      { label: "Entries", value: 2 },
      { label: "Top category", value: "Salary" }
    ]);
  });

  it("reports monthly profit and loss with an expense-only month", async () => {
    const body = await report("profit-loss-analysis", {
      from: "2026-09-01",
      to: "2026-10-31"
    });

    expect(body.rows).toEqual([
      { month: "2026-10", collected: 350000, expenses: 80000, profit: 270000 },
      { month: "2026-09", collected: 0, expenses: 10000, profit: -10000 }
    ]);
    expect(body.summary).toEqual([
      { label: "Collected", value: 350000, type: "money" },
      { label: "Expenses", value: 90000, type: "money" },
      { label: "Profit", value: 260000, type: "money" },
      { label: "Margin", value: "74%" }
    ]);
  });

  it("reports daily billing receipts", async () => {
    const body = await report("payments-graph");

    expect(body.rows).toHaveLength(4);
    const days = byKey(body.rows, "day");
    expect(days.get("2026-10-02")).toMatchObject({ receipts: 1, collected: 40000, billed: 100000 });
    expect(days.get("2026-10-06")).toMatchObject({ receipts: 1, collected: 200000, billed: 200000 });
    expect(days.get("2026-10-10")).toMatchObject({ receipts: 1, collected: 100000, billed: 100000 });
    expect(days.get("2026-10-20")).toMatchObject({ receipts: 1, collected: 10000, billed: 100000 });
    expect(body.summary).toEqual([
      { label: "Receipts", value: 4 },
      { label: "Collected", value: 350000, type: "money" },
      { label: "Billed", value: 500000, type: "money" }
    ]);
  });

  it("ranks staff by collected receipts", async () => {
    const body = await report("sales-leaderboard");

    expect(body.rows).toHaveLength(2);
    const staff = byKey(body.rows, "staff");
    expect(staff.get("Desk One")).toMatchObject({ receipts: 3, collected: 150000 });
    expect(staff.get("Trainer Two")).toMatchObject({ receipts: 1, collected: 200000 });
    // Legacy orders by collected, so the highest collector is the top seller.
    expect(body.summary).toEqual([
      { label: "Top seller", value: "Trainer Two" },
      { label: "Receipts", value: 4 },
      { label: "Collected", value: 350000, type: "money" }
    ]);
  });

  it("reports collections, cancellations and receipts by day", async () => {
    const body = await report("daily-collection-analysis");

    expect(body.rows).toHaveLength(5);
    expect(body.rows.map((row) => row.day)).toEqual([
      "2026-10-20",
      "2026-10-10",
      "2026-10-07",
      "2026-10-06",
      "2026-10-02"
    ]);
    expect(body.summary).toEqual([
      { label: "Collected", value: 350000, type: "money" },
      { label: "Cancelled", value: 50000, type: "money" },
      { label: "Days", value: 5 }
    ]);
  });

  it("summarizes personal-training sessions by trainer", async () => {
    const body = await report("pt-analysis");

    expect(body.rows).toEqual([
      { trainer: "Trainer One", sessions: 2, avg_rating: 3.5, open: 1, closed: 0 },
      { trainer: "Trainer Two", sessions: 1, avg_rating: 5, open: 0, closed: 1 }
    ]);
    expect(body.summary).toEqual([
      { label: "Sessions", value: 3 },
      { label: "Trainers", value: 2 },
      { label: "Open requests", value: 1 }
    ]);
  });

  it("ranks trainers by attributed sale value", async () => {
    const body = await report("tr-sales-leaderboard");

    expect(body.rows).toHaveLength(2);
    const trainers = byKey(body.rows, "trainer");
    expect(trainers.get("Trainer One")).toMatchObject({
      clients: 1,
      subscriptions: 2,
      value: 100000
    });
    expect(trainers.get("Trainer Two")).toMatchObject({
      clients: 2,
      subscriptions: 2,
      value: 300000
    });
    expect(body.summary).toEqual([
      { label: "Top trainer", value: "Trainer Two" },
      { label: "Subscriptions", value: 4 },
      { label: "Sale value", value: 400000, type: "money" }
    ]);
  });

  it("forecasts renewals for memberships ending in the future range", async () => {
    const body = await report("revenue-forecast", {
      from: "2026-10-01",
      to: "2026-12-31"
    });

    expect(body.rows).toEqual([
      { month: "2026-10", expiring: 1, expected: 0, pending: 0 },
      { month: "2026-12", expiring: 1, expected: 100000, pending: 100000 }
    ]);
    expect(body.summary).toEqual([
      { label: "Expected renewals", value: 2 },
      { label: "Forecast value", value: 100000, type: "money" },
      { label: "Unpaid value", value: 100000, type: "money" }
    ]);
  });

  it("lists transformation records", async () => {
    const body = await report("measurement_list");

    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({
      client: "Aarav",
      trainer_name: "Trainer One",
      weight_before: "80",
      weight_after: "75",
      notes: "Cut",
      created_at: "2026-10-17"
    });
    expect(body.summary).toEqual([
      { label: "Transformations", value: 1 },
      { label: "Members", value: 1 },
      { label: "Trainers", value: 1 }
    ]);
  });

  it("groups enquiries and expected value by lead source", async () => {
    const body = await report("lead-source-analysis");

    expect(body.rows).toHaveLength(2);
    const sources = byKey(body.rows, "source");
    expect(sources.get("Facebook")).toMatchObject({
      enquiries: 1,
      converted: 1,
      expected: 50000
    });
    expect(sources.get("Google")).toMatchObject({
      enquiries: 1,
      converted: 0,
      expected: 30000
    });
    expect(body.summary).toEqual([
      { label: "Enquiries", value: 2 },
      { label: "Converted", value: 1 },
      { label: "Sources", value: 2 }
    ]);
  });

  it("compares every branch for Branch Analysis", async () => {
    const body = await report("multi-branch-analysis");

    expect(body.rows).toEqual([
      {
        name: "Branch A",
        members: 6,
        active_subs: 2,
        collected: 350000,
        expenses: 80000,
        profit: 270000
      },
      {
        name: "Branch B",
        members: 1,
        active_subs: 0,
        collected: 25000,
        expenses: 5000,
        profit: 20000
      }
    ]);
    expect(body.summary).toEqual([
      { label: "Branches", value: 2 },
      { label: "Members", value: 7 },
      { label: "Collected", value: 375000, type: "money" }
    ]);

    const otherManager = await managerBAgent
      .get("/api/v1/reports/multi-branch-analysis")
      .query(OCTOBER)
      .expect(200);
    expect(otherManager.body.rows.map((row: { name: string }) => row.name)).toEqual([
      "Branch A",
      "Branch B"
    ]);

    const desk = await deskAgent
      .get("/api/v1/reports/multi-branch-analysis")
      .query(OCTOBER)
      .expect(403);
    expect(desk.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("ignores q on a non-searchable analysis", async () => {
    const plain = await report("gym-collection-analysis");
    const searched = await report("gym-collection-analysis", OCTOBER, "zzz");

    expect(searched.rows).toEqual(plain.rows);
    expect(searched.summary).toEqual(plain.summary);
  });
});

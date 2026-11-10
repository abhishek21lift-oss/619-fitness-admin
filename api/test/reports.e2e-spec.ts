import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import { addDays, todayISO } from "../src/common/dates.js";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { seedBranchBFixtures, seedReportFixtures } from "./helpers/report-fixtures.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

const SLUGS = [
  "gym-collection-report",
  "sales-resgister",
  "cash-payment-register",
  "pt-register",
  "recorded_session",
  "delete-pt-register",
  "coupon-code-register",
  "expiry-membership-resgister",
  "expiry-membership-resgister-future",
  "balance-due-register",
  "gst-register",
  "write-off-register",
  "deleted-subs-register",
  "trial-subs-register",
  "cancel-subs-register",
  "transfer-subs-register",
  "freeze-subs-register",
  "upgrade-register",
  "extend-subs-register",
  "downgrade-subs-register",
  "course-my-orders",
  "updated-receipt-register",
  "recurring-subs-register"
];

const ANALYSIS_SLUGS = [
  "gym-traffic",
  "gym-members-report",
  "gym-enquiry-report",
  "gym-collection-analysis",
  "gym-subscription-analysis",
  "followup-analysis",
  "conversion-analysis",
  "enquiry-analysis",
  "staff-conversion-analysis",
  "gym-expense-analysis",
  "profit-loss-analysis",
  "payments-graph",
  "sales-leaderboard",
  "daily-collection-analysis",
  "pt-analysis",
  "tr-sales-leaderboard",
  "revenue-forecast",
  "measurement_list",
  "lead-source-analysis",
  "multi-branch-analysis"
];

describe("reports contract", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let branchBPayment: { receiptNo: string };
  let managerAgent: Agent;
  let deskAgent: Agent;
  let trainerAgent: Agent;
  let ownerBAgent: Agent;
  const today = todayISO();

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => ctx.close());

  beforeEach(async () => {
    await resetDb(ctx.prisma);

    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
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
      branchId: branchA.id,
      role: "trainer",
      email: "trainer@example.com",
      name: "Trainer"
    });
    await createUser(ctx.prisma, {
      branchId: branchB.id,
      role: "owner",
      email: "owner-b@example.com",
      name: "Owner B"
    });

    await seedReportFixtures(ctx.prisma, branchA.id, "a");
    branchBPayment = (await seedBranchBFixtures(ctx.prisma, branchB.id, "b")).payment;

    ({ agent: managerAgent } = await loginAgent(app, "manager@example.com"));
    ({ agent: deskAgent } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainerAgent } = await loginAgent(app, "trainer@example.com"));
    ({ agent: ownerBAgent } = await loginAgent(app, "owner-b@example.com"));
  });

  it("lists the twenty-three registers and twenty analyses", async () => {
    const res = await managerAgent.get("/api/v1/reports").expect(200);

    expect(res.body.registers.map((item: { slug: string }) => item.slug)).toEqual(SLUGS);
    expect(res.body.analysis.map((item: { slug: string }) => item.slug)).toEqual(ANALYSIS_SLUGS);
    const allSlugs = [...res.body.registers, ...res.body.analysis].map(
      (item: { slug: string }) => item.slug
    );
    expect(allSlugs).toHaveLength(43);
    expect(new Set(allSlugs).size).toBe(allSlugs.length);
    for (const item of res.body.registers) {
      expect(item.searchable).toBe(true);
    }
    for (const item of res.body.analysis) {
      expect(item.searchable).toBe(false);
    }
  });

  it("returns 404 for an unknown report", async () => {
    const res = await managerAgent.get("/api/v1/reports/not-a-report").expect(404);

    expect(res.body.error).toMatchObject({
      code: "NOT_FOUND",
      message: "Report not found."
    });
  });

  it("rejects a range whose end is before its start", async () => {
    const res = await managerAgent
      .get("/api/v1/reports/gym-collection-report")
      .query({ from: "2026-10-31", to: "2026-10-01" })
      .expect(400);

    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.fields.to).toBe("End date must be on or after the start date");
  });

  it("rejects unknown query fields", async () => {
    const res = await managerAgent
      .get("/api/v1/reports/gym-collection-report")
      .query({ from: "2026-10-01", to: "2026-10-31", page: "2" })
      .expect(400);

    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.fields.page).toBeDefined();
  });

  it("applies the default, all and independent date ranges", async () => {
    const defaulted = await managerAgent
      .get("/api/v1/reports/gym-collection-report")
      .expect(200);
    expect(defaulted.body.from).toBe(addDays(today, -29));
    expect(defaulted.body.to).toBe(today);

    const all = await managerAgent.get("/api/v1/reports/balance-due-register").expect(200);
    expect(all.body.from).toBe(addDays(today, -730));
    expect(all.body.to).toBe(addDays(today, 180));

    const future = await managerAgent
      .get("/api/v1/reports/expiry-membership-resgister-future")
      .expect(200);
    expect(future.body.from).toBe(today);
    expect(future.body.to).toBe(addDays(today, 30));

    const fromOnly = await managerAgent
      .get("/api/v1/reports/gym-collection-report")
      .query({ from: "2026-10-05" })
      .expect(200);
    expect(fromOnly.body.from).toBe("2026-10-05");
    expect(fromOnly.body.to).toBe(today);

    const toOnly = await managerAgent
      .get("/api/v1/reports/gym-collection-report")
      .query({ to: "2026-10-05" })
      .expect(200);
    expect(toOnly.body.from).toBe(addDays(today, -29));
    expect(toOnly.body.to).toBe("2026-10-05");
  });

  it("denies front desk and trainer access", async () => {
    const desk = await deskAgent.get("/api/v1/reports").expect(403);
    expect(desk.body.error.code).toBe("PERMISSION_DENIED");

    const trainer = await trainerAgent.get("/api/v1/reports").expect(403);
    expect(trainer.body.error.code).toBe("PERMISSION_DENIED");
  });

  it("scopes results to the signed-in user's branch", async () => {
    const res = await ownerBAgent
      .get("/api/v1/reports/gym-collection-report")
      .query({ from: "2026-10-01", to: "2026-10-31" })
      .expect(200);

    expect(res.body.rows).toHaveLength(1);
    expect(res.body.rows[0].receipt_no).toBe(branchBPayment.receiptNo);
    expect(res.body.summary).toContainEqual({
      label: "Collected",
      value: 25000,
      type: "money"
    });
  });

  it("downloads a report as CSV", async () => {
    const res = await managerAgent
      .get("/api/v1/reports/gym-collection-report/csv")
      .query({ from: "2026-10-01", to: "2026-10-31" })
      .expect(200);

    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe(
      'attachment; filename="gym-collection-report.csv"'
    );
    expect(res.text.startsWith("\uFEFF")).toBe(true);
    expect(res.text.slice(1).split("\r\n")[0]).toBe(
      '"Receipt","Invoice","Member","Plan","Date","Mode","Bill total","Paid","Status"'
    );
  });
});

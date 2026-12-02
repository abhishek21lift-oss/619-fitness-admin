import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bootstrapProduction } from "../src/bootstrap/production.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

const input = {
  branchCode: "KALYANPUR",
  branchName: "619 Fitness Studio",
  ownerEmail: "owner@example.com",
  ownerName: "Owner",
  ownerPassword: "correct-horse-battery",
  gstin: "27AAPFU0939F1ZV",
  cgstRate: 9,
  sgstRate: 9,
  receiptPrefix: "RCPT",
  invoicePrefix: "INV",
  supportEmail: "help@example.com",
  supportPhone: "9876500000"
};

describe("production bootstrap", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });
  beforeEach(async () => {
    await resetDb(ctx.prisma);
  });

  it("creates one branch and one owner with no demo rows", async () => {
    const result = await bootstrapProduction(ctx.prisma, input);
    expect(await ctx.prisma.branch.count()).toBe(1);
    expect(await ctx.prisma.user.count()).toBe(1);
    expect(await ctx.prisma.client.count()).toBe(0);
    expect(await ctx.prisma.product.count()).toBe(0);
    expect(await ctx.prisma.order.count()).toBe(0);
    expect(await ctx.prisma.smsRecharge.count()).toBe(0);
    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: result.branchId } });
    expect(branch.settingsJson).toMatchObject({ gst_no: "27AAPFU0939F1ZV" });
    const settings = await ctx.prisma.setting.findMany({
      where: { branchId: result.branchId },
      orderBy: { key: "asc" }
    });
    expect(Object.fromEntries(settings.map((row) => [row.key, row.value]))).toMatchObject({
      cgst_rate: "9",
      sgst_rate: "9",
      receipt_prefix: "RCPT",
      invoice_prefix: "INV",
      support_email: "help@example.com",
      support_phone: "9876500000"
    });
  });

  it("refuses a weak or demo password", async () => {
    await expect(bootstrapProduction(ctx.prisma, { ...input, ownerPassword: "admin123" })).rejects.toThrow(/12/);
    await expect(bootstrapProduction(ctx.prisma, { ...input, ownerPassword: "short" })).rejects.toThrow(/12/);
  });

  it("rejects an invalid GSTIN", async () => {
    await expect(bootstrapProduction(ctx.prisma, { ...input, gstin: "NOT-A-GSTIN" })).rejects.toThrow(/GSTIN/);
  });

  it("is idempotent and keeps the existing password hash", async () => {
    const first = await bootstrapProduction(ctx.prisma, input);
    const before = await ctx.prisma.user.findUniqueOrThrow({ where: { id: first.ownerId } });
    const second = await bootstrapProduction(ctx.prisma, { ...input, ownerName: "Renamed" });
    expect(second.ownerId).toBe(first.ownerId);
    const after = await ctx.prisma.user.findUniqueOrThrow({ where: { id: first.ownerId } });
    expect(after.name).toBe("Renamed");
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(await ctx.prisma.user.count()).toBe(1);
  });

  it("keeps an existing GSTIN when a later bootstrap omits it", async () => {
    await bootstrapProduction(ctx.prisma, input);
    await bootstrapProduction(ctx.prisma, { ...input, gstin: undefined });
    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { code: input.branchCode } });
    expect(branch.settingsJson).toMatchObject({ gst_no: input.gstin });
  });
});

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { extractSqlite } from "../scripts/extract-sqlite.js";
import { importSnapshot } from "../scripts/import-postgres.js";
import { writeReport } from "../scripts/migration-report.js";
import { createTestApp } from "./helpers/test-app.js";
import { resetDb } from "./helpers/db.js";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const seedScript = path.join(repoRoot, "backend/src/seed-demo.js");

function kolkataToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function makeFixture(dir: string) {
  const fixture = path.join(dir, "ydl.sqlite");
  execFileSync("node", [seedScript], {
    env: { ...process.env, DATABASE_FILE: fixture },
    stdio: "pipe"
  });
  return fixture;
}

describe("SQLite to Postgres migration", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ydl-migration-"));

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await resetDb(ctx.prisma);
    await ctx.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it("imports every table and matches the source totals", async () => {
    const dir = fs.mkdtempSync(path.join(tempRoot, "full-"));
    const fixture = makeFixture(dir);
    await resetDb(ctx.prisma);

    const extract = extractSqlite(fixture);
    const db = new DatabaseSync(fixture, { readOnly: true });
    const sourcePaymentsTotal = Number(
      db.prepare("SELECT COALESCE(SUM(total_paise), 0) AS n FROM payments").get().n
    );
    const sourceSubscriptionsTotal = Number(
      db.prepare("SELECT COALESCE(SUM(total_amount_paise), 0) AS n FROM subscriptions").get().n
    );
    const maxSourceReceiptNumber = Math.max(
      ...db
        .prepare("SELECT receipt_no AS n FROM payments")
        .all()
        .map((row) => Number(String(row.n).split("-").pop()))
    );
    db.close();

    const outDir = path.join(dir, "out");
    const report = await importSnapshot(ctx.prisma, extract, {
      sourceUploadsDir: path.join(dir, "uploads"),
      targetUploadsDir: path.join(dir, "target-uploads"),
      asOfDate: kolkataToday(),
      source: fixture
    });
    writeReport(report, outDir);

    expect(report.errors).toEqual([]);
    expect(report.skipped).toEqual(["sessions"]);
    expect(report.tables.find((table) => table.name === "clients")).toMatchObject({
      source: 70,
      target: 70
    });
    expect(report.tables.find((table) => table.name === "subscriptions")).toMatchObject({
      source: 60,
      target: 60
    });
    expect(report.tables.find((table) => table.name === "payments")).toMatchObject({
      source: 60,
      target: 60
    });
    expect(report.tables.find((table) => table.name === "attendance")).toMatchObject({
      source: 668,
      target: 668
    });
    expect(report.financials.paymentsTotalPaise).toBe(sourcePaymentsTotal);
    expect(report.financials.subscriptionsTotalPaise).toBe(sourceSubscriptionsTotal);
    expect(report.duplicates.receiptNos).toEqual([]);
    expect(report.duplicates.invoiceNos).toEqual([]);
    expect(report.activeStatus.changed).toBeGreaterThan(0);
    expect(report.activeStatus.rows[0]).toMatchObject({
      code: expect.stringMatching(/^YDL-/),
      from: "active",
      to: "inactive"
    });
    expect(report.activeStatus.rows[0].name).toBeTruthy();
    expect(report.permissions.find((row) => row.role === "owner")).toMatchObject({
      email: "admin@ydl.local",
      mapped: ["*"]
    });
    const reportMarkdown = fs.readFileSync(path.join(outDir, "migration-report.md"), "utf8");
    expect(reportMarkdown).toContain("| Client | Code | Name | From | To |");
    expect(reportMarkdown).toContain("| User | Email | Role | Legacy | Mapped |");
    expect(report.numbering.nextReceipt).toBe(
      `RCPT-${String(maxSourceReceiptNumber + 1).padStart(6, "0")}`
    );
    expect(fs.existsSync(path.join(outDir, "migration-report.json"))).toBe(true);
    expect(fs.existsSync(path.join(outDir, "migration-report.md"))).toBe(true);

    const maxClientId = Math.max(
      ...(extract.tables.clients as Array<{ id: unknown }>).map((row) => Number(row.id))
    );
    const created = await ctx.prisma.client.create({
      data: { branchId: 1, code: "SEQ-TEST", firstName: "Sequence", phone: "9000000000" }
    });
    expect(created.id).toBeGreaterThan(maxClientId);
  }, 120_000);

  it("copies uploads and reports missing files", async () => {
    const dir = fs.mkdtempSync(path.join(tempRoot, "files-"));
    const fixture = makeFixture(dir);
    const sourceUploadsDir = path.join(dir, "uploads");
    const targetUploadsDir = path.join(dir, "target-uploads");

    const db = new DatabaseSync(fixture);
    const scanId = Number(
      db
        .prepare(
          "INSERT INTO documents (client_id, name, path) VALUES (1, 'Scan', '/static/uploads/scan.pdf')"
        )
        .run().lastInsertRowid
    );
    db.prepare(
      "INSERT INTO documents (client_id, name, path) VALUES (1, 'Missing', '/static/uploads/missing.pdf')"
    ).run();
    db.close();
    fs.mkdirSync(sourceUploadsDir, { recursive: true });
    fs.writeFileSync(path.join(sourceUploadsDir, "scan.pdf"), "pdf");

    await resetDb(ctx.prisma);
    const report = await importSnapshot(ctx.prisma, extractSqlite(fixture), {
      sourceUploadsDir,
      targetUploadsDir,
      asOfDate: kolkataToday(),
      source: fixture
    });

    expect(report.errors).toEqual([]);
    expect(report.files.copied).toBe(1);
    expect(report.files.missing).toEqual(["/static/uploads/missing.pdf"]);
    expect(
      fs.readFileSync(
        path.join(targetUploadsDir, "documents", String(scanId), "scan.pdf"),
        "utf8"
      )
    ).toBe("pdf");
    expect(await ctx.prisma.document.findUnique({ where: { id: scanId } })).toMatchObject({
      storageKey: `documents/${scanId}/scan.pdf`
    });
    expect(await ctx.prisma.document.findFirst({ where: { name: "Missing" } })).toMatchObject({
      storageKey: null
    });
  }, 120_000);
});

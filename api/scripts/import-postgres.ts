import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import type { ExtractResult } from "./extract-sqlite.js";
import { emptyToNull, storageKey, toBool, toDate, toJson, toTimestamp } from "./transform.js";

export type MigrationReport = {
  source: string;
  startedAt: string;
  finishedAt: string;
  tables: Array<{ name: string; source: number; target: number; missing: number; extra: number }>;
  skipped: string[];
  financials: { paymentsTotalPaise: number; subscriptionsTotalPaise: number; balancesTotalPaise: number };
  duplicates: { receiptNos: string[]; invoiceNos: string[] };
  activeStatus: {
    changed: number;
    rows: Array<{ clientId: number; code: string; name: string; from: string; to: string }>;
  };
  files: { copied: number; missing: string[] };
  permissions: Array<{
    userId: number;
    email: string;
    role: string;
    legacy: unknown;
    mapped: string[];
  }>;
  numbering: { maxReceipt: string; maxInvoice: string; nextReceipt: string; nextInvoice: string };
  errors: string[];
};

export type ImportOptions = {
  sourceUploadsDir: string;
  targetUploadsDir: string;
  asOfDate: string;
  source?: string;
};

export const IMPORT_ORDER = [
  "branches",
  "users",
  "settings",
  "services",
  "membership_plans",
  "plan_trainers",
  "clients",
  "emergency_contacts",
  "client_medical",
  "documents",
  "enquiries",
  "followups",
  "subscriptions",
  "subscription_events",
  "payments",
  "attendance",
  "staff_attendance",
  "batches",
  "batch_slots",
  "batch_members",
  "class_sessions",
  "class_bookings",
  "class_feedback",
  "session_feedback",
  "programs",
  "program_members",
  "appointments",
  "exercises",
  "workout_plans",
  "diet_plans",
  "client_workouts",
  "client_diets",
  "equipment",
  "notices",
  "rules",
  "events",
  "feedback",
  "expenses",
  "vendors",
  "payroll",
  "leave_requests",
  "targets",
  "transformation_records",
  "coupons",
  "combo_offers",
  "combo_items",
  "messages",
  "content_assets",
  "community_posts",
  "challenges",
  "challenge_teams",
  "challenge_members",
  "wallet_categories",
  "wallet_activities",
  "wallet_transactions",
  "stores",
  "products",
  "orders",
  "order_items",
  "biometric_devices",
  "sms_recharges",
  "write_offs",
  "audit_log"
] as const;

const PERMISSION_RESOURCES: Record<string, string> = {
  clients: "members",
  billing: "billing",
  attendance: "attendance",
  appointments: "appointments",
  classes: "classes",
  store: "store",
  payroll: "payroll",
  reports: "reports",
  settings: "settings"
};

type ColumnInfo = {
  column_name: string;
  data_type: string;
  is_nullable: "YES" | "NO";
};

type ForeignKey = { table_name: string; constraint_name: string; definition: string };
type Db = Pick<PrismaClient, "$executeRawUnsafe" | "$queryRawUnsafe">;

function quote(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function mapPermissions(legacy: unknown): { mapped: Record<string, true>; strings: string[] } {
  const mapped: Record<string, true> = {};
  if (!legacy || typeof legacy !== "object" || Array.isArray(legacy)) {
    return { mapped, strings: [] };
  }
  for (const [key, value] of Object.entries(legacy as Record<string, unknown>)) {
    if (key === "all" && (value === true || value === 1)) {
      mapped["*"] = true;
      continue;
    }
    const resource = PERMISSION_RESOURCES[key];
    if (!resource) continue;
    if (value === true || value === 1) mapped[`${resource}:*`] = true;
    else if (value === "assigned") mapped[`${resource}:assigned`] = true;
  }
  return { mapped, strings: Object.keys(mapped) };
}

function permissionsFrom(extract: ExtractResult): MigrationReport["permissions"] {
  const out: MigrationReport["permissions"] = [];
  for (const raw of extract.tables.users ?? []) {
    const row = raw as Record<string, unknown>;
    const legacy = toJson(row.permissions_json);
    if (!legacy || typeof legacy !== "object" || Array.isArray(legacy)) continue;
    if (Object.keys(legacy).length === 0) continue;
    out.push({
      userId: Number(row.id),
      email: String(row.email ?? ""),
      role: String(row.role ?? ""),
      legacy,
      mapped: mapPermissions(legacy).strings
    });
  }
  return out;
}

function convertValue(table: string, column: ColumnInfo, value: unknown): unknown {
  if (table === "users" && column.column_name === "permissions_json") {
    return JSON.stringify(mapPermissions(toJson(value)).mapped);
  }
  if (value === null || value === undefined) {
    return null;
  }
  if (column.data_type === "boolean") {
    if (value === "") return column.is_nullable === "YES" ? null : false;
    return toBool(value);
  }
  if (column.data_type === "date") {
    const date = toDate(value);
    return date ? date.toISOString().slice(0, 10) : null;
  }
  if (column.data_type.startsWith("timestamp")) {
    return toTimestamp(value);
  }
  if (column.data_type === "json" || column.data_type === "jsonb") {
    const parsed = toJson(value);
    return parsed === null ? null : JSON.stringify(parsed);
  }
  if (["integer", "bigint", "smallint", "numeric", "real", "double precision"].includes(column.data_type)) {
    if (value === "") return column.is_nullable === "YES" ? null : 0;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  const text = emptyToNull(value);
  return text ?? (column.is_nullable === "YES" ? null : "");
}

async function insertTable(db: Db, table: string, rows: unknown[]) {
  if (rows.length === 0) return;
  const columns = await db.$queryRawUnsafe<ColumnInfo[]>(
    `SELECT column_name, data_type, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    table
  );
  const byName = new Map(columns.map((column) => [column.column_name, column]));
  for (const raw of rows) {
    const row = raw as Record<string, unknown>;
    const names = Object.keys(row).filter((name) => byName.has(name));
    if (names.length === 0) continue;
    const values = names.map((name) => convertValue(table, byName.get(name) as ColumnInfo, row[name]));
    const sql = `INSERT INTO ${quote(table)} (${names.map(quote).join(", ")}) VALUES (${names
      .map((_, index) => `$${index + 1}`)
      .join(", ")})`;
    await db.$executeRawUnsafe(sql, ...values);
  }
}

async function assertEmpty(db: Db) {
  const tables = await db.$queryRawUnsafe<Array<{ table_name: string }>>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations'
     ORDER BY table_name`
  );
  for (const { table_name } of tables) {
    const [count] = await db.$queryRawUnsafe<Array<{ n: number }>>(
      `SELECT COUNT(*)::int AS n FROM ${quote(table_name)}`
    );
    if (count.n > 0) throw new Error(`target table ${table_name} is not empty`);
  }
}

async function foreignKeys(db: Db): Promise<ForeignKey[]> {
  return db.$queryRawUnsafe<ForeignKey[]>(
    `SELECT t.relname AS table_name, c.conname AS constraint_name, pg_get_constraintdef(c.oid) AS definition
     FROM pg_constraint c
     JOIN pg_class t ON t.oid = c.conrelid
     JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE c.contype = 'f' AND n.nspname = 'public'
     ORDER BY t.relname, c.conname`
  );
}

async function resetSequence(db: Db, table: string) {
  const rows = await db.$queryRawUnsafe<Array<{ seq: string | null }>>(
    `SELECT pg_get_serial_sequence($1, 'id') AS seq`,
    `public.${table}`
  );
  const seq = rows[0]?.seq;
  if (!seq) return;
  await db.$executeRawUnsafe(
    `SELECT setval($1::regclass, GREATEST(COALESCE(MAX(id), 0), 1), COALESCE(MAX(id), 0) > 0) FROM ${quote(table)}`,
    seq
  );
}

async function migrateFiles(db: Db, extract: ExtractResult, options: ImportOptions) {
  const sourceRoot = path.resolve(options.sourceUploadsDir);
  const targetRoot = path.resolve(options.targetUploadsDir);
  const copied = new Set<string>();
  const missing = new Set<string>();

  async function migrateValue(table: string, id: number, column: string, value: unknown) {
    if (typeof value !== "string" || value.trim() === "") return;
    if (/^https?:\/\//i.test(value)) return;
    let key: string;
    try {
      key = storageKey(table, id, value);
    } catch {
      missing.add(value);
      await db.$executeRawUnsafe(`UPDATE ${quote(table)} SET ${quote(column)} = NULL WHERE id = $1`, id);
      return;
    }
    const source = path.join(sourceRoot, path.basename(value));
    if (!fs.existsSync(source)) {
      missing.add(value);
      await db.$executeRawUnsafe(`UPDATE ${quote(table)} SET ${quote(column)} = NULL WHERE id = $1`, id);
      return;
    }
    const destination = path.join(targetRoot, key);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
    copied.add(destination);
    await db.$executeRawUnsafe(
      `UPDATE ${quote(table)} SET ${quote(column)} = $1 WHERE id = $2`,
      key,
      id
    );
  }

  for (const raw of extract.tables.documents ?? []) {
    const row = raw as Record<string, unknown>;
    await migrateValue("documents", Number(row.id), "storage_key", row.path);
  }
  for (const { table, column } of [
    { table: "clients", column: "photo" },
    { table: "branches", column: "logo" },
    { table: "content_assets", column: "image" }
  ]) {
    for (const raw of extract.tables[table] ?? []) {
      const row = raw as Record<string, unknown>;
      await migrateValue(table, Number(row.id), column, row[column]);
    }
  }

  return { copied: copied.size, missing: [...missing].sort() };
}

async function deriveActiveStatus(db: Db, asOfDate: string) {
  const rows = await db.$queryRawUnsafe<
    Array<{
      id: number;
      code: string;
      first_name: string;
      last_name: string | null;
      status: string;
      current: boolean;
    }>
  >(
    `SELECT c.id, c.code, c.first_name, c.last_name, c.status,
       EXISTS (
         SELECT 1 FROM subscriptions s
         WHERE s.client_id = c.id AND s.status = 'active'
           AND s.start_date <= $1::date AND s.end_date >= $1::date
       ) AS current
     FROM clients c ORDER BY c.id`,
    asOfDate
  );
  const changes: MigrationReport["activeStatus"]["rows"] = [];
  for (const row of rows) {
    const derived = row.current ? "active" : row.status === "active" ? "inactive" : row.status;
    if (derived === row.status) continue;
    await db.$executeRawUnsafe(`UPDATE clients SET status = $1 WHERE id = $2`, derived, row.id);
    changes.push({
      clientId: row.id,
      code: row.code,
      name: [row.first_name, row.last_name].filter(Boolean).join(" "),
      from: row.status,
      to: derived
    });
  }
  return { changed: changes.length, rows: changes };
}

async function financials(db: Db): Promise<MigrationReport["financials"]> {
  const [payments] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(
    `SELECT COALESCE(SUM(total_paise), 0) AS n FROM payments`
  );
  const [subscriptions] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(
    `SELECT COALESCE(SUM(total_amount_paise), 0) AS n FROM subscriptions`
  );
  const [balances] = await db.$queryRawUnsafe<Array<{ n: bigint }>>(
    `SELECT COALESCE(SUM(GREATEST(0, s.total_amount_paise - COALESCE(p.paid, 0))), 0) AS n
     FROM subscriptions s
     LEFT JOIN (
       SELECT subscription_id, SUM(amount_paise) AS paid
       FROM payments WHERE status <> 'cancelled' GROUP BY subscription_id
     ) p ON p.subscription_id = s.id`
  );
  return {
    paymentsTotalPaise: Number(payments.n),
    subscriptionsTotalPaise: Number(subscriptions.n),
    balancesTotalPaise: Number(balances.n)
  };
}

async function duplicates(db: Db): Promise<MigrationReport["duplicates"]> {
  const receiptNos = await db.$queryRawUnsafe<Array<{ value: string }>>(
    `SELECT receipt_no AS value FROM payments GROUP BY receipt_no HAVING COUNT(*) > 1 ORDER BY receipt_no`
  );
  const invoiceNos = await db.$queryRawUnsafe<Array<{ value: string }>>(
    `SELECT invoice_no AS value FROM payments WHERE invoice_no IS NOT NULL
     GROUP BY invoice_no HAVING COUNT(*) > 1 ORDER BY invoice_no`
  );
  return {
    receiptNos: receiptNos.map((row) => row.value),
    invoiceNos: invoiceNos.map((row) => row.value)
  };
}

function maxSuffix(values: string[]): { max: number; value: string } {
  let max = -1;
  let value = "";
  for (const candidate of values) {
    const match = /(\d+)\s*$/.exec(candidate);
    if (!match) continue;
    const number = Number(match[1]);
    if (number > max) {
      max = number;
      value = candidate;
    }
  }
  return { max, value };
}

async function numbering(db: Db): Promise<MigrationReport["numbering"]> {
  const receipts = await db.$queryRawUnsafe<Array<{ value: string }>>(
    `SELECT receipt_no AS value FROM payments`
  );
  const invoices = await db.$queryRawUnsafe<Array<{ value: string }>>(
    `SELECT invoice_no AS value FROM payments WHERE invoice_no IS NOT NULL`
  );
  const settings = await db.$queryRawUnsafe<Array<{ key: string; value: string }>>(
    `SELECT key, value FROM settings WHERE key IN ('receipt_prefix', 'invoice_prefix')`
  );
  const prefix = new Map(settings.map((setting) => [setting.key, setting.value]));
  const receipt = maxSuffix(receipts.map((row) => row.value));
  const invoice = maxSuffix(invoices.map((row) => row.value));
  return {
    maxReceipt: receipt.value,
    maxInvoice: invoice.value,
    nextReceipt: `${prefix.get("receipt_prefix") || "RCPT"}-${String(receipt.max + 1).padStart(6, "0")}`,
    nextInvoice: `${prefix.get("invoice_prefix") || "INV"}-${String(invoice.max + 1).padStart(6, "0")}`
  };
}

async function targetCounts(db: Db, extract: ExtractResult): Promise<MigrationReport["tables"]> {
  const names = [...IMPORT_ORDER, "sessions"];
  const tables: MigrationReport["tables"] = [];
  for (const name of names) {
    const source = extract.tables[name]?.length ?? 0;
    const skipped = name === "sessions";
    const target = skipped
      ? 0
      : (
          await db.$queryRawUnsafe<Array<{ n: number }>>(`SELECT COUNT(*)::int AS n FROM ${quote(name)}`)
        )[0].n;
    tables.push({
      name,
      source,
      target,
      missing: skipped ? 0 : Math.max(0, source - target),
      extra: skipped ? 0 : Math.max(0, target - source)
    });
  }
  return tables;
}

export async function importSnapshot(
  prisma: PrismaClient,
  extract: ExtractResult,
  options: ImportOptions
): Promise<MigrationReport> {
  const report: MigrationReport = {
    source: options.source ?? "sqlite",
    startedAt: new Date().toISOString(),
    finishedAt: "",
    tables: [],
    skipped: ["sessions"],
    financials: { paymentsTotalPaise: 0, subscriptionsTotalPaise: 0, balancesTotalPaise: 0 },
    duplicates: { receiptNos: [], invoiceNos: [] },
    activeStatus: { changed: 0, rows: [] },
    files: { copied: 0, missing: [] },
    permissions: permissionsFrom(extract),
    numbering: { maxReceipt: "", maxInvoice: "", nextReceipt: "", nextInvoice: "" },
    errors: []
  };

  const known = new Set<string>([...IMPORT_ORDER, "sessions"]);
  for (const name of Object.keys(extract.tables)) {
    if (!known.has(name)) report.errors.push(`source table ${name} has no importer`);
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        await assertEmpty(tx);
        const fks = await foreignKeys(tx);
        for (const fk of fks) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE ${quote(fk.table_name)} DROP CONSTRAINT ${quote(fk.constraint_name)}`
          );
        }

        for (const table of IMPORT_ORDER) {
          try {
            await insertTable(tx, table, extract.tables[table] ?? []);
          } catch (error) {
            throw new Error(`${table}: ${errorMessage(error)}`);
          }
        }

        await tx.$executeRawUnsafe(
          `INSERT INTO user_branches (user_id, branch_id)
           SELECT u.id, u.branch_id FROM users u WHERE u.branch_id IS NOT NULL
           UNION
           SELECT u.id, b.id FROM users u CROSS JOIN branches b
           WHERE u.branch_id IS NOT NULL AND u.role = 'owner'
           ON CONFLICT (user_id, branch_id) DO NOTHING`
        );

        const files = await migrateFiles(tx, extract, options);
        const activeStatus = await deriveActiveStatus(tx, options.asOfDate);

        for (const table of [...IMPORT_ORDER, "user_branches", "sessions"]) {
          await resetSequence(tx, table);
        }
        for (const fk of fks) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE ${quote(fk.table_name)} ADD CONSTRAINT ${quote(fk.constraint_name)} ${fk.definition}`
          );
        }

        return { files, activeStatus };
      },
      { timeout: 600_000 }
    );
    report.files = result.files;
    report.activeStatus = result.activeStatus;
  } catch (error) {
    report.errors.push(errorMessage(error));
  }

  try {
    report.tables = await targetCounts(prisma, extract);
    report.financials = await financials(prisma);
    report.duplicates = await duplicates(prisma);
    report.numbering = await numbering(prisma);
  } catch (error) {
    report.errors.push(errorMessage(error));
  }

  report.finishedAt = new Date().toISOString();
  return report;
}

function requiredArg(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`missing --${name}`);
  return process.argv[index + 1];
}

async function main() {
  const source = requiredArg("source");
  const uploads = requiredArg("uploads");
  const targetUploads = requiredArg("target-uploads");
  const asOf = requiredArg("as-of");
  const out = requiredArg("out");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw new Error(`--as-of must be YYYY-MM-DD, got ${asOf}`);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const { extractSqlite } = await import("./extract-sqlite.js");
  const { writeReport } = await import("./migration-report.js");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const report = await importSnapshot(prisma, extractSqlite(source), {
      sourceUploadsDir: uploads,
      targetUploadsDir: targetUploads,
      asOfDate: asOf,
      source
    });
    writeReport(report, out);
    if (report.errors.length > 0) {
      console.error(`migration failed: ${report.errors.join("; ")}`);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

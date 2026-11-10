import { toCsv } from "../common/csv.js";
import { addDays, isoDate, todayISO } from "../common/dates.js";
import type { PrismaService } from "../db/prisma.service.js";
import type {
  ReportColumn,
  ReportContext,
  ReportDefinition,
  ReportRow,
  ReportSummary
} from "./report.types.js";

function isDecimalLike(value: unknown): value is { toNumber(): number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "toNumber" in value &&
    typeof (value as { toNumber?: unknown }).toNumber === "function"
  );
}

export function resolveReportRange(
  def: ReportDefinition,
  query: { from?: string; to?: string },
  today = todayISO()
): { from: string; to: string } {
  if (def.range === "future") {
    return {
      from: query.from || today,
      to: query.to || addDays(today, def.span || 30)
    };
  }
  if (def.range === "all") {
    return {
      from: query.from || addDays(today, -730),
      to: query.to || addDays(today, 180)
    };
  }
  return {
    from: query.from || addDays(today, -29),
    to: query.to || today
  };
}

export function searchPattern(q?: string): string | null {
  const text = String(q ?? "").trim();
  if (!text) return null;
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function normalizeRows(def: ReportDefinition, rows: ReportRow[]): ReportRow[] {
  const dateKeys = new Set(
    def.columns.filter((column) => column.type === "date").map((column) => column.key)
  );
  return rows.map((row) => {
    const normalized: ReportRow = {};
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === "bigint") normalized[key] = Number(value);
      else if (isDecimalLike(value)) normalized[key] = Number(value.toNumber());
      else if (value instanceof Date) {
        normalized[key] = dateKeys.has(key) ? isoDate(value) : value.toISOString();
      } else normalized[key] = value;
    }
    return normalized;
  });
}

function projectRow(columns: ReportColumn[], row: ReportRow): ReportRow {
  const projected: ReportRow = {};
  for (const column of columns) {
    if (column.value) projected[column.key] = column.value(row);
    else if (column.type === "client") {
      projected[column.key] = [row.first_name, row.last_name].filter(Boolean).join(" ");
    } else projected[column.key] = row[column.key] ?? null;
  }
  return projected;
}

export async function runDefinition(
  prisma: PrismaService,
  def: ReportDefinition,
  ctx: ReportContext
): Promise<{ rows: ReportRow[]; summary: ReportSummary[] }> {
  const raw = await prisma.$queryRaw<ReportRow[]>(def.build(ctx));
  const normalized = normalizeRows(def, raw);
  const summary = def.summary(normalized);
  return { rows: normalized.map((row) => projectRow(def.columns, row)), summary };
}

export function csvForReport(def: ReportDefinition, rows: ReportRow[]): string {
  return toCsv(def.columns, rows);
}

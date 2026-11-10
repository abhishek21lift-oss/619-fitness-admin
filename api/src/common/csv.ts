import type { ReportColumnType, ReportRow } from "../reports/report.types.js";

export type CsvColumn = {
  key: string;
  label: string;
  type?: ReportColumnType;
  value?: (row: ReportRow) => unknown;
};

export function csvDate(iso: string): string {
  const [year, month, day] = String(iso).slice(0, 10).split("-");
  return `${day}-${month}-${year}`;
}

export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function cellFor(column: CsvColumn, row: ReportRow): string {
  const raw = typeof column.value === "function" ? column.value(row) : row[column.key];
  if (raw == null) return "";
  if (column.type === "money") return (Number(raw) / 100).toFixed(2);
  if (column.type === "percent") return `${raw}%`;
  if (column.type === "date") return csvDate(String(raw));
  return String(raw);
}

export function toCsv(columns: CsvColumn[], rows: ReportRow[]): string {
  const header = columns.map((column) => csvCell(column.label)).join(",");
  const body = rows.map((row) =>
    columns.map((column) => csvCell(cellFor(column, row))).join(",")
  );
  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}

import type { Prisma } from "../generated/prisma/client.js";

export type ReportColumnType =
  | "text"
  | "date"
  | "datetime"
  | "money"
  | "number"
  | "percent"
  | "badge"
  | "client";

export type ReportRow = Record<string, unknown>;

export type ReportColumn = {
  key: string;
  label: string;
  type?: ReportColumnType;
  value?: (row: ReportRow) => string | number | null;
};

export type ReportSummary = { label: string; value: string | number; type?: "money" };

export type ReportContext = { branchId: number; from: string; to: string; like: string | null };

export type ReportDefinition = {
  slug: string;
  title: string;
  description: string;
  group: "registers" | "analysis";
  range?: "future" | "all";
  span?: number;
  searchable?: boolean;
  crossBranch?: boolean;
  build(ctx: ReportContext): Prisma.Sql;
  columns: ReportColumn[];
  summary(rows: ReportRow[]): ReportSummary[];
};

export type ReportListItem = Pick<ReportDefinition, "slug" | "title" | "description" | "searchable">;

export type ReportResponse = {
  slug: string;
  title: string;
  description: string;
  from: string;
  to: string;
  searchable: boolean;
  columns: ReportColumn[];
  rows: ReportRow[];
  summary: ReportSummary[];
};

import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { PrismaService } from "../db/prisma.service.js";
import { ANALYSIS } from "./analysis.js";
import { REGISTERS } from "./registers.js";
import {
  csvForReport,
  resolveReportRange,
  runDefinition,
  searchPattern
} from "./reports.engine.js";
import type { ReportQuery } from "./reports.schemas.js";
import type {
  ReportDefinition,
  ReportListItem,
  ReportResponse
} from "./report.types.js";

function listItem(def: ReportDefinition): ReportListItem {
  return {
    slug: def.slug,
    title: def.title,
    description: def.description,
    searchable: Boolean(def.searchable)
  };
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  list(): { registers: ReportListItem[]; analysis: ReportListItem[] } {
    return {
      registers: REGISTERS.map(listItem),
      analysis: ANALYSIS.map(listItem)
    };
  }

  private definition(slug: string): ReportDefinition {
    const def = [...REGISTERS, ...ANALYSIS].find((item) => item.slug === slug);
    if (!def) throw new ApiError(404, "NOT_FOUND", "Report not found.");
    return def;
  }

  private branchId(user: SessionUser, def: ReportDefinition): number {
    return def.crossBranch ? (user.branchId ?? 0) : resolveBranchId(user);
  }

  private async execute(user: SessionUser, def: ReportDefinition, query: ReportQuery) {
    const branchId = this.branchId(user, def);
    const { from, to } = resolveReportRange(def, query);
    const ctx = {
      branchId,
      from,
      to,
      like: def.searchable ? searchPattern(query.q) : null
    };
    return { from, to, ...(await runDefinition(this.prisma, def, ctx)) };
  }

  async run(user: SessionUser, slug: string, query: ReportQuery): Promise<ReportResponse> {
    const def = this.definition(slug);
    const { from, to, rows, summary } = await this.execute(user, def, query);
    return {
      slug: def.slug,
      title: def.title,
      description: def.description,
      from,
      to,
      searchable: Boolean(def.searchable),
      columns: def.columns.map(({ key, label, type }) => ({
        key,
        label,
        ...(type ? { type } : {})
      })),
      rows,
      summary
    };
  }

  async csv(
    user: SessionUser,
    slug: string,
    query: ReportQuery
  ): Promise<{ filename: string; body: string }> {
    const def = this.definition(slug);
    const { rows } = await this.execute(user, def, query);
    return { filename: `${def.slug}.csv`, body: csvForReport(def, rows) };
  }
}

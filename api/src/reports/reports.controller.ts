import { Controller, Get, Param, Query, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import type { SessionRequest } from "../auth/auth.types.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { reportQuerySchema, type ReportQuery } from "./reports.schemas.js";
import { ReportsService } from "./reports.service.js";

@Controller("reports")
@UseGuards(SessionGuard, PermissionGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @RequirePermission("reports:read")
  list() {
    return this.reports.list();
  }

  @Get(":slug/csv")
  @RequirePermission("reports:read")
  async csv(
    @Req() req: SessionRequest,
    @Param("slug") slug: string,
    @Query(new ZodValidationPipe(reportQuerySchema)) query: ReportQuery,
    @Res({ passthrough: true }) res: Response
  ) {
    const { filename, body } = await this.reports.csv(req.user!, slug, query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return body;
  }

  @Get(":slug")
  @RequirePermission("reports:read")
  detail(
    @Req() req: SessionRequest,
    @Param("slug") slug: string,
    @Query(new ZodValidationPipe(reportQuerySchema)) query: ReportQuery
  ) {
    return this.reports.run(req.user!, slug, query);
  }
}

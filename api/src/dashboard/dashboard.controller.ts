import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import type { SessionRequest } from "../auth/auth.types.js";
import { PermissionGuard } from "../auth/permission.guard.js";
import { RequirePermission } from "../auth/require-permission.decorator.js";
import { SessionGuard } from "../auth/session.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { DashboardService, type DashboardQuery } from "./dashboard.service.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const dashboardQuerySchema = z
  .object({
    range: z.enum(["today", "7", "30", "90", "month", "custom"]).optional().default("today"),
    from: dateSchema.optional(),
    to: dateSchema.optional()
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.range !== "custom") return;
    if (!query.from) {
      ctx.addIssue({ code: "custom", message: "from is required for a custom range", path: ["from"] });
    }
    if (!query.to) {
      ctx.addIssue({ code: "custom", message: "to is required for a custom range", path: ["to"] });
    }
    if (query.from && query.to && query.from > query.to) {
      ctx.addIssue({ code: "custom", message: "from must be on or before to", path: ["from"] });
    }
  });

@Controller("dashboard")
@UseGuards(SessionGuard, PermissionGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @RequirePermission("billing:read")
  page(
    @Req() req: SessionRequest,
    @Query(new ZodValidationPipe(dashboardQuerySchema)) query: DashboardQuery
  ) {
    return this.dashboard.getPage(req.user!, query);
  }
}

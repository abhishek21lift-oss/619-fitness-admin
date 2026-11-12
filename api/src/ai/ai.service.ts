import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { addDays, dateOnly, daysBetween, isoDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { AiTodayResponse } from "./ai.types.js";

export function requireRole(user: SessionUser, roles: string[]) {
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
  }
}

function nameOf(client: { firstName: string; lastName: string | null }) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}

  async today(user: SessionUser): Promise<AiTodayResponse> {
    requireRole(user, ["owner", "manager", "front_desk"]);
    const branchId = resolveBranchId(user);
    const date = todayISO();

    const setting = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "expiring_days" } }
    });
    const expiringDays = Number(setting?.value ?? 7);
    const endLimit = addDays(date, expiringDays);

    const subscriptions = await this.prisma.subscription.findMany({
      where: { branchId, status: "active", startDate: { lte: dateOnly(date) } },
      include: {
        client: { select: { id: true, firstName: true, lastName: true } },
        plan: { select: { name: true } }
      },
      orderBy: { id: "desc" }
    });

    const latest = new Map<number, (typeof subscriptions)[number]>();
    for (const row of subscriptions) {
      if (!latest.has(row.clientId)) latest.set(row.clientId, row);
    }

    const expiring = [...latest.values()]
      .filter((row) => {
        const end = isoDate(row.endDate);
        return end >= date && end <= endLimit;
      })
      .sort((a, b) => a.endDate.getTime() - b.endDate.getTime() || a.clientId - b.clientId);

    const insight = await this.prisma.aiInsight.findUnique({
      where: { branchId_kind_forDate: { branchId, kind: "briefing", forDate: dateOnly(date) } }
    });
    const payload = insight?.payload as { text?: unknown; generated_at?: unknown } | null;
    const briefing =
      typeof payload?.text === "string" && typeof payload?.generated_at === "string"
        ? { text: payload.text, generated_at: payload.generated_at }
        : null;

    return {
      date,
      counts: {
        expiring: expiring.length,
        overdue_balance: 0,
        followups_due: 0,
        unanswered_enquiries: 0,
        inactive_members: 0
      },
      buckets: {
        expiring: expiring.slice(0, 8).map((row) => ({
          client_id: row.clientId,
          name: nameOf(row.client),
          plan_name: row.plan.name,
          end_date: isoDate(row.endDate),
          days_left: daysBetween(date, isoDate(row.endDate))
        })),
        overdue_balance: [],
        followups_due: [],
        unanswered_enquiries: [],
        inactive_members: []
      },
      tasks: [],
      briefing
    };
  }
}

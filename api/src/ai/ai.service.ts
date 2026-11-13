import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import {
  addDays,
  dateOnly,
  daysBetween,
  isoDate,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { subscriptionInclude } from "../members/members.serializer.js";
import type { AiTodayResponse } from "./ai.types.js";

const aiSubscriptionInclude = {
  ...subscriptionInclude,
  client: { select: { id: true, firstName: true, lastName: true } },
  payments: { select: { id: true, amountPaise: true, status: true, nextDueDate: true } }
} satisfies Prisma.SubscriptionInclude;

type AiSubscription = Prisma.SubscriptionGetPayload<{ include: typeof aiSubscriptionInclude }>;


export function requireRole(user: SessionUser, roles: string[]) {
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
  }
}

function nameOf(client: { firstName: string; lastName: string | null }) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

function balanceOf(subscription: AiSubscription) {
  const paid = subscription.payments
    .filter((payment) => payment.status !== "cancelled")
    .reduce((sum, payment) => sum + payment.amountPaise, 0);
  const writtenOff = subscription.writeOffs.reduce((sum, row) => sum + row.amountPaise, 0);
  return Math.max(0, subscription.totalAmountPaise - paid - writtenOff);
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

    const overdueSubscriptions = await this.prisma.subscription.findMany({
      where: { branchId, status: { notIn: ["cancelled", "deleted"] } },
      include: aiSubscriptionInclude
    });
    const overdue = overdueSubscriptions
      .map((row) => {
        const latestDue = row.payments
          .filter((payment) => payment.status !== "cancelled" && payment.nextDueDate != null)
          .sort((a, b) => b.id - a.id)[0];
        return {
          row,
          balance: balanceOf(row),
          dueDate: latestDue ? isoDate(latestDue.nextDueDate!) : isoDate(row.endDate)
        };
      })
      .filter((entry) => entry.balance > 0 && entry.dueDate < date)
      .sort((a, b) => b.balance - a.balance || a.row.clientId - b.row.clientId);

    const enquiryWhere = {
      branchId,
      status: "open",
      date: { lte: dateOnly(addDays(date, -3)) },
      followups: { none: { status: { in: ["done", "closed"] } } }
    };
    const [enquiryCount, enquiries] = await Promise.all([
      this.prisma.enquiry.count({ where: enquiryWhere }),
      this.prisma.enquiry.findMany({
        where: enquiryWhere,
        include: { client: { select: { id: true, firstName: true, lastName: true } } },
        orderBy: [{ date: "asc" }, { id: "asc" }],
        take: 8
      })
    ]);

    const inactiveFrom = addDays(date, -10);
    const inactiveSubscriptions = await this.prisma.subscription.findMany({
      where: { branchId, status: "active", endDate: { gte: dateOnly(date) } },
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            attendance: {
              orderBy: { checkinAt: "desc" },
              take: 1,
              select: { checkinAt: true }
            }
          }
        },
        plan: { select: { name: true } }
      },
      orderBy: { id: "desc" }
    });
    const latestInactive = new Map<number, (typeof inactiveSubscriptions)[number]>();
    for (const row of inactiveSubscriptions) {
      if (!latestInactive.has(row.clientId)) latestInactive.set(row.clientId, row);
    }
    const inactiveWindowStart = kolkataDayStart(inactiveFrom);
    const inactive = [...latestInactive.values()]
      .filter((row) => isoDate(row.startDate) <= inactiveFrom)
      .filter((row) => {
        const last = row.client.attendance[0]?.checkinAt;
        return !last || last < inactiveWindowStart;
      })
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime() || a.clientId - b.clientId);

    const tasks = await this.prisma.staffTask.findMany({
      where: { branchId, status: "open" },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
      take: 8
    });

    const followupWhere = {
      branchId,
      status: "open",
      dueDate: { lte: dateOnly(date) }
    };
    const [followupCount, followups] = await Promise.all([
      this.prisma.followup.count({ where: followupWhere }),
      this.prisma.followup.findMany({
        where: followupWhere,
        include: { client: { select: { id: true, firstName: true, lastName: true } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
        take: 8
      })
    ]);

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
        overdue_balance: overdue.length,
        followups_due: followupCount,
        unanswered_enquiries: enquiryCount,
        inactive_members: inactive.length
      },
      buckets: {
        expiring: expiring.slice(0, 8).map((row) => ({
          client_id: row.clientId,
          name: nameOf(row.client),
          plan_name: row.plan.name,
          end_date: isoDate(row.endDate),
          days_left: daysBetween(date, isoDate(row.endDate))
        })),
        overdue_balance: overdue.slice(0, 8).map(({ row, balance, dueDate }) => ({
          client_id: row.clientId,
          name: nameOf(row.client),
          plan_name: row.plan.name,
          balance_paise: balance,
          due_date: dueDate
        })),
        followups_due: followups.map((row) => ({
          followup_id: row.id,
          client_id: row.clientId,
          name: nameOf(row.client),
          due_date: isoDate(row.dueDate),
          type: row.type
        })),
        unanswered_enquiries: enquiries.map((row) => ({
          enquiry_id: row.id,
          client_id: row.clientId,
          name: nameOf(row.client),
          date: isoDate(row.date)
        })),
        inactive_members: inactive.slice(0, 8).map((row) => ({
          client_id: row.clientId,
          name: nameOf(row.client),
          plan_name: row.plan.name,
          start_date: isoDate(row.startDate),
          last_attendance: row.client.attendance[0]
            ? todayISO(row.client.attendance[0].checkinAt)
            : null
        }))
      },
      tasks: tasks.map((row) => ({
        id: row.id,
        title: row.title,
        kind: row.kind,
        due_date: row.dueDate ? isoDate(row.dueDate) : null
      })),
      briefing
    };
  }
}

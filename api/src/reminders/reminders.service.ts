import { Injectable, Logger } from "@nestjs/common";
import { BillingSettingsService } from "../billing/billing-settings.service.js";
import { writeAudit } from "../common/audit.js";
import { addDays, isoDate, todayISO } from "../common/dates.js";
import { upsertStaffTask } from "../common/staff-tasks.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { RealtimeGateway } from "../realtime/realtime.gateway.js";
import { serializeSubscription, subscriptionInclude } from "../members/members.serializer.js";

const reminderInclude = {
  ...subscriptionInclude,
  renewals: {
    where: { status: { notIn: ["cancelled", "deleted"] } },
    select: { id: true }
  }
} satisfies Prisma.SubscriptionInclude;

export type ReminderRunResult = { renewal: number; balance: number; closed: number };

function rupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(paise / 100);
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: BillingSettingsService,
    private readonly realtime: RealtimeGateway
  ) {}

  async runForBranch(branchId: number): Promise<ReminderRunResult> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, timezone: true }
    });
    if (!branch) return { renewal: 0, balance: 0, closed: 0 };

    const today = todayISO(new Date(), branch.timezone);
    const expiringDays = Math.max(0, (await this.settings.read(branchId)).expiring_days);
    const endLimit = addDays(today, expiringDays);
    const rows = await this.prisma.subscription.findMany({
      where: {
        branchId,
        status: { notIn: ["cancelled", "deleted"] },
        client: { status: { not: "deleted" } }
      },
      include: reminderInclude
    });

    const renewals = rows.filter(
      (row) =>
        row.status === "active" &&
        !row.plan.isOneTime &&
        isoDate(row.startDate) <= today &&
        isoDate(row.endDate) >= today &&
        isoDate(row.endDate) <= endLimit &&
        row.renewals.length === 0
    );
    const balances = rows
      .map((row) => ({ row, balance: serializeSubscription(row).balance_paise }))
      .filter((entry) => entry.balance > 0);
    const renewalIds = new Set(renewals.map((row) => row.id));
    const balanceIds = new Set(balances.map((entry) => entry.row.id));

    const result = await this.prisma.$transaction(async (tx) => {
      const open = await tx.staffTask.findMany({
        where: {
          branchId,
          kind: { in: ["renewal_due", "balance_due"] },
          status: "open"
        }
      });
      let closed = 0;
      for (const task of open) {
        const meta =
          task.metadata && typeof task.metadata === "object" && !Array.isArray(task.metadata)
            ? task.metadata
            : null;
        const subscriptionId =
          typeof meta?.subscriptionId === "number" ? meta.subscriptionId : null;
        if (subscriptionId == null) continue;
        const due = task.kind === "renewal_due" ? renewalIds : balanceIds;
        if (due.has(subscriptionId)) continue;
        await tx.staffTask.update({ where: { id: task.id }, data: { status: "done" } });
        closed += 1;
      }

      let renewal = 0;
      for (const row of renewals) {
        const endDate = isoDate(row.endDate);
        const name = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ");
        const saved = await upsertStaffTask(tx, {
          branchId,
          clientId: row.clientId,
          kind: "renewal_due",
          title: `Renewal due: ${name} (${endDate})`,
          body: `Hi ${row.client.firstName}, your ${row.plan.name} membership ends on ${endDate}. Reply to renew.`,
          dueDate: endDate,
          metadata: { subscriptionId: row.id, clientId: row.clientId, endDate },
          dedupePath: ["subscriptionId"],
          dedupeValue: row.id
        });
        if (saved.created) renewal += 1;
      }

      let balance = 0;
      for (const entry of balances) {
        const row = entry.row;
        const name = [row.client.firstName, row.client.lastName].filter(Boolean).join(" ");
        const amount = rupees(entry.balance);
        const saved = await upsertStaffTask(tx, {
          branchId,
          clientId: row.clientId,
          kind: "balance_due",
          title: `Balance due: ${name} (₹${amount})`,
          body: `Hi ${row.client.firstName}, ₹${amount} is pending on your ${row.plan.name} membership. Reply to pay.`,
          dueDate: today,
          metadata: {
            subscriptionId: row.id,
            clientId: row.clientId,
            balancePaise: entry.balance
          },
          dedupePath: ["subscriptionId"],
          dedupeValue: row.id
        });
        if (saved.created) balance += 1;
      }

      await writeAudit(tx, {
        branchId,
        userId: null,
        action: "reminders.run",
        entity: "branch",
        entityId: branchId,
        details: { renewal, balance, closed }
      });
      return { renewal, balance, closed };
    });

    this.logger.log(
      `Reminders ${branchId}: ${result.renewal} renewal, ${result.balance} balance, ${result.closed} closed`
    );
    const created = result.renewal + result.balance;
    if (created > 0) {
      this.realtime.emitToBranch(branchId, "task.created", { count: created });
    }
    return result;
  }
}

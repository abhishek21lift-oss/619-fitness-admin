import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, monthRange } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import { serializePayroll } from "./payroll.serializers.js";
import type { PayrollGenerateInput, PayrollQuery } from "./payroll.schemas.js";

function monthlyBase(paise: number, period: string | null): number {
  if (period === "week") return Math.round((paise * 52) / 12);
  if (period === "day") return paise * 30;
  // session/hour have no conversion data; treat them as monthly.
  return paise;
}

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: PayrollQuery) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.payroll.findMany({
      where: { month: query.month, user: { branchId } },
      include: { user: { select: { name: true, role: true } } },
      orderBy: { user: { name: "asc" } }
    });
    const summary = rows.reduce(
      (totals, row) => {
        totals.base_paise += row.basePaise;
        totals.incentives_paise += row.incentivesPaise;
        totals.deductions_paise += row.deductionsPaise;
        totals.net_paise += row.netPaise;
        return totals;
      },
      { base_paise: 0, incentives_paise: 0, deductions_paise: 0, net_paise: 0 }
    );
    return { month: query.month, rows: rows.map(serializePayroll), summary };
  }

  async generate(user: SessionUser, input: PayrollGenerateInput) {
    const branchId = resolveBranchId(user);
    const { from, to } = monthRange(input.month);
    const staff = await this.prisma.user.findMany({
      where: { branchId, isActive: true },
      select: { id: true, salaryPaise: true, salaryPeriod: true, deductAbsent: true }
    });
    const absences = staff.length
      ? await this.prisma.staffAttendance.groupBy({
          by: ["userId"],
          where: {
            branchId,
            status: "absent",
            date: { gte: dateOnly(from), lte: dateOnly(to) },
            userId: { in: staff.map((member) => member.id) }
          },
          _count: { _all: true }
        })
      : [];
    const absentByUser = new Map(absences.map((entry) => [entry.userId, entry._count._all]));

    await this.prisma.$transaction(async (tx) => {
      for (const member of staff) {
        const existing = await tx.payroll.findUnique({
          where: { userId_month: { userId: member.id, month: input.month } }
        });
        if (existing?.status === "paid") continue;
        const base = monthlyBase(member.salaryPaise ?? 0, member.salaryPeriod);
        const deductions = member.deductAbsent
          ? Math.round((base * (absentByUser.get(member.id) ?? 0)) / 30)
          : 0;
        const incentives = existing?.incentivesPaise ?? 0;
        const net = Math.max(0, base + incentives - deductions);
        if (existing) {
          await tx.payroll.updateMany({
            where: { id: existing.id, status: "pending" },
            data: { basePaise: base, deductionsPaise: deductions, netPaise: net }
          });
        } else {
          await tx.payroll.create({
            data: {
              userId: member.id,
              month: input.month,
              basePaise: base,
              incentivesPaise: 0,
              deductionsPaise: deductions,
              netPaise: net,
              status: "pending"
            }
          });
        }
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "payroll.generate",
        details: { month: input.month, staff: staff.length }
      });
    });

    return this.list(user, { month: input.month });
  }
}

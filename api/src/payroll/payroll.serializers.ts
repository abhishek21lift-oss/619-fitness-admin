import { isoDate } from "../common/dates.js";
import type { Payroll, User } from "../generated/prisma/client.js";

type PayrollWithUser = Payroll & { user: Pick<User, "name" | "role"> };

export function serializePayroll(row: PayrollWithUser) {
  return {
    id: row.id,
    user_id: row.userId,
    name: row.user.name,
    role: row.user.role,
    month: row.month,
    base_paise: row.basePaise,
    incentives_paise: row.incentivesPaise,
    deductions_paise: row.deductionsPaise,
    net_paise: row.netPaise,
    status: row.status,
    paid_at: row.paidAt ? isoDate(row.paidAt) : null
  };
}

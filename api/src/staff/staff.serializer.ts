import type { Prisma } from "../generated/prisma/client.js";
import { dateOnly, isoDate, todayISO } from "../common/dates.js";

export function staffInclude() {
  return {
    userBranches: { select: { branchId: true } },
    _count: {
      select: {
        clientsAsTrainer: { where: { status: { not: "deleted" } } },
        classSessions: { where: { date: { gte: dateOnly(todayISO()) } } }
      }
    }
  } satisfies Prisma.UserInclude;
}

export const leaveInclude = {
  user: { select: { name: true, role: true } }
} satisfies Prisma.LeaveRequestInclude;

export type StaffWithCounts = Prisma.UserGetPayload<{
  include: ReturnType<typeof staffInclude>;
}>;
export type LeaveWithUser = Prisma.LeaveRequestGetPayload<{ include: typeof leaveInclude }>;

export function extraPermissions(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value)
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => key);
}

export function serializeStaff(user: StaffWithCounts) {
  return {
    id: user.id,
    branch_id: user.branchId,
    branch_ids: [
      ...new Set([
        ...(user.branchId != null ? [user.branchId] : []),
        ...user.userBranches.map((link) => link.branchId)
      ])
    ].sort((a, b) => a - b),
    role: user.role,
    employee_type: user.employeeType,
    name: user.name,
    email: user.email,
    phone: user.phone,
    emergency_phone: user.emergencyPhone,
    dob: user.dob ? isoDate(user.dob) : null,
    gender: user.gender,
    designation: user.designation,
    photo: user.photo,
    experience_years: user.experienceYears,
    client_limit: user.clientLimit,
    show_in_app: user.showInApp,
    service_type: user.serviceType,
    is_active: user.isActive,
    permissions_json: user.permissionsJson,
    salary_paise: user.salaryPaise,
    salary_period: user.salaryPeriod,
    late_penalty_paise: user.latePenaltyPaise,
    deduct_absent: user.deductAbsent,
    address1: user.address1,
    address2: user.address2,
    city: user.city,
    state: user.state,
    country: user.country,
    pincode: user.pincode,
    created_at: user.createdAt.toISOString(),
    clients: user._count.clientsAsTrainer,
    upcoming_classes: user._count.classSessions
  };
}

export function serializeLeave(row: LeaveWithUser) {
  return {
    id: row.id,
    user_id: row.userId,
    from_date: isoDate(row.fromDate),
    to_date: isoDate(row.toDate),
    reason: row.reason,
    status: row.status,
    decided_by: row.decidedBy,
    created_at: row.createdAt.toISOString(),
    name: row.user.name,
    role: row.user.role
  };
}

export function serializeTarget(
  user: { id: number; name: string; role: string },
  target: { targetPaise: number; achievedPaise: number } | undefined,
  period: string
) {
  return {
    user_id: user.id,
    name: user.name,
    role: user.role,
    period,
    target_paise: target?.targetPaise ?? 0,
    achieved_paise: target?.achievedPaise ?? 0
  };
}

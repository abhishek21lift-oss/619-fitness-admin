import type { Prisma } from "../generated/prisma/client.js";
import { isoDate } from "../common/dates.js";

export const attendanceInclude = {
  client: {
    select: {
      code: true,
      firstName: true,
      lastName: true,
      phone: true,
      gender: true,
      status: true
    }
  },
  subscription: {
    select: { endDate: true, plan: { select: { name: true } } }
  },
  batch: { select: { name: true } }
} satisfies Prisma.AttendanceInclude;

export const staffAttendanceInclude = {
  user: { select: { name: true, role: true, designation: true } }
} satisfies Prisma.StaffAttendanceInclude;

export type AttendanceWithRelations = Prisma.AttendanceGetPayload<{
  include: typeof attendanceInclude;
}>;
export type StaffAttendanceWithUser = Prisma.StaffAttendanceGetPayload<{
  include: typeof staffAttendanceInclude;
}>;

export function serializeAttendance(attendance: AttendanceWithRelations) {
  return {
    id: attendance.id,
    branch_id: attendance.branchId,
    client_id: attendance.clientId,
    subscription_id: attendance.subscriptionId,
    batch_id: attendance.batchId,
    checkin_at: attendance.checkinAt.toISOString(),
    checkout_at: attendance.checkoutAt ? attendance.checkoutAt.toISOString() : null,
    source: attendance.source,
    created_by: attendance.createdBy,
    created_at: attendance.createdAt.toISOString(),
    client_code: attendance.client.code,
    first_name: attendance.client.firstName,
    last_name: attendance.client.lastName,
    phone: attendance.client.phone,
    gender: attendance.client.gender,
    client_status: attendance.client.status,
    plan_name: attendance.subscription?.plan.name ?? null,
    end_date: attendance.subscription ? isoDate(attendance.subscription.endDate) : null,
    batch_name: attendance.batch?.name ?? null
  };
}

export function serializeStaffAttendance(row: StaffAttendanceWithUser) {
  return {
    id: row.id,
    branch_id: row.branchId,
    user_id: row.userId,
    date: isoDate(row.date),
    checkin_at: row.checkinAt ? row.checkinAt.toISOString() : null,
    checkout_at: row.checkoutAt ? row.checkoutAt.toISOString() : null,
    status: row.status,
    name: row.user.name,
    role: row.user.role,
    designation: row.user.designation
  };
}

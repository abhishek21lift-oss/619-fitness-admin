import { isoDate } from "../common/dates.js";
import type { Prisma } from "../generated/prisma/client.js";

export const appointmentInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  handledByUser: { select: { name: true } }
} satisfies Prisma.AppointmentInclude;

export type AppointmentWithRelations = Prisma.AppointmentGetPayload<{
  include: typeof appointmentInclude;
}>;

export function serializeAppointment(row: AppointmentWithRelations) {
  return {
    id: row.id,
    branch_id: row.branchId,
    client_id: row.clientId,
    purpose: row.purpose,
    comments: row.comments,
    date: isoDate(row.date),
    start_time: row.startTime,
    end_time: row.endTime,
    handled_by: row.handledBy,
    room: row.room,
    status: row.status,
    notify_client: row.notifyClient,
    created_by: row.createdBy,
    created_at: row.createdAt.toISOString(),
    client_code: row.client?.code ?? null,
    first_name: row.client?.firstName ?? null,
    last_name: row.client?.lastName ?? null,
    phone: row.client?.phone ?? null,
    staff_name: row.handledByUser?.name ?? null
  };
}

import { isoDate } from "../common/dates.js";
import type { Prisma } from "../generated/prisma/client.js";
import { clientBaseInclude, serializeClient } from "../members/members.serializer.js";

export const batchInclude = {
  trainer: { select: { name: true } },
  service: { select: { name: true } },
  slots: { orderBy: { id: "asc" as const } },
  _count: { select: { members: true } }
} satisfies Prisma.BatchInclude;

export const batchMemberInclude = {
  client: { include: clientBaseInclude }
} satisfies Prisma.BatchMemberInclude;

export const sessionInclude = {
  batch: { select: { name: true, capacity: true } },
  trainer: { select: { name: true } },
  bookings: { select: { status: true } }
} satisfies Prisma.ClassSessionInclude;

export const bookingInclude = {
  client: {
    select: { code: true, firstName: true, lastName: true, phone: true, status: true }
  },
  session: {
    select: {
      date: true,
      startTime: true,
      endTime: true,
      batchId: true,
      batch: { select: { name: true } }
    }
  }
} satisfies Prisma.ClassBookingInclude;

export const sessionDetailInclude = {
  batch: { select: { name: true, capacity: true } },
  trainer: { select: { name: true } },
  bookings: {
    include: bookingInclude,
    orderBy: [{ status: "asc" as const }, { client: { firstName: "asc" as const } }]
  }
} satisfies Prisma.ClassSessionInclude;

export type BatchWithRelations = Prisma.BatchGetPayload<{ include: typeof batchInclude }>;
export type BatchMemberWithClient = Prisma.BatchMemberGetPayload<{
  include: typeof batchMemberInclude;
}>;
export type ClassSessionWithRelations = Prisma.ClassSessionGetPayload<{
  include: typeof sessionInclude;
}>;
export type ClassSessionDetail = Prisma.ClassSessionGetPayload<{
  include: typeof sessionDetailInclude;
}>;
export type BookingWithRelations = Prisma.ClassBookingGetPayload<{
  include: typeof bookingInclude;
}>;

export function serializeBatch(row: BatchWithRelations) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    info: row.info,
    capacity: row.capacity,
    room: row.room,
    trainer_id: row.trainerId,
    service_id: row.serviceId,
    start_date: row.startDate ? isoDate(row.startDate) : null,
    end_date: row.endDate ? isoDate(row.endDate) : null,
    gender: row.gender,
    image: row.image,
    active: row.active,
    created_at: row.createdAt.toISOString(),
    trainer_name: row.trainer?.name ?? null,
    service_name: row.service?.name ?? null,
    members: row._count.members,
    slots: row.slots.map((slot) => ({
      id: slot.id,
      weekday: slot.weekday,
      start_time: slot.startTime,
      end_time: slot.endTime,
      gender: slot.gender
    }))
  };
}

export function serializeBatchMember(row: BatchMemberWithClient) {
  return {
    ...serializeClient(row.client, null),
    joined_at: row.joinedAt.toISOString()
  };
}

export function serializeSession(row: ClassSessionWithRelations) {
  const counts = { booked: 0, waiting: 0, attended: 0, no_show: 0 };
  for (const booking of row.bookings) {
    if (booking.status === "booked" || booking.status === "attended") counts.booked += 1;
    if (booking.status === "waiting") counts.waiting += 1;
    if (booking.status === "attended") counts.attended += 1;
    if (booking.status === "no_show") counts.no_show += 1;
  }

  return {
    id: row.id,
    batch_id: row.batchId,
    date: isoDate(row.date),
    start_time: row.startTime,
    end_time: row.endTime,
    capacity: row.capacity,
    room: row.room,
    trainer_id: row.trainerId,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    batch_name: row.batch.name,
    batch_capacity: row.batch.capacity,
    trainer_name: row.trainer?.name ?? null,
    ...counts
  };
}

export function serializeBooking(row: BookingWithRelations) {
  return {
    id: row.id,
    session_id: row.sessionId,
    client_id: row.clientId,
    status: row.status,
    booked_at: row.bookedAt.toISOString(),
    client_code: row.client.code,
    first_name: row.client.firstName,
    last_name: row.client.lastName,
    phone: row.client.phone,
    client_status: row.client.status,
    date: isoDate(row.session.date),
    start_time: row.session.startTime,
    end_time: row.session.endTime,
    batch_name: row.session.batch.name
  };
}

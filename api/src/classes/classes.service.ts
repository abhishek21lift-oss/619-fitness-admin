import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { AttendanceService } from "../attendance/attendance.service.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import {
  addDays,
  dateOnly,
  isoDate,
  kolkataDayEnd,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { clientBaseInclude, serializeClient } from "../members/members.serializer.js";
import { RealtimeGateway } from "../realtime/realtime.gateway.js";
import {
  type BatchAttendanceQuery,
  type BatchMembersInput,
  type BookInput,
  type BookingStatus,
  type BookingStatusInput,
  type CreateBatchInput,
  type CreateSessionInput,
  type ListBatchesQuery,
  type ListSessionsQuery,
  type SessionStatusInput,
  type UpdateBatchInput
} from "./classes.schemas.js";
import {
  batchInclude,
  batchMemberInclude,
  bookingInclude,
  serializeBatch,
  serializeBatchMember,
  serializeBooking,
  serializeSession,
  sessionDetailInclude,
  sessionInclude,
  type BatchWithRelations
} from "./classes.serializer.js";

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly realtime: RealtimeGateway
  ) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private async findBatch(branchId: number, id: number): Promise<BatchWithRelations> {
    const row = await this.prisma.batch.findFirst({
      where: { id, branchId },
      include: batchInclude
    });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Batch not found.");
    return row;
  }

  private async assertTrainer(branchId: number, trainerId: number) {
    const trainer = await this.prisma.user.findFirst({
      where: { id: trainerId, branchId, isActive: true },
      select: { id: true }
    });
    if (!trainer) throw new ApiError(404, "NOT_FOUND", "Trainer not found.");
  }

  private async assertService(branchId: number, serviceId: number) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, active: true, OR: [{ branchId }, { branchId: null }] },
      select: { id: true }
    });
    if (!service) throw new ApiError(404, "NOT_FOUND", "Service not found.");
  }

  private async validateBatchRefs(
    branchId: number,
    input: { trainerId?: number | null; serviceId?: number | null }
  ) {
    if (input.trainerId) await this.assertTrainer(branchId, input.trainerId);
    if (input.serviceId) await this.assertService(branchId, input.serviceId);
  }

  async listBatches(user: SessionUser, query: ListBatchesQuery) {
    const where: Prisma.BatchWhereInput = { branchId: this.branchId(user) };
    if (query.active === "0") where.active = false;
    if (query.active === "1") where.active = true;
    const rows = await this.prisma.batch.findMany({
      where,
      include: batchInclude,
      orderBy: { name: "asc" }
    });
    return { rows: rows.map(serializeBatch) };
  }

  async getBatch(user: SessionUser, id: number) {
    return { batch: serializeBatch(await this.findBatch(this.branchId(user), id)) };
  }

  async createBatch(user: SessionUser, input: CreateBatchInput) {
    const branchId = this.branchId(user);
    await this.validateBatchRefs(branchId, input);
    const slots = input.slots ?? [];

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.batch.create({
        data: {
          branchId,
          name: input.name,
          info: text(input.info),
          capacity: input.capacity ?? 0,
          room: text(input.room),
          trainerId: input.trainerId ?? null,
          serviceId: input.serviceId ?? null,
          startDate: input.startDate ? dateOnly(input.startDate) : null,
          endDate: input.endDate ? dateOnly(input.endDate) : null,
          gender: input.gender ?? "unisex",
          slots: {
            create: slots.map((slot) => ({
              weekday: slot.weekday,
              startTime: slot.startTime,
              endTime: slot.endTime,
              gender: slot.gender ?? "unisex"
            }))
          }
        },
        include: batchInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "batch.create",
        entity: "batch",
        entityId: row.id,
        details: { name: row.name }
      });
      return row;
    });

    return { batch: serializeBatch(created) };
  }

  async updateBatch(user: SessionUser, id: number, input: UpdateBatchInput) {
    const branchId = this.branchId(user);
    const existing = await this.findBatch(branchId, id);
    await this.validateBatchRefs(branchId, input);

    const startDate =
      input.startDate !== undefined
        ? input.startDate || null
        : existing.startDate
          ? isoDate(existing.startDate)
          : null;
    const endDate =
      input.endDate !== undefined
        ? input.endDate || null
        : existing.endDate
          ? isoDate(existing.endDate)
          : null;
    if (startDate && endDate && endDate < startDate) {
      throw invalid({ endDate: "End date must be on or after the start date" });
    }

    const data: Prisma.BatchUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.info !== undefined) data.info = text(input.info);
    if (input.capacity !== undefined) data.capacity = input.capacity;
    if (input.room !== undefined) data.room = text(input.room);
    if (input.trainerId !== undefined) data.trainerId = input.trainerId;
    if (input.serviceId !== undefined) data.serviceId = input.serviceId;
    if (input.startDate !== undefined) data.startDate = startDate ? dateOnly(startDate) : null;
    if (input.endDate !== undefined) data.endDate = endDate ? dateOnly(endDate) : null;
    if (input.gender !== undefined) data.gender = input.gender;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.slots !== undefined) {
        await tx.batchSlot.deleteMany({ where: { batchId: id } });
      }
      await tx.batch.update({
        where: { id },
        data,
        include: batchInclude
      });
      if (input.slots !== undefined) {        await tx.batchSlot.createMany({
          data: input.slots.map((slot) => ({
            batchId: id,
            weekday: slot.weekday,
            startTime: slot.startTime,
            endTime: slot.endTime,
            gender: slot.gender ?? "unisex"
          }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "batch.update",
        entity: "batch",
        entityId: id,
        details: { fields: Object.keys(input) }
      });
      return tx.batch.findUniqueOrThrow({ where: { id }, include: batchInclude });
    });

    return { batch: serializeBatch(updated) };
  }

  async toggleBatch(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const existing = await this.findBatch(branchId, id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.batch.update({
        where: { id: existing.id },
        data: { active: !existing.active },
        include: batchInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "batch.toggle",
        entity: "batch",
        entityId: row.id,
        details: { active: row.active }
      });
      return row;
    });

    return { batch: serializeBatch(updated) };
  }

  async batchMembers(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const batch = await this.findBatch(branchId, id);
    const [members, available] = await Promise.all([
      this.prisma.batchMember.findMany({
        where: { batchId: id },
        include: batchMemberInclude,
        orderBy: { client: { firstName: "asc" } }
      }),
      this.prisma.client.findMany({
        where: {
          branchId,
          status: "active",
          batchMembers: { none: { batchId: id } }
        },
        include: clientBaseInclude,
        orderBy: { firstName: "asc" }
      })
    ]);

    return {
      batch: serializeBatch(batch),
      members: members.map(serializeBatchMember),
      available: available.map((row) => serializeClient(row, null))
    };
  }

  async addBatchMembers(user: SessionUser, id: number, input: BatchMembersInput) {
    const branchId = this.branchId(user);
    await this.findBatch(branchId, id);
    const clientIds = [...new Set(input.clientIds)];
    const clients = await this.prisma.client.findMany({
      where: { id: { in: clientIds }, branchId, status: { not: "deleted" } },
      select: { id: true }
    });
    if (clients.length !== clientIds.length) {
      throw new ApiError(404, "NOT_FOUND", "Member not found.");
    }

    const added = await this.prisma.$transaction(async (tx) => {
      const result = await tx.batchMember.createMany({
        data: clientIds.map((clientId) => ({ batchId: id, clientId })),
        skipDuplicates: true
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "batch.members.add",
        entity: "batch",
        entityId: id,
        details: { clientIds }
      });
      return result.count;
    });

    return { added };
  }

  async removeBatchMember(user: SessionUser, id: number, clientId: number) {
    const branchId = this.branchId(user);
    await this.findBatch(branchId, id);
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId },
      select: { id: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    await this.prisma.$transaction(async (tx) => {
      await tx.batchMember.deleteMany({ where: { batchId: id, clientId } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "batch.members.remove",
        entity: "batch",
        entityId: id,
        details: { clientId }
      });
    });

    return { removed: true };
  }

  private async findSession(branchId: number, id: number) {
    const row = await this.prisma.classSession.findFirst({
      where: { id, batch: { branchId } },
      include: sessionDetailInclude
    });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Class session not found.");
    return row;
  }

  async listSessions(user: SessionUser, query: ListSessionsQuery) {
    const branchId = this.branchId(user);
    const from = query.from ?? addDays(todayISO(), -7);
    const to = query.to ?? addDays(todayISO(), 21);
    if (from > to) throw invalid({ to: "To date must be on or after the from date" });

    const where: Prisma.ClassSessionWhereInput = {
      batch: { branchId },
      date: { gte: dateOnly(from), lte: dateOnly(to) }
    };
    if (query.batchId) where.batchId = query.batchId;
    if (query.status) where.status = query.status;

    const rows = await this.prisma.classSession.findMany({
      where,
      include: sessionInclude,
      orderBy: [{ date: "asc" }, { startTime: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeSession), from, to };
  }

  async getSession(user: SessionUser, id: number) {
    const row = await this.findSession(this.branchId(user), id);
    return {
      session: serializeSession(row),
      bookings: row.bookings.map(serializeBooking)
    };
  }

  async createSession(user: SessionUser, input: CreateSessionInput) {
    const branchId = this.branchId(user);
    const batch = await this.prisma.batch.findFirst({
      where: { id: input.batchId, branchId },
      include: { slots: { orderBy: { id: "asc" }, take: 1 } }
    });
    if (!batch) throw new ApiError(404, "NOT_FOUND", "Batch not found.");

    const slot = batch.slots[0];
    const startTime = input.startTime ?? slot?.startTime ?? "18:00";
    const endTime = input.endTime ?? slot?.endTime ?? "19:00";
    if (endTime <= startTime) {
      throw invalid({ endTime: "End time must be after the start time" });
    }
    const trainerId = input.trainerId !== undefined ? input.trainerId : batch.trainerId;
    if (trainerId) await this.assertTrainer(branchId, trainerId);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.classSession.create({
        data: {
          batchId: batch.id,
          date: dateOnly(input.date ?? todayISO()),
          startTime,
          endTime,
          capacity: input.capacity ?? batch.capacity,
          room: input.room !== undefined ? text(input.room) : batch.room,
          trainerId,
          status: "scheduled"
        },
        include: sessionInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "class_session.create",
        entity: "class_session",
        entityId: row.id,
        details: { batchId: batch.id }
      });
      return row;
    });

    return { session: serializeSession(created) };
  }

  async setSessionStatus(user: SessionUser, id: number, input: SessionStatusInput) {
    const branchId = this.branchId(user);
    const existing = await this.findSession(branchId, id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.classSession.update({
        where: { id: existing.id },
        data: { status: input.status },
        include: sessionInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "class_session.status",
        entity: "class_session",
        entityId: row.id,
        details: { status: input.status }
      });
      return row;
    });

    return { session: serializeSession(updated) };
  }

  async book(user: SessionUser, sessionId: number, input: BookInput) {
    const branchId = this.branchId(user);

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.classSession.findFirst({
        where: { id: sessionId, batch: { branchId } },
        select: { id: true, capacity: true, status: true }
      });
      if (!session) throw new ApiError(404, "NOT_FOUND", "Class session not found.");
      if (session.status === "cancelled" || session.status === "deleted") {
        throw new ApiError(400, "SESSION_NOT_AVAILABLE", "This class is not available for booking.");
      }

      const client = await tx.client.findFirst({
        where: { id: input.clientId, branchId, status: { not: "deleted" } },
        select: { id: true }
      });
      if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`class-session:${sessionId}`}))::text AS lock`;

      const existing = await tx.classBooking.findUnique({
        where: { sessionId_clientId: { sessionId, clientId: input.clientId } }
      });
      if (existing && (existing.status === "booked" || existing.status === "attended")) {
        const row = await tx.classBooking.findUniqueOrThrow({
          where: { id: existing.id },
          include: bookingInclude
        });
        return { booking: serializeBooking(row) };
      }

      const seated = await tx.classBooking.count({
        where: { sessionId, status: { in: ["booked", "attended"] } }
      });
      const status: BookingStatus =
        session.capacity === 0 || seated < session.capacity ? "booked" : "waiting";

      const saved = existing
        ? await tx.classBooking.update({
            where: { id: existing.id },
            data: { status },
            include: bookingInclude
          })
        : await tx.classBooking.create({
            data: { sessionId, clientId: input.clientId, status },
            include: bookingInclude
          });

      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "class_booking.create",
        entity: "class_booking",
        entityId: saved.id,
        details: { sessionId, clientId: input.clientId, status }
      });

      return { booking: serializeBooking(saved) };
    });
    this.realtime.emitToBranch(branchId, "class.capacity", { sessionId });
    return result;
  }

  async setBookingStatus(user: SessionUser, bookingId: number, input: BookingStatusInput) {
    const branchId = this.branchId(user);

    // shortcut: waitlist auto-promotion is manual, promote in Phase 3 when notifications exist
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.classBooking.findFirst({
        where: { id: bookingId, session: { batch: { branchId } } },
        include: { session: { select: { batchId: true } } }
      });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Booking not found.");

      const row = await tx.classBooking.update({
        where: { id: existing.id },
        data: { status: input.status },
        include: bookingInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "class_booking.status",
        entity: "class_booking",
        entityId: row.id,
        details: { sessionId: row.sessionId, status: input.status }
      });
      return row;
    });

    if (input.status === "attended") {
      try {
        await this.attendance.checkIn(user, {
          clientId: updated.clientId,
          batchId: updated.session.batchId,
          source: "class"
        });
      } catch {
        // Best-effort: a missing plan or an open visit must not fail the register.
      }
    }

    this.realtime.emitToBranch(branchId, "class.capacity", {
      sessionId: updated.sessionId
    });
    return { booking: serializeBooking(updated) };
  }

  async waitingList(user: SessionUser) {
    const rows = await this.prisma.classBooking.findMany({
      where: { status: "waiting", session: { batch: { branchId: this.branchId(user) } } },
      include: bookingInclude,
      orderBy: [
        { session: { date: "asc" } },
        { session: { startTime: "asc" } },
        { id: "asc" }
      ]
    });
    return { rows: rows.map(serializeBooking) };
  }

  async batchAttendance(user: SessionUser, query: BatchAttendanceQuery) {
    const branchId = this.branchId(user);
    const from = query.from ?? addDays(todayISO(), -29);
    const to = query.to ?? todayISO();
    if (from > to) throw invalid({ to: "To date must be on or after the from date" });

    const [batches, visits] = await Promise.all([
      this.prisma.batch.findMany({
        where: { branchId },
        include: { _count: { select: { members: true } } },
        orderBy: { name: "asc" }
      }),
      this.prisma.attendance.findMany({
        where: {
          branchId,
          batchId: { not: null },
          checkinAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
        },
        select: { batchId: true, clientId: true }
      })
    ]);

    const stats = new Map<number, { checkins: number; clients: Set<number> }>();
    for (const visit of visits) {
      if (!visit.batchId) continue;
      const entry = stats.get(visit.batchId) ?? { checkins: 0, clients: new Set<number>() };
      entry.checkins += 1;
      entry.clients.add(visit.clientId);
      stats.set(visit.batchId, entry);
    }

    const rows = batches
      .map((batch) => ({
        batch_id: batch.id,
        name: batch.name,
        members: batch._count.members,
        checkins: stats.get(batch.id)?.checkins ?? 0,
        unique_visitors: stats.get(batch.id)?.clients.size ?? 0
      }))
      .sort((a, b) => b.checkins - a.checkins || a.name.localeCompare(b.name));

    return { rows, from, to };
  }
}

import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, isoDate, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  APPOINTMENT_PURPOSES,
  APPOINTMENT_STATUSES,
  type AppointmentStatusInput,
  type CreateAppointmentInput,
  type ListAppointmentsQuery,
  type UpdateAppointmentInput
} from "./appointments.schemas.js";
import {
  appointmentInclude,
  serializeAppointment,
  type AppointmentWithRelations
} from "./appointments.serializer.js";
import { providerName } from "../messaging/delivery.js";

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private async findAppointment(branchId: number, id: number): Promise<AppointmentWithRelations> {
    const row = await this.prisma.appointment.findFirst({
      where: { id, branchId },
      include: appointmentInclude
    });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Appointment not found.");
    return row;
  }

  private async assertClient(branchId: number, clientId: number) {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId, status: { not: "deleted" } },
      select: { id: true, firstName: true, phone: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    return client;
  }

  private async assertStaff(branchId: number, userId: number) {
    const staff = await this.prisma.user.findFirst({
      where: { id: userId, branchId, isActive: true },
      select: { id: true }
    });
    if (!staff) throw new ApiError(404, "NOT_FOUND", "Staff member not found.");
  }

  private assertTimeRange(startTime: string, endTime: string) {
    if (endTime <= startTime) {
      throw invalid({ endTime: "End time must be after the start time" });
    }
  }

  async lookups(user: SessionUser) {
    const branchId = this.branchId(user);
    const [staff, clients] = await Promise.all([
      this.prisma.user.findMany({
        where: { branchId, isActive: true, role: { in: ["front_desk", "trainer"] } },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.client.findMany({
        where: { branchId, status: { not: "deleted" } },
        select: { id: true, code: true, firstName: true, lastName: true, phone: true },
        orderBy: [{ firstName: "asc" }, { id: "asc" }]
      })
    ]);

    return {
      staff,
      clients: clients.map((client) => ({
        id: client.id,
        code: client.code,
        first_name: client.firstName,
        last_name: client.lastName,
        phone: client.phone
      })),
      statuses: [...APPOINTMENT_STATUSES],
      purposes: [...APPOINTMENT_PURPOSES]
    };
  }

  async list(user: SessionUser, query: ListAppointmentsQuery) {
    const branchId = this.branchId(user);
    const from = query.from ?? todayISO();
    const to = query.to ?? todayISO();
    if (from > to) throw invalid({ to: "To date must be on or after the from date" });

    const where: Prisma.AppointmentWhereInput = {
      branchId,
      date: { gte: dateOnly(from), lte: dateOnly(to) }
    };
    if (query.status) where.status = query.status;
    if (query.purpose) where.purpose = query.purpose;
    if (query.staffId) where.handledBy = query.staffId;

    const rows = await this.prisma.appointment.findMany({
      where,
      include: appointmentInclude,
      orderBy: [{ date: "asc" }, { startTime: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeAppointment), from, to };
  }

  async create(user: SessionUser, input: CreateAppointmentInput) {
    const branchId = this.branchId(user);
    this.assertTimeRange(input.startTime, input.endTime);
    const client = await this.assertClient(branchId, input.clientId);
    if (input.handledBy) await this.assertStaff(branchId, input.handledBy);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.appointment.create({
        data: {
          branchId,
          clientId: input.clientId,
          purpose: input.purpose,
          comments: text(input.comments),
          date: dateOnly(input.date),
          startTime: input.startTime,
          endTime: input.endTime,
          handledBy: input.handledBy ?? null,
          room: text(input.room),
          status: input.status ?? "open",
          notifyClient: input.notifyClient ?? false,
          createdBy: user.id
        },
        include: appointmentInclude
      });
      if (input.notifyClient) {
        await tx.message.create({
          data: {
            branchId,
            channel: "whatsapp",
            clientId: client.id,
            recipient: client.phone,
            subject: "Appointment scheduled",
            body: `Hello ${client.firstName}, your ${input.purpose} appointment is booked for ${input.date} at ${input.startTime}.`,
            status: "queued",
            provider: providerName(),
            relatedType: "appointment",
            relatedId: row.id,
            createdBy: user.id
          }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "appointment.create",
        entity: "appointment",
        entityId: row.id,
        details: { clientId: input.clientId, date: input.date }
      });
      return row;
    });

    return { appointment: serializeAppointment(created) };
  }

  async update(user: SessionUser, id: number, input: UpdateAppointmentInput) {
    const branchId = this.branchId(user);
    const existing = await this.findAppointment(branchId, id);

    const startTime = input.startTime ?? existing.startTime;
    const endTime = input.endTime ?? existing.endTime;
    this.assertTimeRange(startTime, endTime);
    const clientId = input.clientId ?? existing.clientId;
    const client =
      input.clientId !== undefined || input.notifyClient === true
        ? clientId == null
          ? null
          : await this.assertClient(branchId, clientId)
        : null;
    if (input.handledBy) await this.assertStaff(branchId, input.handledBy);

    const data: Prisma.AppointmentUncheckedUpdateInput = {};
    if (input.clientId !== undefined) data.clientId = input.clientId;
    if (input.purpose !== undefined) data.purpose = input.purpose;
    if (input.comments !== undefined) data.comments = text(input.comments);
    if (input.date !== undefined) data.date = dateOnly(input.date);
    if (input.startTime !== undefined) data.startTime = input.startTime;
    if (input.endTime !== undefined) data.endTime = input.endTime;
    if (input.handledBy !== undefined) data.handledBy = input.handledBy;
    if (input.room !== undefined) data.room = text(input.room);
    if (input.notifyClient !== undefined) data.notifyClient = input.notifyClient;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.appointment.update({
        where: { id: existing.id },
        data,
        include: appointmentInclude
      });
      if (input.notifyClient === true && client) {
        await tx.message.create({
          data: {
            branchId,
            channel: "whatsapp",
            clientId: client.id,
            recipient: client.phone,
            subject: "Appointment scheduled",
            body: `Hello ${client.firstName}, your ${input.purpose ?? existing.purpose} appointment is booked for ${input.date ?? isoDate(existing.date)} at ${input.startTime ?? existing.startTime}.`,
            status: "queued",
            provider: providerName(),
            relatedType: "appointment",
            relatedId: row.id,
            createdBy: user.id
          }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "appointment.update",
        entity: "appointment",
        entityId: row.id,
        details: { fields: Object.keys(input) }
      });
      return row;
    });

    return { appointment: serializeAppointment(updated) };
  }

  async status(user: SessionUser, id: number, input: AppointmentStatusInput) {
    const branchId = this.branchId(user);
    const existing = await this.findAppointment(branchId, id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.appointment.update({
        where: { id: existing.id },
        data: { status: input.status },
        include: appointmentInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "appointment.status",
        entity: "appointment",
        entityId: row.id,
        details: { status: input.status }
      });
      return row;
    });

    return { appointment: serializeAppointment(updated) };
  }

  async remove(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const existing = await this.findAppointment(branchId, id);

    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "appointment.delete",
        entity: "appointment",
        entityId: existing.id,
        details: { clientId: existing.clientId, date: existing.date.toISOString().slice(0, 10) }
      });
    });

    return { deleted: true };
  }
}

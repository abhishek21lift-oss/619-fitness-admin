import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import {
  dateOnly,
  isoDate,
  kolkataDayEnd,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { clientBaseInclude, serializeClient } from "../members/members.serializer.js";
import {
  type CreateProgramInput,
  type ListProgramsQuery,
  type ProgramAttendanceQuery,
  type ProgramMembersInput,
  type UpdateProgramInput
} from "./programs.schemas.js";
import {
  programInclude,
  programMemberInclude,
  serializeProgram,
  serializeProgramMember,
  type ProgramWithRelations
} from "./programs.serializer.js";

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private async findProgram(branchId: number, id: number): Promise<ProgramWithRelations> {
    const row = await this.prisma.program.findFirst({
      where: { id, branchId },
      include: programInclude
    });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Program not found.");
    return row;
  }

  private async assertTrainer(branchId: number, trainerId: number) {
    const trainer = await this.prisma.user.findFirst({
      where: { id: trainerId, branchId, isActive: true },
      select: { id: true }
    });
    if (!trainer) throw new ApiError(404, "NOT_FOUND", "Trainer not found.");
  }

  private window(program: ProgramWithRelations): { from: string; to: string } {
    return {
      from: program.startDate ? isoDate(program.startDate) : "1970-01-01",
      to: program.endDate ? isoDate(program.endDate) : todayISO()
    };
  }

  private async visitsFor(
    program: ProgramWithRelations,
    clientIds: number[]
  ): Promise<Map<number, number>> {
    if (clientIds.length === 0) return new Map();
    const { from, to } = this.window(program);
    const rows = await this.prisma.attendance.findMany({
      where: {
        branchId: program.branchId,
        clientId: { in: clientIds },
        checkinAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
      },
      select: { clientId: true }
    });
    const visits = new Map<number, number>();
    for (const row of rows) {
      visits.set(row.clientId, (visits.get(row.clientId) ?? 0) + 1);
    }
    return visits;
  }

  async list(user: SessionUser, query: ListProgramsQuery) {
    const where: Prisma.ProgramWhereInput = { branchId: this.branchId(user) };
    if (query.active === "0") where.active = false;
    if (query.active === "1") where.active = true;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: "insensitive" } },
        { description: { contains: query.q, mode: "insensitive" } }
      ];
    }
    const rows = await this.prisma.program.findMany({
      where,
      include: programInclude,
      orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { id: "desc" }]
    });
    return { rows: rows.map(serializeProgram) };
  }

  async get(user: SessionUser, id: number) {
    return { program: serializeProgram(await this.findProgram(this.branchId(user), id)) };
  }

  async create(user: SessionUser, input: CreateProgramInput) {
    const branchId = this.branchId(user);
    if (input.trainerId) await this.assertTrainer(branchId, input.trainerId);

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.program.create({
        data: {
          branchId,
          name: input.name,
          description: text(input.description),
          schedule: text(input.schedule),
          startDate: input.startDate ? dateOnly(input.startDate) : null,
          endDate: input.endDate ? dateOnly(input.endDate) : null,
          capacity: input.capacity ?? 0,
          trainerId: input.trainerId ?? null,
          pricePaise: input.pricePaise ?? 0,
          active: input.active ?? true
        },
        include: programInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "program.create",
        entity: "program",
        entityId: row.id,
        details: { name: row.name }
      });
      return row;
    });

    return { program: serializeProgram(created) };
  }

  async update(user: SessionUser, id: number, input: UpdateProgramInput) {
    const branchId = this.branchId(user);
    const existing = await this.findProgram(branchId, id);
    if (input.trainerId) await this.assertTrainer(branchId, input.trainerId);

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

    const data: Prisma.ProgramUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = text(input.description);
    if (input.schedule !== undefined) data.schedule = text(input.schedule);
    if (input.startDate !== undefined) data.startDate = startDate ? dateOnly(startDate) : null;
    if (input.endDate !== undefined) data.endDate = endDate ? dateOnly(endDate) : null;
    if (input.capacity !== undefined) data.capacity = input.capacity;
    if (input.trainerId !== undefined) data.trainerId = input.trainerId;
    if (input.pricePaise !== undefined) data.pricePaise = input.pricePaise;
    if (input.active !== undefined) data.active = input.active;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.program.update({
        where: { id: existing.id },
        data,
        include: programInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "program.update",
        entity: "program",
        entityId: row.id,
        details: { fields: Object.keys(input) }
      });
      return row;
    });

    return { program: serializeProgram(updated) };
  }

  async toggle(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const existing = await this.findProgram(branchId, id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.program.update({
        where: { id: existing.id },
        data: { active: !existing.active },
        include: programInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "program.toggle",
        entity: "program",
        entityId: row.id,
        details: { active: row.active }
      });
      return row;
    });

    return { program: serializeProgram(updated) };
  }

  async members(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const program = await this.findProgram(branchId, id);
    const [members, available] = await Promise.all([
      this.prisma.programMember.findMany({
        where: { programId: id },
        include: programMemberInclude,
        orderBy: { client: { firstName: "asc" } }
      }),
      this.prisma.client.findMany({
        where: {
          branchId,
          status: "active",
          programMembers: { none: { programId: id } }
        },
        include: clientBaseInclude,
        orderBy: { firstName: "asc" }
      })
    ]);

    const visits = await this.visitsFor(
      program,
      members.map((member) => member.clientId)
    );

    return {
      program: serializeProgram(program),
      members: members.map((member) =>
        serializeProgramMember(member, visits.get(member.clientId) ?? 0)
      ),
      available: available.map((row) => serializeClient(row, null))
    };
  }

  async addMembers(user: SessionUser, id: number, input: ProgramMembersInput) {
    const branchId = this.branchId(user);
    await this.findProgram(branchId, id);
    const clientIds = [...new Set(input.clientIds)];
    const clients = await this.prisma.client.findMany({
      where: { id: { in: clientIds }, branchId, status: { not: "deleted" } },
      select: { id: true }
    });
    if (clients.length !== clientIds.length) {
      throw new ApiError(404, "NOT_FOUND", "Member not found.");
    }

    const added = await this.prisma.$transaction(async (tx) => {
      const result = await tx.programMember.createMany({
        data: clientIds.map((clientId) => ({ programId: id, clientId })),
        skipDuplicates: true
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "program.members.add",
        entity: "program",
        entityId: id,
        details: { clientIds }
      });
      return result.count;
    });

    return { added };
  }

  async removeMember(user: SessionUser, id: number, clientId: number) {
    const branchId = this.branchId(user);
    await this.findProgram(branchId, id);
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId },
      select: { id: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    await this.prisma.$transaction(async (tx) => {
      await tx.programMember.deleteMany({ where: { programId: id, clientId } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "program.members.remove",
        entity: "program",
        entityId: id,
        details: { clientId }
      });
    });

    return { removed: true };
  }

  async attendance(user: SessionUser, query: ProgramAttendanceQuery) {
    const branchId = this.branchId(user);
    const programs = await this.prisma.program.findMany({
      where: { branchId },
      include: programInclude,
      orderBy: [{ startDate: { sort: "desc", nulls: "last" } }, { id: "desc" }]
    });

    const program = query.programId
      ? programs.find((row) => row.id === query.programId)
      : (programs[0] ?? null);
    if (query.programId && !program) {
      throw new ApiError(404, "NOT_FOUND", "Program not found.");
    }

    if (!program) {
      return {
        programs: programs.map(serializeProgram),
        program: null,
        members: [],
        from: "1970-01-01",
        to: todayISO()
      };
    }

    const { from, to } = this.window(program);
    const members = await this.prisma.programMember.findMany({
      where: { programId: program.id },
      include: programMemberInclude,
      orderBy: { client: { firstName: "asc" } }
    });
    const visits = await this.visitsFor(
      program,
      members.map((member) => member.clientId)
    );

    return {
      programs: programs.map(serializeProgram),
      program: serializeProgram(program),
      members: members.map((member) =>
        serializeProgramMember(member, visits.get(member.clientId) ?? 0)
      ),
      from,
      to
    };
  }
}

import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import {
  addDays,
  dateOnly,
  kolkataDateTime,
  kolkataDayEnd,
  kolkataDayStart,
  monthRange,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { RealtimeGateway } from "../realtime/realtime.gateway.js";
import {
  attendanceInclude,
  serializeAttendance,
  serializeStaffAttendance,
  staffAttendanceInclude
} from "./attendance.serializer.js";
import type {
  CheckInInput,
  LeaderboardQuery,
  MarkStaffAttendanceInput,
  StaffMonthQuery,
  TrafficQuery
} from "./attendance.schemas.js";

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway
  ) {}

  async checkIn(user: SessionUser, input: CheckInInput) {
    const branchId = resolveBranchId(user);
    const source = input.source ?? "manual";
    const today = todayISO();

    const result = await this.prisma.$transaction(async (tx) => {
      const client = await tx.client.findFirst({
        where: { id: input.clientId, branchId, status: { not: "deleted" } },
        select: { id: true }
      });
      if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${input.clientId}`}))::text AS lock`;

      const open = await tx.attendance.findFirst({
        where: { clientId: input.clientId, checkoutAt: null },
        select: { id: true }
      });
      if (open) {
        throw new ApiError(409, "ALREADY_CHECKED_IN", "Member is already checked in.", {
          attendanceId: String(open.id)
        });
      }

      if (input.batchId) {
        const batch = await tx.batch.findFirst({
          where: { id: input.batchId, branchId },
          select: { id: true }
        });
        if (!batch) {
          throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
            batchId: "Choose a batch in this branch"
          });
        }
      }

      const todayDate = dateOnly(today);
      const subscription = await tx.subscription.findFirst({
        where: {
          clientId: input.clientId,
          branchId,
          status: "active",
          startDate: { lte: todayDate },
          endDate: { gte: todayDate }
        },
        orderBy: { endDate: "desc" },
        select: { id: true }
      });
      if (!subscription) {
        throw new ApiError(400, "NO_ACTIVE_SUBSCRIPTION", "Member has no active subscription.");
      }

      const created = await tx.attendance.create({
        data: {
          branchId,
          clientId: input.clientId,
          subscriptionId: subscription.id,
          batchId: input.batchId ?? null,
          checkinAt: new Date(),
          source,
          createdBy: user.id
        }
      });

      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "attendance.checkin",
        entity: "attendance",
        entityId: created.id,
        details: { clientId: input.clientId, source }
      });

      const row = await tx.attendance.findUniqueOrThrow({
        where: { id: created.id },
        include: attendanceInclude
      });
      return { attendance: serializeAttendance(row) };
    });
    this.realtime.emitToBranch(branchId, "attendance.checkin", {
      attendanceId: result.attendance.id,
      clientId: result.attendance.client_id
    });
    return result;
  }

  async checkOut(user: SessionUser, attendanceId: number) {
    const branchId = resolveBranchId(user);
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.attendance.findFirst({
        where: { id: attendanceId, branchId }
      });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Attendance record not found.");
      if (existing.checkoutAt) {
        throw new ApiError(409, "ALREADY_CHECKED_OUT", "Member is already checked out.");
      }
      await tx.attendance.update({
        where: { id: attendanceId },
        data: { checkoutAt: new Date() }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "attendance.checkout",
        entity: "attendance",
        entityId: attendanceId
      });
      const row = await tx.attendance.findUniqueOrThrow({
        where: { id: attendanceId },
        include: attendanceInclude
      });
      return { attendance: serializeAttendance(row) };
    });
    this.realtime.emitToBranch(branchId, "attendance.checkout", {
      attendanceId: result.attendance.id,
      clientId: result.attendance.client_id
    });
    return result;
  }

  async traffic(user: SessionUser, query: TrafficQuery) {
    const branchId = resolveBranchId(user);
    const today = todayISO();
    const from = query.from || addDays(today, -6);
    const to = query.to || today;
    if (from > to) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        from: "From date must be on or before the to date"
      });
    }

    const where: Prisma.AttendanceWhereInput = {
      branchId,
      checkinAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
    };
    if (query.current === "1") where.checkoutAt = null;
    if (query.status) where.client = { status: query.status };
    if (query.q) {
      where.client = {
        ...(where.client as Prisma.ClientWhereInput),
        OR: [
          { firstName: { contains: query.q, mode: "insensitive" } },
          { lastName: { contains: query.q, mode: "insensitive" } },
          { phone: { contains: query.q } },
          { code: { contains: query.q, mode: "insensitive" } }
        ]
      };
    }

    const [rows, rangeRows] = await Promise.all([
      this.prisma.attendance.findMany({
        where,
        include: attendanceInclude,
        orderBy: { checkinAt: "desc" }
      }),
      this.prisma.attendance.findMany({
        where: {
          branchId,
          checkinAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
        },
        select: { checkoutAt: true, client: { select: { gender: true } } }
      })
    ]);

    const open = rangeRows.filter((row) => !row.checkoutAt);
    const men = open.filter((row) => (row.client.gender ?? "").toLowerCase() === "male").length;
    const women = open.filter(
      (row) => (row.client.gender ?? "").toLowerCase() === "female"
    ).length;

    return {
      rows: rows.map(serializeAttendance),
      summary: {
        checkins: rangeRows.length,
        current: open.length,
        men,
        women,
        other: Math.max(0, open.length - men - women)
      },
      from,
      to
    };
  }

  async leaderboard(user: SessionUser, query: LeaderboardQuery) {
    const branchId = resolveBranchId(user);
    const today = todayISO();
    const from = query.from || addDays(today, -29);
    const to = query.to || today;
    if (from > to) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        from: "From date must be on or before the to date"
      });
    }

    const range = {
      branchId,
      checkinAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
    };
    const [grouped, open, clients] = await Promise.all([
      this.prisma.attendance.groupBy({
        by: ["clientId"],
        where: range,
        _count: { _all: true },
        _max: { checkinAt: true }
      }),
      this.prisma.attendance.groupBy({
        by: ["clientId"],
        where: { ...range, checkoutAt: null },
        _count: { _all: true }
      }),
      this.prisma.client.findMany({
        where: { branchId },
        select: { id: true, code: true, firstName: true, lastName: true, phone: true }
      })
    ]);

    const clientById = new Map(clients.map((client) => [client.id, client]));
    const openByClient = new Map(open.map((row) => [row.clientId, row._count._all]));
    const rows = grouped
      .flatMap((row) => {
        const client = clientById.get(row.clientId);
        if (!client) return [];
        return [
          {
            id: client.id,
            code: client.code,
            first_name: client.firstName,
            last_name: client.lastName,
            phone: client.phone,
            visits: row._count._all,
            last_visit: (row._max.checkinAt as Date).toISOString(),
            open_visits: openByClient.get(row.clientId) ?? 0
          }
        ];
      })
      .sort(
        (left, right) =>
          right.visits - left.visits || right.last_visit.localeCompare(left.last_visit)
      )
      .slice(0, 50);

    return { rows, from, to };
  }

  async memberAttendance(user: SessionUser, clientId: number) {
    const branchId = resolveBranchId(user);
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId },
      select: { id: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    const [current, rows] = await Promise.all([
      this.prisma.attendance.findFirst({
        where: { clientId, branchId, checkoutAt: null },
        include: attendanceInclude,
        orderBy: { checkinAt: "desc" }
      }),
      this.prisma.attendance.findMany({
        where: { clientId, branchId },
        include: attendanceInclude,
        orderBy: { checkinAt: "desc" },
        take: 100
      })
    ]);

    return {
      current: current ? serializeAttendance(current) : null,
      rows: rows.map(serializeAttendance)
    };
  }

  async staffAttendance(user: SessionUser, query: StaffMonthQuery) {
    const branchId = resolveBranchId(user);
    const month = query.month || todayISO().slice(0, 7);
    const { from, to } = monthRange(month);

    const [users, rows] = await Promise.all([
      this.prisma.user.findMany({
        where: { branchId, isActive: true },
        select: { id: true, name: true, role: true, designation: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.staffAttendance.findMany({
        where: { branchId, date: { gte: dateOnly(from), lte: dateOnly(to) } },
        include: staffAttendanceInclude,
        orderBy: [{ date: "desc" }, { user: { name: "asc" } }]
      })
    ]);

    const summary = users.map((row) => {
      const own = rows.filter((record) => record.userId === row.id);
      const counts = { present: 0, absent: 0, leave: 0, half_day: 0 };
      for (const record of own) {
        if (record.status in counts) counts[record.status as keyof typeof counts] += 1;
      }
      return { id: row.id, name: row.name, role: row.role, ...counts, records: own.length };
    });

    return {
      month,
      users,
      rows: rows.map(serializeStaffAttendance),
      summary
    };
  }

  async markStaffAttendance(user: SessionUser, input: MarkStaffAttendanceInput) {
    const branchId = resolveBranchId(user);
    const date = input.date || todayISO();
    const ids = [...new Set(input.userIds)];

    const found = await this.prisma.user.findMany({
      where: { id: { in: ids }, branchId, isActive: true },
      select: { id: true }
    });
    if (found.length !== ids.length) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        userIds: "Choose active staff in this branch"
      });
    }

    const checkinAt =
      input.status === "present" || input.status === "half_day"
        ? kolkataDateTime(date, "09:00")
        : null;

    await this.prisma.$transaction(async (tx) => {
      for (const userId of ids) {
        await tx.staffAttendance.upsert({
          where: { userId_date: { userId, date: dateOnly(date) } },
          create: {
            branchId,
            userId,
            date: dateOnly(date),
            checkinAt,
            checkoutAt: null,
            status: input.status
          },
          update: { status: input.status, checkinAt, checkoutAt: null }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "staff_attendance.mark",
        entity: "staff_attendance",
        details: { date, ids, status: input.status }
      });
    });

    return { saved: ids.length };
  }
}

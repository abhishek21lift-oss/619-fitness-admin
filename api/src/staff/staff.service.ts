import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { effectivePermissions, rolePermissions } from "../auth/permissions.js";
import { hashArgon2 } from "../auth/password.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  GRANTABLE_PERMISSIONS,
  STAFF_ROLES,
  type CreateLeaveInput,
  type CreateStaffInput,
  type DecideLeaveInput,
  type ListStaffQuery,
  type SaveTargetsInput,
  type UpdateAccessInput,
  type UpdateStaffInput
} from "./staff.schemas.js";
import {
  extraPermissions,
  leaveInclude,
  serializeLeave,
  serializeStaff,
  serializeTarget,
  staffInclude
} from "./staff.serializer.js";

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function normalize(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, value === "" ? null : value])
  );
}

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private async staffBranchIds(
    user: SessionUser,
    homeBranchId: number,
    requested?: number[]
  ): Promise<number[] | undefined> {
    if (requested === undefined) return undefined;
    if (user.role !== "owner") {
      throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
    }
    const ids = [...new Set([homeBranchId, ...requested])];
    const found = await this.prisma.branch.findMany({
      where: { id: { in: ids } },
      select: { id: true }
    });
    if (found.length !== ids.length) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        branchIds: "Choose existing branches"
      });
    }
    return ids.sort((a, b) => a - b);
  }

  private async findStaff(branchId: number, id: number) {
    const row = await this.prisma.user.findFirst({
      where: { id, branchId },
      include: staffInclude()
    });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Staff member not found.");
    return row;
  }

  async list(user: SessionUser, query: ListStaffQuery) {
    const branchId = this.branchId(user);
    const where: Prisma.UserWhereInput = { branchId };
    if (query.role) where.role = query.role;
    if (query.active === "0") where.isActive = false;
    if (query.active === "1") where.isActive = true;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } },
        { phone: { contains: query.q } }
      ];
    }

    const rows = await this.prisma.user.findMany({
      where,
      include: staffInclude(),
      orderBy: [{ isActive: "desc" }, { name: "asc" }]
    });
    return { rows: rows.map(serializeStaff) };
  }

  async create(user: SessionUser, input: CreateStaffInput) {
    const branchId = this.branchId(user);
    const { email, password, role, dob, branchIds, ...rest } = input;
    const normalizedEmail = email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new ApiError(409, "EMAIL_TAKEN", "Email is already in use.");
    }

    const links = (await this.staffBranchIds(user, branchId, branchIds)) ?? [branchId];
    const passwordHash = await hashArgon2(password);
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.create({
        data: {
          ...(normalize(rest) as Prisma.UserUncheckedCreateInput),
          branchId,
          email: normalizedEmail,
          passwordHash,
          role,
          dob: dob ? dateOnly(dob) : null,
          permissionsJson: {}
        },
        include: staffInclude()
      });
      await tx.userBranch.createMany({
        data: links.map((linkBranchId) => ({ userId: row.id, branchId: linkBranchId }))
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "user.create",
        entity: "user",
        entityId: row.id,
        details: { email: normalizedEmail, role, branchIds: links }
      });
      return tx.user.findUniqueOrThrow({ where: { id: row.id }, include: staffInclude() });
    });

    return { staff: serializeStaff(created) };
  }

  async update(user: SessionUser, id: number, input: UpdateStaffInput) {
    const branchId = this.branchId(user);
    const existing = await this.findStaff(branchId, id);
    const { email, password, dob, branchIds, ...rest } = input;
    const links = await this.staffBranchIds(user, existing.branchId ?? branchId, branchIds);
    const data = normalize(rest) as Prisma.UserUncheckedUpdateInput;

    if (email !== undefined) {
      const normalized = email.toLowerCase();
      const clash = await this.prisma.user.findUnique({ where: { email: normalized } });
      if (clash && clash.id !== existing.id) {
        throw new ApiError(409, "EMAIL_TAKEN", "Email is already in use.");
      }
      data.email = normalized;
    }
    if (dob !== undefined) data.dob = dob ? dateOnly(dob) : null;
    if (password) data.passwordHash = await hashArgon2(password);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: existing.id },
        data,
        include: staffInclude()
      });
      if (links !== undefined) {
        await tx.userBranch.deleteMany({ where: { userId: row.id } });
        await tx.userBranch.createMany({
          data: links.map((linkBranchId) => ({ userId: row.id, branchId: linkBranchId }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "user.update",
        entity: "user",
        entityId: row.id,
        details: { fields: Object.keys(input), ...(links !== undefined ? { branchIds: links } : {}) }
      });
      return links === undefined
        ? row
        : tx.user.findUniqueOrThrow({ where: { id: row.id }, include: staffInclude() });
    });

    return { staff: serializeStaff(updated) };
  }

  async toggle(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    const existing = await this.findStaff(branchId, id);
    if (existing.id === user.id && existing.isActive) {
      throw new ApiError(400, "CANNOT_DISABLE_SELF", "You cannot disable your own account.");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: existing.id },
        data: { isActive: !existing.isActive },
        include: staffInclude()
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "user.toggle",
        entity: "user",
        entityId: row.id,
        details: { isActive: row.isActive }
      });
      return row;
    });

    return { staff: serializeStaff(updated) };
  }

  async accessControl(user: SessionUser) {
    const branchId = this.branchId(user);
    const rows = await this.prisma.user.findMany({
      where: { branchId },
      orderBy: [{ isActive: "desc" }, { name: "asc" }]
    });

    return {
      rows: rows.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        extra_permissions: extraPermissions(row.permissionsJson),
        default_permissions: rolePermissions(row.role),
        effective_permissions: effectivePermissions({ ...row, branchIds: [] })
      })),
      roles: [...STAFF_ROLES],
      permissions: [...GRANTABLE_PERMISSIONS]
    };
  }

  async updateAccess(user: SessionUser, id: number, input: UpdateAccessInput) {
    const branchId = this.branchId(user);
    const existing = await this.findStaff(branchId, id);
    if (existing.role === "owner" || existing.id === user.id) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        id: "You cannot change this account's access"
      });
    }

    const permissions = [...new Set(input.permissions)];
    const permissionsJson = Object.fromEntries(permissions.map((key) => [key, true]));
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: existing.id },
        data: { role: input.role, permissionsJson },
        include: staffInclude()
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "user.permissions",
        entity: "user",
        entityId: row.id,
        details: { role: input.role, permissions }
      });
      return row;
    });

    return { staff: serializeStaff(updated) };
  }

  async targets(user: SessionUser, requestedPeriod?: string) {
    const branchId = this.branchId(user);
    const period = requestedPeriod || todayISO().slice(0, 7);
    const [users, rows] = await Promise.all([
      this.prisma.user.findMany({
        where: { branchId, isActive: true },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.target.findMany({ where: { period, user: { branchId } } })
    ]);
    const byUser = new Map(rows.map((row) => [row.userId, row]));

    return {
      period,
      rows: users.map((row) => serializeTarget(row, byUser.get(row.id), period))
    };
  }

  async saveTargets(user: SessionUser, input: SaveTargetsInput) {
    const branchId = this.branchId(user);
    const byUser = new Map(input.rows.map((row) => [row.userId, row]));
    const ids = [...byUser.keys()];
    const found = await this.prisma.user.findMany({
      where: { id: { in: ids }, branchId, isActive: true },
      select: { id: true }
    });
    if (found.length !== ids.length) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        rows: "Choose active staff in this branch"
      });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const [userId, row] of byUser) {
        await tx.target.upsert({
          where: { userId_period: { userId, period: input.period } },
          create: {
            userId,
            period: input.period,
            targetPaise: row.targetPaise,
            achievedPaise: row.achievedPaise
          },
          update: {
            targetPaise: row.targetPaise,
            achievedPaise: row.achievedPaise
          }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "target.save",
        entity: "target",
        details: { period: input.period, rows: input.rows.length }
      });
    });

    return this.targets(user, input.period);
  }

  async leaveRequests(user: SessionUser) {
    const branchId = this.branchId(user);
    const rows = await this.prisma.leaveRequest.findMany({
      where: { user: { branchId } },
      include: leaveInclude,
      orderBy: [{ fromDate: "desc" }, { id: "desc" }]
    });
    return { rows: rows.map(serializeLeave) };
  }

  async createLeave(user: SessionUser, input: CreateLeaveInput) {
    const branchId = this.branchId(user);
    if (input.fromDate > input.toDate) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        toDate: "To date must be on or after the from date"
      });
    }
    const requested = await this.prisma.user.findFirst({
      where: { id: input.userId, branchId, isActive: true },
      select: { id: true }
    });
    if (!requested) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        userId: "Choose active staff in this branch"
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.leaveRequest.create({
        data: {
          userId: input.userId,
          fromDate: dateOnly(input.fromDate),
          toDate: dateOnly(input.toDate),
          reason: text(input.reason),
          status: "pending"
        },
        include: leaveInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "leave.create",
        entity: "leave_request",
        entityId: row.id,
        details: { userId: input.userId, fromDate: input.fromDate, toDate: input.toDate }
      });
      return row;
    });

    return { leave: serializeLeave(created) };
  }

  async decideLeave(user: SessionUser, id: number, input: DecideLeaveInput) {
    const branchId = this.branchId(user);
    const existing = await this.prisma.leaveRequest.findFirst({
      where: { id, user: { branchId } },
      select: { id: true }
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Leave request not found.");

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.leaveRequest.update({
        where: { id: existing.id },
        data: { status: input.status, decidedBy: user.id },
        include: leaveInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "leave.decide",
        entity: "leave_request",
        entityId: row.id,
        details: { status: input.status }
      });
      return row;
    });

    return { leave: serializeLeave(updated) };
  }
}

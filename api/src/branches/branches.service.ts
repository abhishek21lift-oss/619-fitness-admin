import { Injectable } from "@nestjs/common";
import { accessibleBranchIds } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { JobsService } from "../jobs/jobs.service.js";
import type { CreateBranchInput, UpdateBranchInput } from "./branches.schemas.js";
import { serializeBranch } from "./branches.serializer.js";

function duplicateCode() {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
    code: "Code is already used by another branch"
  });
}

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService
  ) {}

  async list(user: SessionUser) {
    const where =
      user.role === "owner" || user.role === "admin" ? {} : { id: { in: accessibleBranchIds(user) } };
    const rows = await this.prisma.branch.findMany({ where, orderBy: { name: "asc" } });
    return { rows: rows.map(serializeBranch) };
  }

  async create(user: SessionUser, input: CreateBranchInput) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.branch.findFirst({ where: { code: input.code } });
      if (existing) throw duplicateCode();

      const data: Prisma.BranchCreateInput = { name: input.name, code: input.code };
      if (input.address1 !== undefined) data.address1 = input.address1 || null;
      if (input.address2 !== undefined) data.address2 = input.address2 || null;
      if (input.city !== undefined) data.city = input.city || null;
      if (input.state !== undefined) data.state = input.state || null;
      if (input.country !== undefined) data.country = input.country || null;
      if (input.pincode !== undefined) data.pincode = input.pincode || null;
      if (input.phone !== undefined) data.phone = input.phone || null;
      if (input.email !== undefined) data.email = input.email || null;
      if (input.logo !== undefined) data.logo = input.logo || null;
      if (input.currency !== undefined) data.currency = input.currency;
      if (input.timezone !== undefined) data.timezone = input.timezone;

      const row = await tx.branch.create({ data });
      await writeAudit(tx, {
        branchId: row.id,
        userId: user.id,
        action: "branch.create",
        entity: "branch",
        entityId: row.id,
        details: { name: row.name, code: row.code }
      });
      return { branch: serializeBranch(row) };
    });
    await this.jobs.syncBranch({ id: result.branch.id, timezone: result.branch.timezone });
    return result;
  }

  async update(user: SessionUser, id: number, input: UpdateBranchInput) {
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.branch.findUnique({ where: { id } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Branch not found.");
      if (input.code !== undefined) {
        const owner = await tx.branch.findFirst({ where: { code: input.code, id: { not: id } } });
        if (owner) throw duplicateCode();
      }

      const data: Prisma.BranchUpdateInput = {};
      if (input.name !== undefined) data.name = input.name;
      if (input.code !== undefined) data.code = input.code;
      if (input.address1 !== undefined) data.address1 = input.address1 || null;
      if (input.address2 !== undefined) data.address2 = input.address2 || null;
      if (input.city !== undefined) data.city = input.city || null;
      if (input.state !== undefined) data.state = input.state || null;
      if (input.country !== undefined) data.country = input.country || null;
      if (input.pincode !== undefined) data.pincode = input.pincode || null;
      if (input.phone !== undefined) data.phone = input.phone || null;
      if (input.email !== undefined) data.email = input.email || null;
      if (input.logo !== undefined) data.logo = input.logo || null;
      if (input.currency !== undefined) data.currency = input.currency;
      if (input.timezone !== undefined) data.timezone = input.timezone;

      const row = await tx.branch.update({ where: { id }, data });
      await writeAudit(tx, {
        branchId: id,
        userId: user.id,
        action: "branch.update",
        entity: "branch",
        entityId: id,
        details: { fields: Object.keys(input) }
      });
      return { branch: serializeBranch(row) };
    });
    await this.jobs.syncBranch({ id: result.branch.id, timezone: result.branch.timezone });
    return result;
  }
}

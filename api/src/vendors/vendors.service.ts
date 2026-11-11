import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeVendor } from "./vendors.serializers.js";
import type { VendorCreateInput, VendorQuery, VendorUpdateInput } from "./vendors.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Vendor not found.");
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class VendorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: VendorQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.VendorWhereInput = {
      AND: [
        { OR: [{ branchId }, { branchId: null }] },
        ...(query.q
          ? [
              {
                OR: [
                  { name: { contains: query.q, mode: "insensitive" as const } },
                  { phone: { contains: query.q, mode: "insensitive" as const } },
                  { email: { contains: query.q, mode: "insensitive" as const } },
                  { gstNo: { contains: query.q, mode: "insensitive" as const } }
                ]
              }
            ]
          : [])
      ]
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vendor.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.vendor.count({ where })
    ]);
    return { rows: rows.map(serializeVendor), total, page: query.page, limit: query.limit };
  }

  async create(user: SessionUser, input: VendorCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.vendor.create({
        data: {
          branchId,
          name: input.name,
          phone: nullableText(input.phone),
          email: nullableText(input.email),
          address: nullableText(input.address),
          gstNo: nullableText(input.gstNo)
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "vendor.create",
        entity: "vendor",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeVendor(row);
    });
  }

  async update(user: SessionUser, id: number, input: VendorUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.vendor.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.VendorUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.phone !== undefined) data.phone = nullableText(input.phone);
    if (input.email !== undefined) data.email = nullableText(input.email);
    if (input.address !== undefined) data.address = nullableText(input.address);
    if (input.gstNo !== undefined) data.gstNo = nullableText(input.gstNo);

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.vendor.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "vendor.update",
        entity: "vendor",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeVendor(row);
    });
  }

  async remove(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.vendor.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.vendor.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "vendor.delete",
        entity: "vendor",
        entityId: existing.id,
        details: { name: existing.name }
      });
    });
    return { deleted: true };
  }
}

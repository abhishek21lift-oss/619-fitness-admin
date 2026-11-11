import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeExpense } from "./expenses.serializers.js";
import type {
  ExpenseCreateInput,
  ExpenseQuery,
  ExpenseUpdateInput
} from "./expenses.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Expense not found.");
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

const vendorInclude = { vendor: { select: { name: true } } } as const;

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertVendor(tx: Prisma.TransactionClient, branchId: number, vendorId: number) {
    const vendor = await tx.vendor.findFirst({
      where: { id: vendorId, OR: [{ branchId }, { branchId: null }] },
      select: { id: true }
    });
    if (!vendor) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        vendorId: "Choose a vendor in this branch"
      });
    }
  }

  async list(user: SessionUser, query: ExpenseQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.ExpenseWhereInput = {
      branchId,
      ...(query.q
        ? {
            OR: [
              { category: { contains: query.q, mode: "insensitive" as const } },
              { notes: { contains: query.q, mode: "insensitive" as const } },
              { vendor: { name: { contains: query.q, mode: "insensitive" as const } } }
            ]
          }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where,
        include: vendorInclude,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.expense.count({ where })
    ]);
    return { rows: rows.map(serializeExpense), total, page: query.page, limit: query.limit };
  }

  async create(user: SessionUser, input: ExpenseCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      if (input.vendorId != null) await this.assertVendor(tx, branchId, input.vendorId);
      const row = await tx.expense.create({
        data: {
          branchId,
          category: input.category,
          vendorId: input.vendorId ?? null,
          amountPaise: input.amountPaise,
          date: dateOnly(input.date),
          mode: input.mode === undefined ? "Cash" : nullableText(input.mode),
          notes: nullableText(input.notes),
          createdBy: user.id
        },
        include: vendorInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "expense.create",
        entity: "expense",
        entityId: row.id,
        details: { category: row.category, amountPaise: row.amountPaise }
      });
      return serializeExpense(row);
    });
  }

  async update(user: SessionUser, id: number, input: ExpenseUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.expense.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.ExpenseUncheckedUpdateInput = {};
    if (input.category !== undefined) data.category = input.category;
    if (input.vendorId !== undefined) data.vendorId = input.vendorId;
    if (input.amountPaise !== undefined) data.amountPaise = input.amountPaise;
    if (input.date !== undefined) data.date = dateOnly(input.date);
    if (input.mode !== undefined) data.mode = nullableText(input.mode);
    if (input.notes !== undefined) data.notes = nullableText(input.notes);

    return this.prisma.$transaction(async (tx) => {
      if (input.vendorId != null) await this.assertVendor(tx, branchId, input.vendorId);
      const row = await tx.expense.update({ where: { id: existing.id }, data, include: vendorInclude });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "expense.update",
        entity: "expense",
        entityId: row.id,
        details: { category: row.category, amountPaise: row.amountPaise }
      });
      return serializeExpense(row);
    });
  }

  async remove(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.expense.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.expense.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "expense.delete",
        entity: "expense",
        entityId: existing.id,
        details: { category: existing.category, amountPaise: existing.amountPaise }
      });
    });
    return { deleted: true };
  }
}

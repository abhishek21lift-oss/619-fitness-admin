import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { dateOnly } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type {
  WalletActivityCreateInput,
  WalletActivityUpdateInput,
  WalletCategoryCreateInput,
  WalletCategoryUpdateInput,
  WalletTransactionCreateInput,
  WalletTransactionQuery
} from "./wallet.schemas.js";
import {
  serializeWalletActivity,
  serializeWalletCategory,
  serializeWalletTransaction,
  transactionClientName
} from "./wallet.serializers.js";

const activityInclude = { category: { select: { name: true } } } satisfies Prisma.WalletActivityInclude;

const transactionInclude = {
  client: { select: { code: true, firstName: true, lastName: true } },
  activity: { select: { name: true, category: { select: { name: true } } } }
} satisfies Prisma.WalletTransactionInclude;

const transactionOrder: Prisma.WalletTransactionOrderByWithRelationInput[] = [
  { date: "desc" },
  { createdAt: "desc" },
  { id: "desc" }
];

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function categoryNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Wallet category not found.");
}

function activityNotFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Wallet activity not found.");
}

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.walletCategory.findMany({
      where: { branchId },
      orderBy: { name: "asc" }
    });
    return { rows: rows.map(serializeWalletCategory) };
  }

  async createCategory(user: SessionUser, input: WalletCategoryCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.walletCategory.create({
        data: { branchId, name: input.name, active: input.active ?? true }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "wallet.category.create",
        entity: "wallet_category",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeWalletCategory(row);
    });
  }

  async updateCategory(user: SessionUser, id: number, input: WalletCategoryUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.walletCategory.findFirst({
      where: { id, branchId },
      select: { id: true }
    });
    if (!existing) throw categoryNotFound();

    const data: Prisma.WalletCategoryUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.walletCategory.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "wallet.category.update",
        entity: "wallet_category",
        entityId: row.id,
        details: { name: row.name, active: row.active }
      });
      return serializeWalletCategory(row);
    });
  }

  async removeCategory(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.walletCategory.findFirst({
      where: { id, branchId },
      select: { id: true, name: true }
    });
    if (!existing) throw categoryNotFound();

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM wallet_categories WHERE id = ${existing.id} FOR UPDATE`;
      const activities = await tx.walletActivity.count({ where: { categoryId: existing.id } });
      if (activities > 0) {
        throw new ApiError(409, "CATEGORY_IN_USE", "Category has activities. Deactivate it instead.");
      }
      await tx.walletCategory.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "wallet.category.delete",
        entity: "wallet_category",
        entityId: existing.id,
        details: { name: existing.name }
      });
    });
    return { deleted: true };
  }

  async listActivities(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.walletActivity.findMany({
      where: { category: { branchId } },
      include: activityInclude,
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeWalletActivity) };
  }

  private async assertCategory(tx: Prisma.TransactionClient, branchId: number, categoryId: number) {
    const category = await tx.walletCategory.findFirst({
      where: { id: categoryId, branchId },
      select: { id: true }
    });
    if (!category) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        categoryId: "Choose a category in this branch"
      });
    }
  }

  async createActivity(user: SessionUser, input: WalletActivityCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      await this.assertCategory(tx, branchId, input.categoryId);
      const row = await tx.walletActivity.create({
        data: {
          categoryId: input.categoryId,
          name: input.name,
          pricePaise: input.pricePaise,
          sessions: input.sessions ?? null,
          active: input.active ?? true
        },
        include: activityInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "wallet.activity.create",
        entity: "wallet_activity",
        entityId: row.id,
        details: { categoryId: row.categoryId, name: row.name, pricePaise: row.pricePaise }
      });
      return serializeWalletActivity(row);
    });
  }

  async updateActivity(user: SessionUser, id: number, input: WalletActivityUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.walletActivity.findFirst({
      where: { id, category: { branchId } },
      select: { id: true, category: { select: { branchId: true } } }
    });
    if (!existing) throw activityNotFound();

    const data: Prisma.WalletActivityUncheckedUpdateInput = {};
    if (input.categoryId !== undefined) data.categoryId = input.categoryId;
    if (input.name !== undefined) data.name = input.name;
    if (input.pricePaise !== undefined) data.pricePaise = input.pricePaise;
    if (input.sessions !== undefined) data.sessions = input.sessions;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      if (input.categoryId !== undefined) {
        await this.assertCategory(tx, branchId, input.categoryId);
      }
      const row = await tx.walletActivity.update({
        where: { id: existing.id },
        data,
        include: activityInclude
      });
      await writeAudit(tx, {
        branchId: existing.category.branchId,
        userId: user.id,
        action: "wallet.activity.update",
        entity: "wallet_activity",
        entityId: row.id,
        details: { categoryId: row.categoryId, name: row.name, active: row.active }
      });
      return serializeWalletActivity(row);
    });
  }

  async removeActivity(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.walletActivity.findFirst({
      where: { id, category: { branchId } },
      select: { id: true, name: true, category: { select: { branchId: true } } }
    });
    if (!existing) throw activityNotFound();

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM wallet_activities WHERE id = ${existing.id} FOR UPDATE`;
      const transactions = await tx.walletTransaction.count({ where: { activityId: existing.id } });
      if (transactions > 0) {
        throw new ApiError(409, "ACTIVITY_IN_USE", "Activity has transactions. Deactivate it instead.");
      }
      await tx.walletActivity.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId: existing.category.branchId,
        userId: user.id,
        action: "wallet.activity.delete",
        entity: "wallet_activity",
        entityId: existing.id,
        details: { name: existing.name }
      });
    });
    return { deleted: true };
  }

  async listTransactions(user: SessionUser, query: WalletTransactionQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.WalletTransactionWhereInput = {
      client: { branchId },
      ...(query.clientId !== undefined ? { clientId: query.clientId } : {}),
      ...(query.from || query.to
        ? {
            date: {
              ...(query.from ? { gte: dateOnly(query.from) } : {}),
              ...(query.to ? { lte: dateOnly(query.to) } : {})
            }
          }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.walletTransaction.findMany({
        where,
        include: transactionInclude,
        orderBy: transactionOrder,
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.walletTransaction.count({ where })
    ]);
    return { rows: rows.map(serializeWalletTransaction), total, page: query.page, limit: query.limit };
  }

  async createTransaction(user: SessionUser, input: WalletTransactionCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const client = await tx.client.findFirst({
        where: { id: input.clientId, branchId },
        select: { id: true }
      });
      if (!client) {
        throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
          clientId: "Choose a client in this branch"
        });
      }
      if (input.activityId != null) {
        const activity = await tx.walletActivity.findFirst({
          where: { id: input.activityId, category: { branchId } },
          select: { id: true }
        });
        if (!activity) {
          throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
            activityId: "Choose an activity in this branch"
          });
        }
      }
      const row = await tx.walletTransaction.create({
        data: {
          clientId: input.clientId,
          activityId: input.activityId ?? null,
          amountPaise: input.amountPaise,
          type: input.type,
          date: dateOnly(input.date),
          notes: nullableText(input.notes)
        },
        include: transactionInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "wallet.transaction.create",
        entity: "wallet_transaction",
        entityId: row.id,
        details: { clientId: row.clientId, amountPaise: row.amountPaise, type: row.type }
      });
      return serializeWalletTransaction(row);
    });
  }

  async register(user: SessionUser, clientId: number) {
    const branchId = resolveBranchId(user);
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, branchId },
      select: { id: true, code: true, firstName: true, lastName: true, phone: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Client not found.");

    const totals = await this.prisma.walletTransaction.groupBy({
      by: ["type"],
      where: { clientId },
      _sum: { amountPaise: true }
    });
    const credit = totals.find((row) => row.type === "credit")?._sum.amountPaise ?? 0;
    const debit = totals.find((row) => row.type === "debit")?._sum.amountPaise ?? 0;

    const rows = await this.prisma.walletTransaction.findMany({
      where: { clientId },
      include: transactionInclude,
      orderBy: transactionOrder,
      take: 200
    });

    return {
      client: {
        id: client.id,
        code: client.code,
        name: transactionClientName(client),
        phone: client.phone
      },
      credit_paise: credit,
      debit_paise: debit,
      balance_paise: credit - debit,
      rows: rows.map(serializeWalletTransaction)
    };
  }
}

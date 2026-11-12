import { Injectable } from "@nestjs/common";
import type { SessionUser } from "../auth/auth.types.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type {
  WalletActivityCreateInput,
  WalletActivityUpdateInput,
  WalletCategoryCreateInput,
  WalletCategoryUpdateInput
} from "./wallet.schemas.js";
import { serializeWalletActivity, serializeWalletCategory } from "./wallet.serializers.js";

const activityInclude = { category: { select: { name: true } } } satisfies Prisma.WalletActivityInclude;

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

    const activities = await this.prisma.walletActivity.count({ where: { categoryId: existing.id } });
    if (activities > 0) {
      throw new ApiError(409, "CATEGORY_IN_USE", "Category has activities. Deactivate it instead.");
    }

    await this.prisma.$transaction(async (tx) => {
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

    const transactions = await this.prisma.walletTransaction.count({ where: { activityId: existing.id } });
    if (transactions > 0) {
      throw new ApiError(409, "ACTIVITY_IN_USE", "Activity has transactions. Deactivate it instead.");
    }

    await this.prisma.$transaction(async (tx) => {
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
}

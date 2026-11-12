import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeProduct, serializeStore } from "./store.serializers.js";
import type {
  ProductCreateInput,
  ProductUpdateInput,
  StoreCreateInput,
  StoreQuery,
  StoreUpdateInput
} from "./store.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Store not found.");
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser, query: StoreQuery) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.store.findMany({
      where: {
        branchId,
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: "insensitive" as const } },
                { description: { contains: query.q, mode: "insensitive" as const } },
                { address: { contains: query.q, mode: "insensitive" as const } }
              ]
            }
          : {})
      },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeStore) };
  }

  async create(user: SessionUser, input: StoreCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.store.create({
        data: {
          branchId,
          name: input.name,
          description: nullableText(input.description),
          address: nullableText(input.address),
          phone: nullableText(input.phone),
          email: nullableText(input.email),
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "store.create",
        entity: "store",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeStore(row);
    });
  }

  async update(user: SessionUser, id: number, input: StoreUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.store.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.StoreUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.address !== undefined) data.address = nullableText(input.address);
    if (input.phone !== undefined) data.phone = nullableText(input.phone);
    if (input.email !== undefined) data.email = nullableText(input.email);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.store.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "store.update",
        entity: "store",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeStore(row);
    });
  }

  private async storeInBranch(id: number, branchId: number) {
    const store = await this.prisma.store.findFirst({
      where: { id, branchId },
      select: { id: true }
    });
    if (!store) throw notFound();
    return store;
  }

  async listProducts(user: SessionUser, storeId: number) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    const rows = await this.prisma.product.findMany({
      where: { storeId },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
    return { rows: rows.map(serializeProduct) };
  }

  async createProduct(user: SessionUser, storeId: number, input: ProductCreateInput) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.product.create({
        data: {
          storeId,
          name: input.name,
          pricePaise: input.pricePaise ?? 0,
          stock: input.stock ?? 0,
          image: nullableText(input.image),
          active: input.active ?? true
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "product.create",
        entity: "product",
        entityId: row.id,
        details: { name: row.name, storeId }
      });
      return serializeProduct(row);
    });
  }

  async updateProduct(
    user: SessionUser,
    storeId: number,
    productId: number,
    input: ProductUpdateInput
  ) {
    const branchId = resolveBranchId(user);
    await this.storeInBranch(storeId, branchId);
    const existing = await this.prisma.product.findFirst({
      where: { id: productId, storeId }
    });
    if (!existing) throw new ApiError(404, "NOT_FOUND", "Product not found.");

    const data: Prisma.ProductUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.pricePaise !== undefined) data.pricePaise = input.pricePaise;
    if (input.stock !== undefined) data.stock = input.stock;
    if (input.image !== undefined) data.image = nullableText(input.image);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "product.update",
        entity: "product",
        entityId: row.id,
        details: { name: row.name, storeId }
      });
      return serializeProduct(row);
    });
  }
}

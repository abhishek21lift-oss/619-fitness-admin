import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import {
  addDays,
  kolkataDayEnd,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  detailInclude,
  orderInclude,
  serializeOrder,
  serializeOrderItem
} from "./order.serializers.js";
import type { OrderQuery, OrderUpdateInput } from "./order.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Order not found.");
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  private where(user: SessionUser, query: OrderQuery): Prisma.OrderWhereInput {
    const branchId = resolveBranchId(user);
    const to = query.to ?? todayISO();
    const from = query.from ?? addDays(to, -29);
    const numeric = /^\d{1,9}$/.test(query.q ?? "");
    return {
      store: { is: { branchId } },
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) },
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.q
        ? {
            OR: [
              { client: { is: { firstName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { lastName: { contains: query.q, mode: "insensitive" as const } } } },
              { client: { is: { phone: { contains: query.q, mode: "insensitive" as const } } } },
              ...(numeric ? [{ id: Number(query.q) }] : [])
            ]
          }
        : {})
    };
  }

  async list(user: SessionUser, query: OrderQuery) {
    const where = this.where(user, query);
    const [rows, total, sums] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.aggregate({
        where,
        _sum: { totalPaise: true, receivedPaise: true }
      })
    ]);
    const totalPaise = sums._sum.totalPaise ?? 0;
    const receivedPaise = sums._sum.receivedPaise ?? 0;
    return {
      rows: rows.map((row) => serializeOrder(row)),
      total,
      page: query.page,
      limit: query.limit,
      totals: {
        total_paise: totalPaise,
        received_paise: receivedPaise,
        balance_paise: Math.max(0, totalPaise - receivedPaise)
      }
    };
  }

  async get(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.order.findFirst({
      where: { id, store: { is: { branchId } } },
      include: detailInclude
    });
    if (!row) throw notFound();
    return { order: serializeOrder(row), items: row.items.map(serializeOrderItem) };
  }

  async update(user: SessionUser, id: number, input: OrderUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.order.findFirst({
      where: { id, store: { is: { branchId } } },
      select: { id: true }
    });
    if (!existing) throw notFound();

    const data: Prisma.OrderUpdateInput = {};
    if (input.status !== undefined) data.status = input.status;
    if (input.paymentStatus !== undefined) data.paymentStatus = input.paymentStatus;
    if (input.paymentType !== undefined) data.paymentType = input.paymentType;
    if (input.receivedPaise !== undefined) data.receivedPaise = input.receivedPaise;

    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: existing.id },
        data,
        include: detailInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "order.update",
        entity: "order",
        entityId: updated.id,
        details: { status: updated.status, paymentStatus: updated.paymentStatus }
      });
      return updated;
    });
    return { order: serializeOrder(row), items: row.items.map(serializeOrderItem) };
  }
}

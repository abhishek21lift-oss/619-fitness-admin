import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { toCsv } from "../common/csv.js";
import {
  addDays,
  dateOnly,
  kolkataDayEnd,
  kolkataDayStart,
  todayISO
} from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  serializeEquipment,
  serializeEvent,
  serializeFeedback,
  serializeNotice,
  serializeRule
} from "./facility.serializers.js";
import type {
  EquipmentCreateInput,
  EquipmentUpdateInput,
  EventCreateInput,
  EventUpdateInput,
  FeedbackQuery,
  ListQuery,
  NoticeCreateInput,
  NoticeUpdateInput,
  RuleCreateInput,
  RuleUpdateInput
} from "./facility.schemas.js";

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Record not found.");
}

function search(q: string | undefined, columns: string[]): Record<string, unknown>[] {
  if (!q) return [];
  return columns.map((column) => ({
    [column]: { contains: q, mode: "insensitive" }
  }));
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class FacilityService {
  constructor(private readonly prisma: PrismaService) {}

  async listEquipment(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.EquipmentWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["name", "serialNumber", "status"]) as Prisma.EquipmentWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.equipment.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.equipment.count({ where })
    ]);
    return { rows: rows.map(serializeEquipment), total, page: query.page, limit: query.limit };
  }

  async createEquipment(user: SessionUser, input: EquipmentCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.equipment.create({
        data: {
          branchId,
          name: input.name,
          serialNumber: nullableText(input.serialNumber),
          purchaseDate: input.purchaseDate ? dateOnly(input.purchaseDate) : null,
          ...(input.status ? { status: input.status } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "equipment.create",
        entity: "equipment",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeEquipment(row);
    });
  }

  async updateEquipment(user: SessionUser, id: number, input: EquipmentUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.equipment.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.EquipmentUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.serialNumber !== undefined) data.serialNumber = nullableText(input.serialNumber);
    if (input.purchaseDate !== undefined) {
      data.purchaseDate = input.purchaseDate ? dateOnly(input.purchaseDate) : null;
    }
    if (input.status !== undefined) data.status = input.status;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.equipment.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "equipment.update",
        entity: "equipment",
        entityId: row.id,
        details: { name: row.name }
      });
      return serializeEquipment(row);
    });
  }

  async deleteEquipment(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.equipment.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.equipment.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "equipment.delete",
        entity: "equipment",
        entityId: existing.id,
        details: { name: existing.name }
      });
    });
    return { deleted: true };
  }

  async listNotices(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.NoticeWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["title", "description"]) as Prisma.NoticeWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.notice.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.notice.count({ where })
    ]);
    return { rows: rows.map(serializeNotice), total, page: query.page, limit: query.limit };
  }

  async createNotice(user: SessionUser, input: NoticeCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.notice.create({
        data: {
          branchId,
          title: input.title,
          description: nullableText(input.description),
          ...(input.audience ? { audience: input.audience } : {}),
          ...(input.active !== undefined ? { active: input.active } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "notice.create",
        entity: "notice",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeNotice(row);
    });
  }

  async updateNotice(user: SessionUser, id: number, input: NoticeUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.notice.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.NoticeUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.audience !== undefined) data.audience = input.audience;
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.notice.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "notice.update",
        entity: "notice",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeNotice(row);
    });
  }

  async deleteNotice(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.notice.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.notice.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "notice.delete",
        entity: "notice",
        entityId: existing.id,
        details: { title: existing.title }
      });
    });
    return { deleted: true };
  }

  async listRules(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.RuleWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["title", "description"]) as Prisma.RuleWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.rule.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.rule.count({ where })
    ]);
    return { rows: rows.map(serializeRule), total, page: query.page, limit: query.limit };
  }

  async createRule(user: SessionUser, input: RuleCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.rule.create({
        data: {
          branchId,
          title: input.title,
          description: nullableText(input.description),
          ...(input.active !== undefined ? { active: input.active } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "rule.create",
        entity: "rule",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeRule(row);
    });
  }

  async updateRule(user: SessionUser, id: number, input: RuleUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.rule.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.RuleUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.rule.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "rule.update",
        entity: "rule",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeRule(row);
    });
  }

  async deleteRule(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.rule.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.rule.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "rule.delete",
        entity: "rule",
        entityId: existing.id,
        details: { title: existing.title }
      });
    });
    return { deleted: true };
  }

  async listEvents(user: SessionUser, query: ListQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.EventWhereInput = {
      branchId,
      ...(query.q
        ? { OR: search(query.q, ["title", "description"]) as Prisma.EventWhereInput[] }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.event.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.event.count({ where })
    ]);
    return { rows: rows.map(serializeEvent), total, page: query.page, limit: query.limit };
  }

  async createEvent(user: SessionUser, input: EventCreateInput) {
    const branchId = resolveBranchId(user);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.event.create({
        data: {
          branchId,
          title: input.title,
          eventDate: dateOnly(input.eventDate),
          ...(input.type ? { type: input.type } : {}),
          wishText: nullableText(input.wishText),
          description: nullableText(input.description),
          ...(input.active !== undefined ? { active: input.active } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "event.create",
        entity: "event",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeEvent(row);
    });
  }

  async updateEvent(user: SessionUser, id: number, input: EventUpdateInput) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.event.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();

    const data: Prisma.EventUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.eventDate !== undefined) data.eventDate = dateOnly(input.eventDate);
    if (input.type !== undefined) data.type = input.type;
    if (input.wishText !== undefined) data.wishText = nullableText(input.wishText);
    if (input.description !== undefined) data.description = nullableText(input.description);
    if (input.active !== undefined) data.active = input.active;

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.event.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "event.update",
        entity: "event",
        entityId: row.id,
        details: { title: row.title }
      });
      return serializeEvent(row);
    });
  }

  async deleteEvent(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    const existing = await this.prisma.event.findFirst({ where: { id, branchId } });
    if (!existing) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      await tx.event.delete({ where: { id: existing.id } });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "event.delete",
        entity: "event",
        entityId: existing.id,
        details: { title: existing.title }
      });
    });
    return { deleted: true };
  }

  async feedback(user: SessionUser, query: FeedbackQuery) {
    const branchId = resolveBranchId(user);
    const today = todayISO();
    const from = query.from ?? addDays(today, -89);
    const to = query.to ?? today;
    const where: Prisma.FeedbackWhereInput = {
      branchId,
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.feedback.findMany({
        where,
        include: {
          client: {
            select: { code: true, firstName: true, lastName: true, phone: true, email: true }
          }
        },
        orderBy: { createdAt: "desc" },
        take: 500
      }),
      this.prisma.feedback.count({ where })
    ]);

    const serialized = rows.map(serializeFeedback);
    const sum = serialized.reduce((totalRating, row) => totalRating + (row.rating ?? 0), 0);
    const average = serialized.length ? Number((sum / serialized.length).toFixed(1)) : null;

    return {
      rows: serialized,
      total,
      summary: { count: serialized.length, average },
      from,
      to
    };
  }

  async feedbackCsv(user: SessionUser, query: FeedbackQuery) {
    const result = await this.feedback(user, query);
    const rows = result.rows.map((row) => ({
      id: row.id,
      client_name: [row.first_name, row.last_name].filter(Boolean).join(" "),
      created_at: row.created_at,
      email: row.email ?? "",
      rating: row.rating ?? "",
      body: row.body ?? ""
    }));

    return toCsv(
      [
        { key: "id", label: "Feedback No." },
        { key: "client_name", label: "Customer" },
        { key: "created_at", label: "Date & Time" },
        { key: "email", label: "Customer Email" },
        { key: "rating", label: "Rating" },
        { key: "body", label: "Feedback" }
      ],
      rows
    );
  }
}

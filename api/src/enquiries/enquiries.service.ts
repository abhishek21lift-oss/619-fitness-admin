import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, dateOnly, todayISO } from "../common/dates.js";
import { normalizePhone } from "../common/phone.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { createClientInTx } from "../members/members.service.js";
import {
  clientBaseInclude,
  serializeClient,
  serializeService
} from "../members/members.serializer.js";
import {
  CONVERTIBILITY,
  EMPLOYMENT_STATUSES,
  ENQUIRY_SOURCES,
  FOLLOWUP_RESPONSES,
  type AddFollowupInput,
  type CompleteFollowupInput,
  type CreateEnquiryInput,
  type ListEnquiriesQuery,
  type ListFollowupsQuery,
  type LostEnquiryInput,
  type RescheduleFollowupInput,
  type StandaloneFollowupInput,
  type TransferFollowupsInput
} from "./enquiries.schemas.js";
import {
  enquiryInclude,
  followupInclude,
  serializeEnquiry,
  serializeFollowup
} from "./enquiries.serializer.js";

type Tx = Prisma.TransactionClient;
type Reader = Pick<PrismaService, "enquiry" | "followup">;

type FollowupData = {
  clientId: number;
  enquiryId?: number | null;
  type?: string | null;
  assignedTo?: number | null;
  response?: string | null;
  convertibility?: string | null;
  dueDate?: string | null;
  expectedDate?: string | null;
  expectedAmountPaise?: number | null;
  contactType?: string | null;
  notes?: string | null;
};

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class EnquiriesService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private async assertActiveUser(
    tx: Tx,
    branchId: number,
    id: number | null | undefined,
    field: string
  ) {
    if (id == null) return;
    const found = await tx.user.findFirst({
      where: { id, branchId, isActive: true },
      select: { id: true }
    });
    if (!found) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        [field]: "Choose an active staff member"
      });
    }
  }

  private async enquiryRow(tx: Reader, id: number) {
    const row = await tx.enquiry.findUnique({ where: { id }, include: enquiryInclude });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Enquiry not found.");
    return row;
  }

  private async followupRow(tx: Reader, id: number) {
    const row = await tx.followup.findUnique({ where: { id }, include: followupInclude });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Follow-up not found.");
    return row;
  }

  private async insertFollowup(tx: Tx, user: SessionUser, branchId: number, data: FollowupData) {
    const created = await tx.followup.create({
      data: {
        branchId,
        clientId: data.clientId,
        enquiryId: data.enquiryId ?? null,
        type: text(data.type) ?? "Enquiry",
        assignedTo: data.assignedTo ?? user.id,
        response: text(data.response),
        convertibility: text(data.convertibility),
        expectedDate: data.expectedDate ? dateOnly(data.expectedDate) : null,
        expectedAmountPaise: data.expectedAmountPaise ?? 0,
        dueDate: dateOnly(data.dueDate || todayISO()),
        contactType: text(data.contactType),
        notes: text(data.notes),
        status: "open",
        createdBy: user.id
      }
    });
    if (data.enquiryId) {
      await tx.enquiry.update({
        where: { id: data.enquiryId },
        data: { stage: "tapped" }
      });
    }
    return this.followupRow(tx, created.id);
  }

  async lookups(user: SessionUser) {
    const branchId = this.branchId(user);
    const [staff, trainers, services] = await Promise.all([
      this.prisma.user.findMany({
        where: { branchId, isActive: true },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.user.findMany({
        where: { branchId, isActive: true, role: "trainer" },
        select: { id: true, name: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.service.findMany({
        where: { active: true, OR: [{ branchId }, { branchId: null }] },
        orderBy: { name: "asc" }
      })
    ]);
    return {
      staff,
      trainers,
      services: services.map(serializeService),
      sources: [...ENQUIRY_SOURCES],
      responses: [...FOLLOWUP_RESPONSES],
      convertibility: [...CONVERTIBILITY],
      employment: [...EMPLOYMENT_STATUSES]
    };
  }

  async list(user: SessionUser, query: ListEnquiriesQuery) {
    const where: Prisma.EnquiryWhereInput = { branchId: this.branchId(user) };
    if (query.status && query.status !== "all") where.status = query.status;
    if (query.q) {
      where.OR = [
        { client: { firstName: { contains: query.q, mode: "insensitive" } } },
        { client: { lastName: { contains: query.q, mode: "insensitive" } } },
        { client: { phone: { contains: query.q } } },
        { code: { contains: query.q, mode: "insensitive" } }
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.enquiry.findMany({
        where,
        include: enquiryInclude,
        orderBy: [{ date: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.enquiry.count({ where })
    ]);

    return {
      rows: rows.map(serializeEnquiry),
      total,
      page: query.page,
      limit: query.limit
    };
  }

  async create(user: SessionUser, input: CreateEnquiryInput) {
    const branchId = this.branchId(user);
    const phone = normalizePhone(input.phone);
    if (!phone) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        phone: "Enter a valid mobile number"
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await this.assertActiveUser(tx, branchId, input.handledBy, "handledBy");
      await this.assertActiveUser(tx, branchId, input.assignedTrainerId, "assignedTrainerId");
      await this.assertActiveUser(tx, branchId, input.referralUserId, "referralUserId");
      await this.assertActiveUser(
        tx,
        branchId,
        input.followUp?.assignedTo,
        "followUp.assignedTo"
      );

      let client = await tx.client.findFirst({
        where: { branchId, phone, status: { not: "deleted" } },
        include: clientBaseInclude
      });
      if (!client) {
        client = await createClientInTx(tx, user, branchId, input, "enquiry");
      }

      const enquiryDate = input.date || todayISO();
      const expectedValuePaise = input.expectedValuePaise ?? 0;
      const created = await tx.enquiry.create({
        data: {
          branchId,
          clientId: client.id,
          code: `TMP-${randomUUID()}`,
          date: dateOnly(enquiryDate),
          handledBy: input.handledBy ?? user.id,
          stage: "untapped",
          status: "open",
          sourcePromo: text(input.sourcePromo) ?? client.sourcePromo ?? "Unknown",
          sourceEnquiry: text(input.sourceEnquiry) ?? client.sourceEnquiry,
          interestedServices: JSON.stringify(input.interestedServiceIds ?? []),
          expectedValuePaise,
          notes: text(input.notes)
        }
      });
      const code = `ENQ-${100000000 + created.id}`;
      await tx.enquiry.update({ where: { id: created.id }, data: { code } });

      const followup = await this.insertFollowup(tx, user, branchId, {
        clientId: client.id,
        enquiryId: created.id,
        type: "Enquiry",
        assignedTo: input.followUp?.assignedTo ?? input.handledBy ?? user.id,
        response: input.followUp?.response ?? "Follow up Again",
        convertibility: input.followUp?.convertibility ?? "Warm",
        dueDate: input.followUp?.dueDate || todayISO(),
        expectedDate: input.followUp?.expectedDate,
        expectedAmountPaise: input.followUp?.expectedAmountPaise ?? expectedValuePaise,
        contactType: input.followUp?.contactType ?? "Phone",
        notes: input.followUp?.notes ?? text(input.notes)
      });

      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "enquiry.create",
        entity: "enquiry",
        entityId: created.id,
        details: { code, clientId: client.id, followupId: followup.id }
      });

      const enquiry = await this.enquiryRow(tx, created.id);
      return {
        client: serializeClient(client, null),
        enquiry: serializeEnquiry(enquiry),
        followup: serializeFollowup(followup)
      };
    });
  }

  async lost(user: SessionUser, id: number, input: LostEnquiryInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.enquiry.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Enquiry not found.");
      const reason = text(input.reason);
      await tx.enquiry.update({
        where: { id },
        data: { status: "lost", ...(reason ? { notes: reason } : {}) }
      });
      await tx.followup.updateMany({
        where: { enquiryId: id, branchId, status: "open" },
        data: { status: "closed" }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "enquiry.lost",
        entity: "enquiry",
        entityId: id,
        details: { reason: reason ?? "" }
      });
      return { enquiry: serializeEnquiry(await this.enquiryRow(tx, id)) };
    });
  }

  async remove(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.enquiry.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Enquiry not found.");
      await tx.enquiry.update({ where: { id }, data: { status: "deleted" } });
      await tx.followup.updateMany({
        where: { enquiryId: id, branchId, status: "open" },
        data: { status: "closed" }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "enquiry.delete",
        entity: "enquiry",
        entityId: id
      });
      return { enquiry: serializeEnquiry(await this.enquiryRow(tx, id)) };
    });
  }

  async addFollowup(user: SessionUser, enquiryId: number, input: AddFollowupInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const enquiry = await tx.enquiry.findFirst({ where: { id: enquiryId, branchId } });
      if (!enquiry) throw new ApiError(404, "NOT_FOUND", "Enquiry not found.");
      await this.assertActiveUser(tx, branchId, input.assignedTo, "assignedTo");
      const followup = await this.insertFollowup(tx, user, branchId, {
        clientId: enquiry.clientId,
        enquiryId: enquiry.id,
        type: "Enquiry",
        assignedTo: input.assignedTo ?? user.id,
        response: input.response ?? "Follow up Again",
        convertibility: input.convertibility ?? "Warm",
        dueDate: input.dueDate || todayISO(),
        expectedDate: input.expectedDate,
        expectedAmountPaise: input.expectedAmountPaise ?? enquiry.expectedValuePaise,
        contactType: input.contactType ?? "Phone",
        notes: input.notes
      });
      return { followup: serializeFollowup(followup) };
    });
  }

  async listFollowups(user: SessionUser, query: ListFollowupsQuery) {
    const branchId = this.branchId(user);
    const today = todayISO();
    const base: Prisma.FollowupWhereInput = { branchId };

    const filter: Prisma.FollowupWhereInput = {
      ...base,
      status: ["done", "closed"].includes(query.tab) ? query.tab : "open"
    };
    if (query.staffId) filter.assignedTo = query.staffId;
    const dueDate: Prisma.DateTimeFilter = {};
    if (query.tab === "due") dueDate.lte = dateOnly(today);
    if (query.tab === "missed") dueDate.lt = dateOnly(today);
    if (query.from) dueDate.gte = dateOnly(query.from);
    if (query.to) dueDate.lte = dateOnly(query.to);
    if (Object.keys(dueDate).length > 0) filter.dueDate = dueDate;
    if (query.tab === "expected") filter.expectedDate = { not: null };
    if (query.q) {
      filter.client = {
        OR: [
          { firstName: { contains: query.q, mode: "insensitive" } },
          { lastName: { contains: query.q, mode: "insensitive" } },
          { phone: { contains: query.q } },
          { code: { contains: query.q, mode: "insensitive" } }
        ]
      };
    }

    const [rows, open, due, missed, done, closed, expected] = await Promise.all([
      this.prisma.followup.findMany({
        where: filter,
        include: followupInclude,
        orderBy: [{ dueDate: "asc" }, { id: "desc" }]
      }),
      this.prisma.followup.count({ where: { ...base, status: "open" } }),
      this.prisma.followup.count({
        where: { ...base, status: "open", dueDate: { lte: dateOnly(today) } }
      }),
      this.prisma.followup.count({
        where: { ...base, status: "open", dueDate: { lt: dateOnly(today) } }
      }),
      this.prisma.followup.count({ where: { ...base, status: "done" } }),
      this.prisma.followup.count({ where: { ...base, status: "closed" } }),
      this.prisma.followup.count({
        where: { ...base, status: "open", expectedDate: { not: null } }
      })
    ]);

    rows.sort(
      (left, right) =>
        (left.status === "open" ? 0 : 1) - (right.status === "open" ? 0 : 1)
    );

    return {
      rows: rows.map(serializeFollowup),
      counts: { open, due, missed, done, closed, expected },
      tab: query.tab
    };
  }

  async completeFollowup(user: SessionUser, id: number, input: CompleteFollowupInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.followup.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Follow-up not found.");
      await tx.followup.update({
        where: { id },
        data: {
          status: input.outcome === "closed" ? "closed" : "done",
          completedAt: new Date(),
          ...(input.response !== undefined ? { response: text(input.response) } : {}),
          ...(input.notes !== undefined ? { notes: text(input.notes) } : {})
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "followup.complete",
        entity: "followup",
        entityId: id,
        details: { outcome: input.outcome ?? "done" }
      });
      return { followup: serializeFollowup(await this.followupRow(tx, id)) };
    });
  }

  async rescheduleFollowup(user: SessionUser, id: number, input: RescheduleFollowupInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.followup.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Follow-up not found.");
      const dueDate = input.dueDate || addDays(todayISO(), 1);
      await tx.followup.update({
        where: { id },
        data: { dueDate: dateOnly(dueDate), status: "open", completedAt: null }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "followup.reschedule",
        entity: "followup",
        entityId: id,
        details: { dueDate }
      });
      return { followup: serializeFollowup(await this.followupRow(tx, id)) };
    });
  }

  async transferFollowups(user: SessionUser, input: TransferFollowupsInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      await this.assertActiveUser(tx, branchId, input.assignedTo, "assignedTo");
      const result = await tx.followup.updateMany({
        where: { id: { in: input.ids }, branchId, status: "open" },
        data: { assignedTo: input.assignedTo }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "followup.transfer",
        entity: "followup",
        details: { ids: input.ids, to: input.assignedTo, moved: result.count }
      });
      return { moved: result.count };
    });
  }

  async addStandaloneFollowup(user: SessionUser, input: StandaloneFollowupInput) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const client = input.clientId
        ? await tx.client.findFirst({ where: { id: input.clientId, branchId } })
        : input.clientCode
          ? await tx.client.findFirst({
              where: { code: input.clientCode.trim(), branchId }
            })
          : null;
      if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
      await this.assertActiveUser(tx, branchId, input.assignedTo, "assignedTo");
      const followup = await this.insertFollowup(tx, user, branchId, {
        clientId: client.id,
        type: input.type,
        assignedTo: input.assignedTo ?? user.id,
        response: input.response,
        convertibility: input.convertibility,
        dueDate: input.dueDate || todayISO(),
        expectedDate: input.expectedDate,
        expectedAmountPaise: input.expectedAmountPaise,
        contactType: input.contactType ?? "Phone",
        notes: input.notes
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "followup.create",
        entity: "followup",
        entityId: followup.id,
        details: { clientId: client.id }
      });
      return { followup: serializeFollowup(followup) };
    });
  }

  async tapFollowup(user: SessionUser, id: number) {
    const branchId = this.branchId(user);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.followup.findFirst({ where: { id, branchId } });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Follow-up not found.");
      if (existing.enquiryId) {
        await tx.enquiry.update({
          where: { id: existing.enquiryId },
          data: { stage: "tapped" }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "followup.tap",
        entity: "followup",
        entityId: id
      });
      return { followup: serializeFollowup(await this.followupRow(tx, id)) };
    });
  }
}

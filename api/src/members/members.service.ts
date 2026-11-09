import { randomUUID } from "node:crypto";
import { access, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Injectable } from "@nestjs/common";
import { ApiError } from "../common/api-error.js";
import { dateOnly } from "../common/dates.js";
import { writeAudit } from "../common/audit.js";
import { normalizePhone } from "../common/phone.js";
import { loadEnv } from "../config/env.js";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../db/prisma.service.js";
import {
  MEDICAL_QUESTIONS,
  type CreateMemberInput,
  type ListMembersQuery,
  type UpdateMemberInput
} from "./members.schemas.js";
import {
  clientBaseInclude,
  clientListInclude,
  documentInclude,
  serializeClient,
  serializeDocument,
  serializePlan,
  serializeService,
  serializeSubscription,
  subscriptionInclude,
  type ClientBase
} from "./members.serializer.js";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const UPLOAD_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf"
};

function text(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function email(value: string | null | undefined): string | null {
  const cleaned = text(value);
  return cleaned ? cleaned : null;
}

function emergencyCreateData(input: CreateMemberInput) {
  const parts = [text(input.emergencyFirstName), text(input.emergencyLastName)].filter(
    (part): part is string => Boolean(part)
  );
  const name = text(input.emergencyName) ?? (parts.length > 0 ? parts.join(" ") : null);
  const phone = normalizePhone(input.emergencyPhone) || null;
  const mail = email(input.emergencyEmail);
  const relationship = text(input.emergencyRelationship);
  if (!name && !phone && !mail && !relationship) return null;
  return { name, phone, email: mail, relationship };
}

const emergencyKeys = [
  "emergencyName",
  "emergencyFirstName",
  "emergencyLastName",
  "emergencyPhone",
  "emergencyEmail",
  "emergencyRelationship"
] as const;

export async function createClientInTx(
  tx: Prisma.TransactionClient,
  user: SessionUser,
  branchId: number,
  input: CreateMemberInput,
  status = "enquiry"
): Promise<ClientBase> {
  const created = await tx.client.create({
    data: {
      branchId,
      code: `TMP-${randomUUID()}`,
      firstName: input.firstName.trim(),
      lastName: text(input.lastName),
      email: email(input.email),
      phone: normalizePhone(input.phone),
      altPhone: normalizePhone(input.altPhone) || null,
      dob: input.dob ? dateOnly(input.dob) : null,
      gender: input.gender ? input.gender : null,
      address1: text(input.address1),
      address2: text(input.address2),
      city: text(input.city),
      state: text(input.state),
      country: text(input.country) ?? "India",
      pincode: text(input.pincode),
      company: text(input.company),
      gstNo: text(input.gstNo),
      aadhaar: text(input.aadhaar),
      pan: text(input.pan),
      sourcePromo: text(input.sourcePromo) ?? "Unknown",
      sourceEnquiry: text(input.sourceEnquiry),
      employmentStatus: text(input.employmentStatus),
      occupation: text(input.occupation),
      assignedTrainerId: input.assignedTrainerId ?? null,
      referralType: text(input.referralType),
      referralUserId: input.referralUserId ?? null,
      referralName: text(input.referralName),
      referralClientId: input.referralClientId ?? null,
      notes: text(input.notes),
      status
    }
  });

  const updated = await tx.client.update({
    where: { id: created.id },
    data: { code: `YDL-${100000000 + created.id}` }
  });

  const emergency = emergencyCreateData(input);
  if (emergency) {
    await tx.emergencyContact.create({ data: { clientId: created.id, ...emergency } });
  }

  await writeAudit(tx, {
    branchId,
    userId: user.id,
    action: "client.create",
    entity: "client",
    entityId: created.id,
    details: { code: updated.code }
  });

  return tx.client.findUniqueOrThrow({
    where: { id: created.id },
    include: clientBaseInclude
  });
}

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  private trainerScope(user: SessionUser): Prisma.ClientWhereInput {
    return user.role === "trainer" ? { assignedTrainerId: user.id } : {};
  }

  private async findScopedClient(user: SessionUser, id: number) {
    const client = await this.prisma.client.findFirst({
      where: { id, branchId: this.branchId(user), ...this.trainerScope(user) },
      include: clientBaseInclude
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");
    return client;
  }

  async lookups(user: SessionUser) {
    const branchId = this.branchId(user);
    const [users, trainers, plans, services] = await Promise.all([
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
      this.prisma.membershipPlan.findMany({
        where: { branchId, active: true },
        orderBy: [{ sequence: "asc" }, { id: "asc" }]
      }),
      this.prisma.service.findMany({
        where: { active: true, OR: [{ branchId }, { branchId: null }] },
        orderBy: { name: "asc" }
      })
    ]);
    return {
      users,
      trainers,
      plans: plans.map(serializePlan),
      services: services.map(serializeService)
    };
  }

  async list(user: SessionUser, query: ListMembersQuery) {
    const where: Prisma.ClientWhereInput = {
      branchId: this.branchId(user),
      ...this.trainerScope(user)
    };
    if (query.status && query.status !== "all") where.status = query.status;
    if (query.q) {
      where.OR = [
        { firstName: { contains: query.q, mode: "insensitive" } },
        { lastName: { contains: query.q, mode: "insensitive" } },
        { phone: { contains: query.q } },
        { code: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } }
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        include: clientListInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.client.count({ where })
    ]);

    return {
      rows: rows.map((row) => serializeClient(row, row.subscriptions[0] ?? null)),
      total,
      page: query.page,
      limit: query.limit
    };
  }

  async detail(user: SessionUser, id: number) {
    const client = await this.prisma.client.findFirst({
      where: { id, branchId: this.branchId(user), ...this.trainerScope(user) },
      include: {
        ...clientBaseInclude,
        subscriptions: {
          include: subscriptionInclude,
          orderBy: [{ startDate: "desc" }, { id: "desc" }]
        }
      }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    const latest = client.subscriptions.reduce<(typeof client.subscriptions)[number] | null>(
      (best, subscription) => (!best || subscription.endDate > best.endDate ? subscription : best),
      null
    );

    return {
      member: serializeClient(client, latest),
      subscriptions: client.subscriptions.map(serializeSubscription)
    };
  }

  async create(user: SessionUser, input: CreateMemberInput) {
    const branchId = this.branchId(user);
    const phone = normalizePhone(input.phone);
    if (!phone) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        phone: "Enter a valid mobile number"
      });
    }

    const client = await this.prisma.$transaction(async (tx) => {
      const duplicate = await tx.client.findFirst({
        where: { branchId, phone, status: { not: "deleted" } },
        select: { id: true }
      });
      if (duplicate) {
        throw new ApiError(
          409,
          "DUPLICATE_PHONE",
          "A client with this mobile number already exists",
          { existingId: String(duplicate.id) }
        );
      }

      return createClientInTx(tx, user, branchId, input, "enquiry");
    });

    return serializeClient(client, null);
  }

  async update(user: SessionUser, id: number, input: UpdateMemberInput) {
    const branchId = this.branchId(user);
    await this.findScopedClient(user, id);

    const client = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.ClientUncheckedUpdateInput = {};

      if (input.firstName !== undefined) {
        const firstName = input.firstName.trim();
        if (!firstName) {
          throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
            firstName: "First name is required"
          });
        }
        data.firstName = firstName;
      }
      if (input.phone !== undefined) {
        const phone = normalizePhone(input.phone);
        if (!phone) {
          throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
            phone: "Enter a valid mobile number"
          });
        }
        data.phone = phone;
      }
      if (input.lastName !== undefined) data.lastName = text(input.lastName);
      if (input.email !== undefined) data.email = email(input.email);
      if (input.altPhone !== undefined) data.altPhone = normalizePhone(input.altPhone) || null;
      if (input.dob !== undefined) data.dob = input.dob ? dateOnly(input.dob) : null;
      if (input.gender !== undefined) data.gender = input.gender ? input.gender : null;
      if (input.address1 !== undefined) data.address1 = text(input.address1);
      if (input.address2 !== undefined) data.address2 = text(input.address2);
      if (input.city !== undefined) data.city = text(input.city);
      if (input.state !== undefined) data.state = text(input.state);
      if (input.country !== undefined) data.country = text(input.country);
      if (input.pincode !== undefined) data.pincode = text(input.pincode);
      if (input.company !== undefined) data.company = text(input.company);
      if (input.gstNo !== undefined) data.gstNo = text(input.gstNo);
      if (input.aadhaar !== undefined) data.aadhaar = text(input.aadhaar);
      if (input.pan !== undefined) data.pan = text(input.pan);
      if (input.sourcePromo !== undefined) data.sourcePromo = text(input.sourcePromo);
      if (input.sourceEnquiry !== undefined) data.sourceEnquiry = text(input.sourceEnquiry);
      if (input.employmentStatus !== undefined) {
        data.employmentStatus = text(input.employmentStatus);
      }
      if (input.occupation !== undefined) data.occupation = text(input.occupation);
      if (input.assignedTrainerId !== undefined) {
        data.assignedTrainerId = input.assignedTrainerId ?? null;
      }
      if (input.referralType !== undefined) data.referralType = text(input.referralType);
      if (input.referralUserId !== undefined) data.referralUserId = input.referralUserId ?? null;
      if (input.referralName !== undefined) data.referralName = text(input.referralName);
      if (input.referralClientId !== undefined) {
        data.referralClientId = input.referralClientId ?? null;
      }
      if (input.notes !== undefined) data.notes = text(input.notes);

      await tx.client.update({ where: { id }, data });

      if (emergencyKeys.some((key) => input[key] !== undefined)) {
        const current = await tx.emergencyContact.findFirst({
          where: { clientId: id },
          orderBy: { id: "desc" }
        });
        const patch: {
          name?: string | null;
          phone?: string | null;
          email?: string | null;
          relationship?: string | null;
        } = {};
        if (input.emergencyName !== undefined) {
          patch.name = text(input.emergencyName);
        } else if (
          input.emergencyFirstName !== undefined ||
          input.emergencyLastName !== undefined
        ) {
          const parts = [text(input.emergencyFirstName), text(input.emergencyLastName)].filter(
            (part): part is string => Boolean(part)
          );
          patch.name = parts.length > 0 ? parts.join(" ") : null;
        }
        if (input.emergencyPhone !== undefined) {
          patch.phone = normalizePhone(input.emergencyPhone) || null;
        }
        if (input.emergencyEmail !== undefined) patch.email = email(input.emergencyEmail);
        if (input.emergencyRelationship !== undefined) {
          patch.relationship = text(input.emergencyRelationship);
        }

        if (current) {
          await tx.emergencyContact.update({ where: { id: current.id }, data: patch });
        } else {
          await tx.emergencyContact.create({ data: { clientId: id, ...patch } });
        }
      }

      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "client.update",
        entity: "client",
        entityId: id
      });

      return tx.client.findUniqueOrThrow({
        where: { id },
        include: clientBaseInclude
      });
    });

    return serializeClient(client, null);
  }

  async birthdays(user: SessionUser, month: string) {
    const branchId = this.branchId(user);
    const monthNumber = Number(month);
    const trainer = user.role === "trainer" ? user.id : null;

    const ids = await this.prisma.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM clients
      WHERE branch_id = ${branchId}
        AND dob IS NOT NULL
        AND EXTRACT(MONTH FROM dob) = ${monthNumber}
        AND (${trainer}::int IS NULL OR assigned_trainer_id = ${trainer}::int)
      ORDER BY EXTRACT(DAY FROM dob), first_name
    `;

    const rows = await this.prisma.client.findMany({
      where: { id: { in: ids.map((row) => row.id) } },
      include: clientListInclude
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return {
      month,
      rows: ids
        .map((row) => byId.get(row.id))
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
        .map((row) => serializeClient(row, row.subscriptions[0] ?? null))
    };
  }

  async medical(user: SessionUser, id: number) {
    await this.findScopedClient(user, id);
    const rows = await this.prisma.clientMedical.findMany({
      where: { clientId: id },
      orderBy: { id: "asc" }
    });
    return {
      questions: MEDICAL_QUESTIONS.map((question) => ({ ...question })),
      answers: Object.fromEntries(rows.map((row) => [row.questionKey, row.answer])),
      notes: rows[0]?.notes ?? null
    };
  }

  async saveMedical(
    user: SessionUser,
    id: number,
    input: { answers: Record<string, boolean | undefined>; notes?: string | null }
  ) {
    await this.findScopedClient(user, id);
    const keys = MEDICAL_QUESTIONS.map((question) => question.key);
    const supplied = keys.filter((key) => input.answers[key] !== undefined);
    const notes = text(input.notes);

    await this.prisma.$transaction(async (tx) => {
      await tx.clientMedical.deleteMany({
        where: { clientId: id, questionKey: { notIn: [...supplied] } }
      });
      for (const key of supplied) {
        await tx.clientMedical.upsert({
          where: { clientId_questionKey: { clientId: id, questionKey: key } },
          create: {
            clientId: id,
            questionKey: key,
            answer: Boolean(input.answers[key]),
            notes
          },
          update: { answer: Boolean(input.answers[key]), notes }
        });
      }
      await writeAudit(tx, {
        branchId: this.branchId(user),
        userId: user.id,
        action: "client.medical",
        entity: "client",
        entityId: id
      });
    });

    return this.medical(user, id);
  }

  async documents(user: SessionUser, id: number) {
    await this.findScopedClient(user, id);
    const rows = await this.prisma.document.findMany({
      where: { clientId: id },
      include: documentInclude,
      orderBy: { id: "desc" }
    });
    return { rows: rows.map(serializeDocument) };
  }

  async addDocument(
    user: SessionUser,
    id: number,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    name?: string
  ) {
    await this.findScopedClient(user, id);
    const extension = file ? UPLOAD_MIME_EXTENSIONS[file.mimetype] : undefined;
    if (!file || !file.size || !extension) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        file: "Choose a JPG, PNG, WebP or PDF file up to 5 MB"
      });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed", {
        file: "Maximum size is 5 MB"
      });
    }

    const storageKey = `members/${id}/${randomUUID()}${extension}`;
    const absolutePath = join(this.uploadRoot(), storageKey);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, file.buffer);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const document = await tx.document.create({
          data: {
            clientId: id,
            name: (text(name) ?? file.originalname).slice(0, 255),
            storageKey,
            uploadedBy: user.id
          },
          include: documentInclude
        });
        await writeAudit(tx, {
          branchId: this.branchId(user),
          userId: user.id,
          action: "client.document.add",
          entity: "document",
          entityId: document.id,
          details: { clientId: id, storageKey }
        });
        return serializeDocument(document);
      });
    } catch (error) {
      await rm(absolutePath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async documentFile(user: SessionUser, id: number, documentId: number) {
    await this.findScopedClient(user, id);
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, clientId: id },
      include: documentInclude
    });
    if (!document) throw new ApiError(404, "NOT_FOUND", "Document not found.");
    if (!document.storageKey) {
      throw new ApiError(404, "NOT_FOUND", "Document file is not available.");
    }
    const absolutePath = resolve(this.uploadRoot(), document.storageKey);
    try {
      await access(absolutePath);
    } catch {
      throw new ApiError(404, "NOT_FOUND", "Document file is not available.");
    }
    return { document: serializeDocument(document), absolutePath };
  }

  async deleteDocument(user: SessionUser, id: number, documentId: number) {
    await this.findScopedClient(user, id);
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, clientId: id }
    });
    if (!document) throw new ApiError(404, "NOT_FOUND", "Document not found.");

    await this.prisma.$transaction(async (tx) => {
      await tx.document.delete({ where: { id: document.id } });
      await writeAudit(tx, {
        branchId: this.branchId(user),
        userId: user.id,
        action: "client.document.delete",
        entity: "document",
        entityId: document.id,
        details: { clientId: id }
      });
    });

    if (document.storageKey) {
      await rm(resolve(this.uploadRoot(), document.storageKey), { force: true }).catch(
        () => undefined
      );
    }
  }

  async referrals(user: SessionUser, query: { q?: string }) {
    const where: Prisma.ClientWhereInput = {
      branchId: this.branchId(user),
      ...this.trainerScope(user),
      OR: [
        { referralClientId: { not: null } },
        { referralUserId: { not: null } },
        { referralName: { not: null } }
      ]
    };
    if (query.q) {
      where.AND = [
        {
          OR: [
            { firstName: { contains: query.q, mode: "insensitive" } },
            { lastName: { contains: query.q, mode: "insensitive" } },
            { phone: { contains: query.q } },
            { code: { contains: query.q, mode: "insensitive" } }
          ]
        }
      ];
    }

    const rows = await this.prisma.client.findMany({
      where,
      include: clientListInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
    return {
      rows: rows.map((row) => serializeClient(row, row.subscriptions[0] ?? null))
    };
  }

  private uploadRoot(): string {
    return resolve(loadEnv().UPLOAD_DIR);
  }
}

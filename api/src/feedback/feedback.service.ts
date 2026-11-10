import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, kolkataDayEnd, kolkataDayStart, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  type ClassFeedbackQuery,
  type CreateClassFeedbackInput,
  type CreateSessionFeedbackInput,
  type SessionFeedbackQuery,
  type SessionFeedbackStatusInput
} from "./feedback.schemas.js";
import {
  classFeedbackInclude,
  serializeClassFeedback,
  serializeSessionFeedback,
  sessionFeedbackInclude
} from "./feedback.serializer.js";

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

function window(query: { from?: string; to?: string }): { from: string; to: string } {
  const from = query.from ?? addDays(todayISO(), -30);
  const to = query.to ?? todayISO();
  if (from > to) throw invalid({ to: "To date must be on or after the from date" });
  return { from, to };
}

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  private branchId(user: SessionUser): number {
    return resolveBranchId(user);
  }

  async listClassFeedback(user: SessionUser, query: ClassFeedbackQuery) {
    const branchId = this.branchId(user);
    const { from, to } = window(query);

    const where: Prisma.ClassFeedbackWhereInput = {
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) },
      OR: [{ client: { branchId } }, { session: { batch: { branchId } } }]
    };
    if (query.sessionId) where.sessionId = query.sessionId;
    if (query.clientId) where.clientId = query.clientId;

    const rows = await this.prisma.classFeedback.findMany({
      where,
      include: classFeedbackInclude,
      orderBy: { createdAt: "desc" }
    });
    return { rows: rows.map(serializeClassFeedback), from, to };
  }

  async createClassFeedback(user: SessionUser, input: CreateClassFeedbackInput) {
    const branchId = this.branchId(user);

    const session = await this.prisma.classSession.findFirst({
      where: { id: input.sessionId, batch: { branchId } },
      select: { id: true }
    });
    if (!session) throw new ApiError(404, "NOT_FOUND", "Class session not found.");

    const client = await this.prisma.client.findFirst({
      where: { id: input.clientId, branchId },
      select: { id: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.classFeedback.create({
        data: {
          sessionId: session.id,
          clientId: client.id,
          rating: input.rating ?? 5,
          comments: input.comments?.trim() || null
        },
        include: classFeedbackInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "class_feedback.create",
        entity: "class_feedback",
        entityId: row.id,
        details: { sessionId: session.id, clientId: client.id }
      });
      return row;
    });

    return { feedback: serializeClassFeedback(created) };
  }

  async listSessionFeedback(user: SessionUser, query: SessionFeedbackQuery) {
    const branchId = this.branchId(user);
    const { from, to } = window(query);

    const where: Prisma.SessionFeedbackWhereInput = {
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) },
      OR: [
        { client: { branchId } },
        { subscription: { branchId } },
        { trainer: { branchId } }
      ]
    };
    if (query.status) where.status = query.status;
    if (query.trainerId) where.trainerId = query.trainerId;

    const rows = await this.prisma.sessionFeedback.findMany({
      where,
      include: sessionFeedbackInclude,
      orderBy: { createdAt: "desc" }
    });
    return { rows: rows.map(serializeSessionFeedback), from, to };
  }

  async createSessionFeedback(user: SessionUser, input: CreateSessionFeedbackInput) {
    const branchId = this.branchId(user);

    const client = await this.prisma.client.findFirst({
      where: { id: input.clientId, branchId },
      select: { id: true }
    });
    if (!client) throw new ApiError(404, "NOT_FOUND", "Member not found.");

    if (input.trainerId) {
      const trainer = await this.prisma.user.findFirst({
        where: { id: input.trainerId, branchId },
        select: { id: true }
      });
      if (!trainer) throw new ApiError(404, "NOT_FOUND", "Trainer not found.");
    }

    if (input.subscriptionId) {
      const subscription = await this.prisma.subscription.findFirst({
        where: { id: input.subscriptionId, branchId },
        select: { id: true }
      });
      if (!subscription) throw new ApiError(404, "NOT_FOUND", "Subscription not found.");
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.sessionFeedback.create({
        data: {
          clientId: client.id,
          trainerId: input.trainerId ?? null,
          subscriptionId: input.subscriptionId ?? null,
          rating: input.rating ?? 5,
          comments: input.comments?.trim() || null,
          status: "open"
        },
        include: sessionFeedbackInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "session_feedback.create",
        entity: "session_feedback",
        entityId: row.id,
        details: { clientId: client.id, trainerId: input.trainerId ?? null }
      });
      return row;
    });

    return { feedback: serializeSessionFeedback(created) };
  }

  async setSessionFeedbackStatus(
    user: SessionUser,
    id: number,
    input: SessionFeedbackStatusInput
  ) {
    const branchId = this.branchId(user);

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.sessionFeedback.findFirst({
        where: { id, client: { branchId } },
        select: { id: true }
      });
      if (!existing) throw new ApiError(404, "NOT_FOUND", "Feedback not found.");

      const row = await tx.sessionFeedback.update({
        where: { id: existing.id },
        data: { status: input.status },
        include: sessionFeedbackInclude
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "session_feedback.status",
        entity: "session_feedback",
        entityId: row.id,
        details: { status: input.status }
      });
      return row;
    });

    return { feedback: serializeSessionFeedback(updated) };
  }
}

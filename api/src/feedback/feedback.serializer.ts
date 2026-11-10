import { isoDate } from "../common/dates.js";
import type { Prisma } from "../generated/prisma/client.js";

export const classFeedbackInclude = {
  client: { select: { code: true, firstName: true, lastName: true } },
  session: { select: { date: true, batch: { select: { name: true } } } }
} satisfies Prisma.ClassFeedbackInclude;

export const sessionFeedbackInclude = {
  client: { select: { code: true, firstName: true, lastName: true } },
  trainer: { select: { name: true } }
} satisfies Prisma.SessionFeedbackInclude;

export type ClassFeedbackWithRelations = Prisma.ClassFeedbackGetPayload<{
  include: typeof classFeedbackInclude;
}>;
export type SessionFeedbackWithRelations = Prisma.SessionFeedbackGetPayload<{
  include: typeof sessionFeedbackInclude;
}>;

export function serializeClassFeedback(row: ClassFeedbackWithRelations) {
  return {
    id: row.id,
    session_id: row.sessionId,
    client_id: row.clientId,
    rating: row.rating,
    comments: row.comments,
    created_at: row.createdAt.toISOString(),
    client_code: row.client?.code ?? null,
    first_name: row.client?.firstName ?? null,
    last_name: row.client?.lastName ?? null,
    session_date: row.session ? isoDate(row.session.date) : null,
    batch_name: row.session?.batch.name ?? null
  };
}

export function serializeSessionFeedback(row: SessionFeedbackWithRelations) {
  return {
    id: row.id,
    subscription_id: row.subscriptionId,
    trainer_id: row.trainerId,
    client_id: row.clientId,
    rating: row.rating,
    comments: row.comments,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    client_code: row.client?.code ?? null,
    first_name: row.client?.firstName ?? null,
    last_name: row.client?.lastName ?? null,
    trainer_name: row.trainer?.name ?? null
  };
}

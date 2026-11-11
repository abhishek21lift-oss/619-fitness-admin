import { isoDate } from "../common/dates.js";
import type {
  Equipment,
  Event,
  Feedback,
  Notice,
  Rule
} from "../generated/prisma/client.js";

type FeedbackWithClient = Feedback & {
  client: {
    code: string;
    firstName: string;
    lastName: string | null;
    phone: string;
    email: string | null;
  } | null;
};

export function serializeEquipment(row: Equipment) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    serial_number: row.serialNumber,
    purchase_date: row.purchaseDate ? isoDate(row.purchaseDate) : null,
    status: row.status,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeNotice(row: Notice) {
  return {
    id: row.id,
    branch_id: row.branchId,
    title: row.title,
    description: row.description,
    audience: row.audience,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeRule(row: Rule) {
  return {
    id: row.id,
    branch_id: row.branchId,
    title: row.title,
    description: row.description,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeEvent(row: Event) {
  return {
    id: row.id,
    branch_id: row.branchId,
    title: row.title,
    event_date: row.eventDate ? isoDate(row.eventDate) : null,
    type: row.type,
    wish_text: row.wishText,
    description: row.description,
    active: row.active,
    created_at: row.createdAt.toISOString()
  };
}

export function serializeFeedback(row: FeedbackWithClient) {
  return {
    id: row.id,
    client_id: row.clientId,
    client_code: row.client?.code ?? null,
    first_name: row.client?.firstName ?? null,
    last_name: row.client?.lastName ?? null,
    phone: row.client?.phone ?? null,
    email: row.client?.email ?? null,
    rating: row.rating,
    body: row.body,
    created_at: row.createdAt.toISOString()
  };
}

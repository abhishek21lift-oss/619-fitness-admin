import type { Message } from "../generated/prisma/client.js";

export type MessageJson = {
  id: number;
  branch_id: number | null;
  channel: string;
  client_id: number | null;
  recipient: string | null;
  subject: string | null;
  body: string | null;
  status: string;
  provider: string | null;
  related_type: string | null;
  related_id: number | null;
  error: string | null;
  sent_at: string | null;
  created_at: string;
};

export function serializeMessage(row: Message): MessageJson {
  return {
    id: row.id,
    branch_id: row.branchId,
    channel: row.channel,
    client_id: row.clientId,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    status: row.status,
    provider: row.provider,
    related_type: row.relatedType,
    related_id: row.relatedId,
    error: row.error,
    sent_at: row.sentAt ? row.sentAt.toISOString() : null,
    created_at: row.createdAt.toISOString()
  };
}

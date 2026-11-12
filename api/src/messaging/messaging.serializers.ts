import type { SmsRecharge } from "../generated/prisma/client.js";

export { serializeMessage } from "../notifications/notifications.serializer.js";

export function serializeRecharge(row: SmsRecharge) {
  return {
    id: row.id,
    credits: row.credits,
    amount_paise: row.amountPaise,
    reference: row.reference,
    created_at: row.createdAt.toISOString()
  };
}

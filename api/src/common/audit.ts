import type { Prisma } from "../generated/prisma/client.js";

export type AuditInput = {
  branchId: number | null;
  userId: number | null;
  action: string;
  entity?: string;
  entityId?: number;
  details?: Record<string, unknown>;
};

export async function writeAudit(tx: Prisma.TransactionClient, input: AuditInput): Promise<void> {
  await tx.auditLog.create({
    data: {
      branchId: input.branchId,
      userId: input.userId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      detailsJson: (input.details ?? {}) as Prisma.InputJsonValue
    }
  });
}

import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import { serializeMessage } from "./notifications.serializer.js";
import {
  NOTIFICATION_GROUPS,
  type NotificationInput
} from "./notifications.schemas.js";
import { findRecipients } from "./recipients.js";
import { deliveryMode, providerName } from "../messaging/delivery.js";

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const [services, recent] = await Promise.all([
      this.prisma.service.findMany({
        where: { branchId, active: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" }
      }),
      this.prisma.message.findMany({
        where: { branchId, channel: "notification" },
        orderBy: { id: "desc" },
        take: 20
      })
    ]);

    return {
      groups: NOTIFICATION_GROUPS.map((group) => ({ ...group })),
      services,
      recent: recent.map(serializeMessage),
      delivery: deliveryMode()
    };
  }

  async queue(user: SessionUser, input: NotificationInput) {
    const branchId = resolveBranchId(user);

    if (input.serviceId !== undefined) {
      const service = await this.prisma.service.findFirst({
        where: { id: input.serviceId, branchId, active: true },
        select: { id: true }
      });
      if (!service) throw invalid({ serviceId: "Service not found" });
    }

    const recipients = await findRecipients(
      this.prisma,
      branchId,
      input.group,
      input.serviceId
    );

    await this.prisma.$transaction(async (tx) => {
      if (recipients.length > 0) {
        await tx.message.createMany({
          data: recipients.map((client) => ({
            branchId,
            channel: "notification",
            clientId: client.id,
            recipient: client.phone,
            subject: input.title,
            body: input.body.replace(/\{\{\s*name\s*\}\}/gi, client.firstName || "member"),
            status: "queued",
            provider: providerName(),
            relatedType: "notification",
            createdBy: user.id
          }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "notification.queue",
        entity: "message",
        details: { group: input.group, serviceId: input.serviceId ?? null, count: recipients.length }
      });
    });

    return { queued: recipients.length };
  }
}

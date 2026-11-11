import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import { Prisma } from "../generated/prisma/client.js";
import { serializeMessage } from "./notifications.serializer.js";
import {
  NOTIFICATION_GROUPS,
  type NotificationInput
} from "./notifications.schemas.js";

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

function recipientConditions(
  branchId: number,
  group: NotificationInput["group"],
  serviceId?: number
): Prisma.Sql[] {
  const conditions = [
    Prisma.sql`c.branch_id = ${branchId}`,
    Prisma.sql`c.status <> 'deleted'`
  ];

  if (group === "male_enquiries" || group === "female_enquiries") {
    conditions.push(Prisma.sql`c.status = 'enquiry'`);
    conditions.push(Prisma.sql`c.gender = ${group === "male_enquiries" ? "Male" : "Female"}`);
  } else if (group === "male_members" || group === "female_members") {
    conditions.push(Prisma.sql`c.status = 'active'`);
    conditions.push(Prisma.sql`c.gender = ${group === "male_members" ? "Male" : "Female"}`);
  } else if (group === "expired") {
    conditions.push(Prisma.sql`c.status IN ('expired', 'inactive')`);
  } else if (group === "all_members") {
    conditions.push(Prisma.sql`c.status = 'active'`);
  } else {
    conditions.push(Prisma.sql`c.status = 'enquiry'`);
  }

  if (serviceId !== undefined) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1 FROM subscriptions s
      JOIN membership_plans pl ON pl.id = s.plan_id
      WHERE s.client_id = c.id AND s.status = 'active'
        AND pl.categories_json @> ${JSON.stringify([serviceId])}::jsonb
    )`);
  }

  return conditions;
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
      recent: recent.map(serializeMessage)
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

    const recipients = await this.prisma.$queryRaw<
      Array<{ id: number; firstName: string; phone: string }>
    >(Prisma.sql`
      SELECT c.id, c.first_name AS "firstName", c.phone
      FROM clients c
      WHERE ${Prisma.join(recipientConditions(branchId, input.group, input.serviceId), " AND ")}
      ORDER BY c.id ASC
    `);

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
            provider: "local-outbox",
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

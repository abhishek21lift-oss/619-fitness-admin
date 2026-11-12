import type { PrismaService } from "../db/prisma.service.js";
import { Prisma } from "../generated/prisma/client.js";
import type { NotificationInput } from "./notifications.schemas.js";

export function recipientConditions(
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

export async function findRecipients(
  prisma: PrismaService,
  branchId: number,
  group: NotificationInput["group"],
  serviceId?: number
) {
  return prisma.$queryRaw<Array<{ id: number; firstName: string; phone: string | null }>>(
    Prisma.sql`
      SELECT c.id, c.first_name AS "firstName", c.phone
      FROM clients c
      WHERE ${Prisma.join(recipientConditions(branchId, group, serviceId), " AND ")}
      ORDER BY c.id ASC
    `
  );
}

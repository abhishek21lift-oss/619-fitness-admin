import { isoDate } from "../common/dates.js";
import type { Prisma } from "../generated/prisma/client.js";
import { clientBaseInclude, serializeClient } from "../members/members.serializer.js";

export const programInclude = {
  trainer: { select: { name: true } },
  _count: { select: { members: true } }
} satisfies Prisma.ProgramInclude;

export const programMemberInclude = {
  client: { include: clientBaseInclude }
} satisfies Prisma.ProgramMemberInclude;

export type ProgramWithRelations = Prisma.ProgramGetPayload<{ include: typeof programInclude }>;
export type ProgramMemberWithClient = Prisma.ProgramMemberGetPayload<{
  include: typeof programMemberInclude;
}>;

export function serializeProgram(row: ProgramWithRelations) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    description: row.description,
    schedule: row.schedule,
    start_date: row.startDate ? isoDate(row.startDate) : null,
    end_date: row.endDate ? isoDate(row.endDate) : null,
    capacity: row.capacity,
    trainer_id: row.trainerId,
    price_paise: row.pricePaise,
    active: row.active,
    created_at: row.createdAt.toISOString(),
    trainer_name: row.trainer?.name ?? null,
    enrolled: row._count.members
  };
}

export function serializeProgramMember(row: ProgramMemberWithClient, visits: number) {
  return {
    ...serializeClient(row.client, null),
    joined_at: row.joinedAt.toISOString(),
    visits
  };
}

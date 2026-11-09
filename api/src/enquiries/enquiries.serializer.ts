import type { Prisma } from "../generated/prisma/client.js";
import { isoDate } from "../common/dates.js";

export const enquiryInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  handledByUser: { select: { name: true } },
  followups: {
    where: { status: "open" },
    orderBy: [{ dueDate: "asc" as const }, { id: "asc" as const }],
    take: 1,
    include: { assignee: { select: { name: true } } }
  }
} satisfies Prisma.EnquiryInclude;

export const followupInclude = {
  client: { select: { code: true, firstName: true, lastName: true, phone: true } },
  assignee: { select: { name: true } },
  enquiry: { select: { code: true } }
} satisfies Prisma.FollowupInclude;

export type EnquiryWithRelations = Prisma.EnquiryGetPayload<{ include: typeof enquiryInclude }>;
export type FollowupWithRelations = Prisma.FollowupGetPayload<{ include: typeof followupInclude }>;

function interestedServices(value: string | null): number[] {
  try {
    const parsed: unknown = JSON.parse(value ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.map(Number).filter((entry) => Number.isInteger(entry) && entry > 0);
  } catch {
    return [];
  }
}

export function serializeEnquiry(enquiry: EnquiryWithRelations) {
  const next = enquiry.followups[0] ?? null;
  return {
    id: enquiry.id,
    branch_id: enquiry.branchId,
    client_id: enquiry.clientId,
    code: enquiry.code,
    date: isoDate(enquiry.date),
    handled_by: enquiry.handledBy,
    stage: enquiry.stage,
    status: enquiry.status,
    source_promo: enquiry.sourcePromo,
    source_enquiry: enquiry.sourceEnquiry,
    interested_services: interestedServices(enquiry.interestedServices),
    expected_value_paise: enquiry.expectedValuePaise,
    notes: enquiry.notes,
    created_at: enquiry.createdAt.toISOString(),
    updated_at: enquiry.updatedAt.toISOString(),
    client_code: enquiry.client.code,
    first_name: enquiry.client.firstName,
    last_name: enquiry.client.lastName,
    phone: enquiry.client.phone,
    handled_by_name: enquiry.handledByUser?.name ?? null,
    next_followup: next ? isoDate(next.dueDate) : null,
    next_assignee: next?.assignee?.name ?? null
  };
}

export function serializeFollowup(followup: FollowupWithRelations) {
  return {
    id: followup.id,
    branch_id: followup.branchId,
    client_id: followup.clientId,
    enquiry_id: followup.enquiryId,
    type: followup.type,
    assigned_to: followup.assignedTo,
    response: followup.response,
    convertibility: followup.convertibility,
    expected_date: followup.expectedDate ? isoDate(followup.expectedDate) : null,
    expected_amount_paise: followup.expectedAmountPaise,
    due_date: isoDate(followup.dueDate),
    contact_type: followup.contactType,
    notes: followup.notes,
    status: followup.status,
    completed_at: followup.completedAt ? followup.completedAt.toISOString() : null,
    created_by: followup.createdBy,
    created_at: followup.createdAt.toISOString(),
    client_code: followup.client.code,
    first_name: followup.client.firstName,
    last_name: followup.client.lastName,
    phone: followup.client.phone,
    assigned_name: followup.assignee?.name ?? null,
    enquiry_code: followup.enquiry?.code ?? null
  };
}

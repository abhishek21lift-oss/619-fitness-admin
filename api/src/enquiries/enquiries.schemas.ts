import { z } from "zod";
import { createMemberSchema } from "../members/members.schemas.js";

export const ENQUIRY_SOURCES = [
  "Walk In",
  "Facebook",
  "Instagram",
  "Google",
  "Referral",
  "Flyer",
  "WhatsApp",
  "Website",
  "Unknown"
] as const;

export const FOLLOWUP_RESPONSES = [
  "Follow up Again",
  "Successful",
  "Not Interested",
  "Busy",
  "No Answer",
  "Switch Off",
  "Call Again",
  "Joining Call",
  "Courtesy Call"
] as const;

export const CONVERTIBILITY = [
  "Hot",
  "Warm",
  "Maybe",
  "Cold",
  "Not interested",
  "Expected",
  "Successful",
  "Unpitched"
] as const;

export const EMPLOYMENT_STATUSES = [
  "Unknown",
  "STUDENT",
  "WORKING",
  "NOT WORKING",
  "SELF EMPLOYED",
  "HOUSE WIFE"
] as const;

const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
  .optional();
const id = z.number().int().positive();

const followupInputSchema = z
  .object({
    type: optionalText(40),
    assignedTo: id.nullable().optional(),
    response: optionalText(80),
    convertibility: optionalText(40),
    dueDate: optionalDate,
    expectedDate: optionalDate,
    expectedAmountPaise: z.number().int().min(0).optional(),
    contactType: optionalText(40),
    notes: z.string().trim().max(2000).nullable().optional()
  })
  .strict();

export const createEnquirySchema = createMemberSchema
  .extend({
    date: optionalDate,
    handledBy: id.nullable().optional(),
    interestedServiceIds: z.array(id).optional(),
    expectedValuePaise: z.number().int().min(0).optional(),
    followUp: followupInputSchema.optional()
  })
  .strict();

export const listEnquiriesQuerySchema = z.object({
  status: z.string().trim().optional(),
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25)
});

export const lostEnquirySchema = z
  .object({
    reason: optionalText(500)
  })
  .strict();

export const addFollowupSchema = followupInputSchema;

export const standaloneFollowupSchema = followupInputSchema
  .extend({
    clientId: id.optional(),
    clientCode: optionalText(40)
  })
  .strict();

export const listFollowupsQuerySchema = z.object({
  tab: z.enum(["open", "due", "missed", "done", "closed", "expected"]).default("open"),
  staffId: z.coerce.number().int().positive().optional(),
  from: optionalDate,
  to: optionalDate,
  q: z.string().trim().optional()
});

export const completeFollowupSchema = z
  .object({
    outcome: z.enum(["done", "closed"]).optional(),
    response: optionalText(80),
    notes: z.string().trim().max(2000).nullable().optional()
  })
  .strict();

export const rescheduleFollowupSchema = z
  .object({
    dueDate: optionalDate
  })
  .strict();

export const transferFollowupsSchema = z
  .object({
    ids: z.array(id).min(1, "Select at least one follow-up"),
    assignedTo: id
  })
  .strict();

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;
export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;
export type LostEnquiryInput = z.infer<typeof lostEnquirySchema>;
export type AddFollowupInput = z.infer<typeof addFollowupSchema>;
export type StandaloneFollowupInput = z.infer<typeof standaloneFollowupSchema>;
export type ListFollowupsQuery = z.infer<typeof listFollowupsQuerySchema>;
export type CompleteFollowupInput = z.infer<typeof completeFollowupSchema>;
export type RescheduleFollowupInput = z.infer<typeof rescheduleFollowupSchema>;
export type TransferFollowupsInput = z.infer<typeof transferFollowupsSchema>;

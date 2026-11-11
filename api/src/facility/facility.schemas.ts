import { z } from "zod";

export const EQUIPMENT_STATUSES = ["Working", "Faulty", "Inactive"] as const;
export const NOTICE_AUDIENCES = ["Customer", "Trainer", "All"] as const;
export const EVENT_TYPES = [
  "Gym Holiday",
  "Public Holiday",
  "Government Holiday",
  "Member Wish"
] as const;

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalDate = z.union([z.literal(""), z.null(), dateString]).optional();

export const equipmentCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    serialNumber: optionalText(80),
    purchaseDate: optionalDate,
    status: z.enum(EQUIPMENT_STATUSES).optional()
  })
  .strict();

export const equipmentUpdateSchema = equipmentCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const noticeCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    description: optionalText(2000),
    audience: z.enum(NOTICE_AUDIENCES).optional(),
    active: z.boolean().optional()
  })
  .strict();

export const noticeUpdateSchema = noticeCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const ruleCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    description: optionalText(2000),
    active: z.boolean().optional()
  })
  .strict();

export const ruleUpdateSchema = ruleCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const eventCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    eventDate: dateString,
    type: z.enum(EVENT_TYPES).optional(),
    wishText: optionalText(300),
    description: optionalText(2000),
    active: z.boolean().optional()
  })
  .strict();

export const eventUpdateSchema = eventCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const listQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const feedbackQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional()
  })
  .strict()
  .superRefine((query, context) => {
    if (query.from && query.to && query.from > query.to) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "To date must be on or after the from date"
      });
    }
  });

export type EquipmentCreateInput = z.infer<typeof equipmentCreateSchema>;
export type EquipmentUpdateInput = z.infer<typeof equipmentUpdateSchema>;
export type NoticeCreateInput = z.infer<typeof noticeCreateSchema>;
export type NoticeUpdateInput = z.infer<typeof noticeUpdateSchema>;
export type RuleCreateInput = z.infer<typeof ruleCreateSchema>;
export type RuleUpdateInput = z.infer<typeof ruleUpdateSchema>;
export type EventCreateInput = z.infer<typeof eventCreateSchema>;
export type EventUpdateInput = z.infer<typeof eventUpdateSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type FeedbackQuery = z.infer<typeof feedbackQuerySchema>;

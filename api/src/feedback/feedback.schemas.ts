import { z } from "zod";

const id = z.number().int().positive();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max = 2000) => z.string().trim().max(max).nullable().optional();
const rating = z.number().int().min(1).max(5).optional();

export const classFeedbackQuerySchema = z.object({
  sessionId: z.coerce.number().int().positive().optional(),
  clientId: z.coerce.number().int().positive().optional(),
  from: dateString.optional(),
  to: dateString.optional()
});

export const createClassFeedbackSchema = z
  .object({
    sessionId: id,
    clientId: id,
    rating,
    comments: optionalText()
  })
  .strict();

export const sessionFeedbackQuerySchema = z.object({
  status: z.string().trim().optional(),
  trainerId: z.coerce.number().int().positive().optional(),
  from: dateString.optional(),
  to: dateString.optional()
});

export const createSessionFeedbackSchema = z
  .object({
    clientId: id,
    trainerId: id.nullable().optional(),
    subscriptionId: id.nullable().optional(),
    rating,
    comments: optionalText()
  })
  .strict();

export const sessionFeedbackStatusSchema = z
  .object({
    status: z.enum(["open", "closed", "deleted"])
  })
  .strict();

export type ClassFeedbackQuery = z.infer<typeof classFeedbackQuerySchema>;
export type CreateClassFeedbackInput = z.infer<typeof createClassFeedbackSchema>;
export type SessionFeedbackQuery = z.infer<typeof sessionFeedbackQuerySchema>;
export type CreateSessionFeedbackInput = z.infer<typeof createSessionFeedbackSchema>;
export type SessionFeedbackStatusInput = z.infer<typeof sessionFeedbackStatusSchema>;

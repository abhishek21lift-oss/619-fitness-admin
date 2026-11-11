import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const money = z.number().int().min(1, "Amount must be greater than zero");

export const expenseQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const expenseCreateSchema = z
  .object({
    category: z.string().trim().min(1, "Category is required").max(80),
    vendorId: z.number().int().positive().nullable().optional(),
    amountPaise: money,
    date: dateString,
    mode: z.string().trim().max(40).nullable().optional(),
    notes: optionalText(2000)
  })
  .strict();

export const expenseUpdateSchema = expenseCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type ExpenseQuery = z.infer<typeof expenseQuerySchema>;
export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;

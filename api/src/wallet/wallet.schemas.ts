import { z } from "zod";

export const walletCategoryCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    active: z.boolean().optional()
  })
  .strict();

export const walletCategoryUpdateSchema = walletCategoryCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const walletActivityCreateSchema = z
  .object({
    categoryId: z.number().int().positive(),
    name: z.string().trim().min(1, "Name is required").max(160),
    pricePaise: z.number().int().min(0),
    sessions: z.number().int().min(0).nullable().optional(),
    active: z.boolean().optional()
  })
  .strict();

export const walletActivityUpdateSchema = walletActivityCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const walletTransactionCreateSchema = z
  .object({
    clientId: z.number().int().positive(),
    activityId: z.number().int().positive().nullable().optional(),
    amountPaise: z.number().int().min(1, "Amount must be greater than zero"),
    type: z.enum(["credit", "debit"]),
    date: dateString,
    notes: optionalText(2000)
  })
  .strict();

export const walletTransactionQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    clientId: z.coerce.number().int().positive().optional(),
    from: dateString.optional(),
    to: dateString.optional()
  })
  .strict()
  .refine((input) => !input.from || !input.to || input.to >= input.from, {
    message: "End date cannot be before start date",
    path: ["to"]
  });

export const walletRegisterQuerySchema = z
  .object({ clientId: z.coerce.number().int().positive() })
  .strict();

export type WalletCategoryCreateInput = z.infer<typeof walletCategoryCreateSchema>;
export type WalletCategoryUpdateInput = z.infer<typeof walletCategoryUpdateSchema>;
export type WalletActivityCreateInput = z.infer<typeof walletActivityCreateSchema>;
export type WalletActivityUpdateInput = z.infer<typeof walletActivityUpdateSchema>;
export type WalletTransactionCreateInput = z.infer<typeof walletTransactionCreateSchema>;
export type WalletTransactionQuery = z.infer<typeof walletTransactionQuerySchema>;
export type WalletRegisterQuery = z.infer<typeof walletRegisterQuerySchema>;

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

export type WalletCategoryCreateInput = z.infer<typeof walletCategoryCreateSchema>;
export type WalletCategoryUpdateInput = z.infer<typeof walletCategoryUpdateSchema>;
export type WalletActivityCreateInput = z.infer<typeof walletActivityCreateSchema>;
export type WalletActivityUpdateInput = z.infer<typeof walletActivityUpdateSchema>;

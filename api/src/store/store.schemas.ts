import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const storeQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const storeCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    description: optionalText(500),
    address: optionalText(500),
    phone: optionalText(30),
    email: optionalText(160),
    active: z.boolean().optional()
  })
  .strict();

export const storeUpdateSchema = storeCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const productCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    pricePaise: z.number().int().min(0).optional(),
    stock: z.number().int().min(0).optional(),
    image: optionalText(500),
    active: z.boolean().optional()
  })
  .strict();

export const productUpdateSchema = productCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type StoreQuery = z.infer<typeof storeQuerySchema>;
export type StoreCreateInput = z.infer<typeof storeCreateSchema>;
export type StoreUpdateInput = z.infer<typeof storeUpdateSchema>;
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

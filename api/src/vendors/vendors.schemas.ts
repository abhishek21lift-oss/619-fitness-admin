import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const vendorQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

export const vendorCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    phone: optionalText(30),
    email: optionalText(160),
    address: optionalText(500),
    gstNo: optionalText(30)
  })
  .strict();

export const vendorUpdateSchema = vendorCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type VendorQuery = z.infer<typeof vendorQuerySchema>;
export type VendorCreateInput = z.infer<typeof vendorCreateSchema>;
export type VendorUpdateInput = z.infer<typeof vendorUpdateSchema>;

import { z } from "zod";
import { CURRENCIES } from "../settings/settings.schemas.js";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const branchFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{2,20}$/, "Use 2–20 letters, digits or hyphens")
    .transform((value) => value.toUpperCase()),
  address1: optionalText(160),
  address2: optionalText(160),
  city: optionalText(80),
  state: optionalText(80),
  country: optionalText(80),
  pincode: optionalText(10),
  phone: optionalText(20),
  email: z.union([z.literal(""), z.null(), z.string().trim().email().max(160)]).optional(),
  logo: z.union([z.literal(""), z.null(), z.string().trim().url().max(500)]).optional(),
  currency: z.enum(CURRENCIES).optional(),
  timezone: z.string().trim().min(1).max(64).optional()
};

export const createBranchSchema = z.object(branchFields).strict();
export const updateBranchSchema = z
  .object(branchFields)
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

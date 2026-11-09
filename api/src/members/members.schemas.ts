import { z } from "zod";

const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
  .optional();

export const createMemberSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required").max(80),
    lastName: optionalText(80),
    phone: z.string().trim().min(1, "Mobile number is required").max(30),
    email: z.union([z.literal(""), z.email("Enter a valid email"), z.null()]).optional(),
    altPhone: optionalText(30),
    dob: optionalDate,
    gender: z
      .union([z.literal(""), z.enum(["Male", "Female", "Other"]), z.null()])
      .optional(),
    address1: optionalText(),
    address2: optionalText(),
    city: optionalText(80),
    state: optionalText(80),
    country: optionalText(80),
    pincode: optionalText(12),
    sourcePromo: optionalText(80),
    sourceEnquiry: optionalText(80),
    assignedTrainerId: z.number().int().positive().nullable().optional(),
    referralName: optionalText(120),
    referralClientId: z.number().int().positive().nullable().optional(),
    notes: optionalText(500),
    emergencyName: optionalText(120),
    emergencyFirstName: optionalText(80),
    emergencyLastName: optionalText(80),
    emergencyPhone: optionalText(30),
    emergencyEmail: z.union([z.literal(""), z.email(), z.null()]).optional(),
    emergencyRelationship: optionalText(80)
  })
  .strict();

export const updateMemberSchema = createMemberSchema.partial();

export const listMembersSchema = z.object({
  q: z.string().trim().optional(),
  status: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25)
});

export const birthdaysSchema = z.object({
  month: z.string().regex(/^(0?[1-9]|1[0-2])$/, "Month must be 01 to 12")
});

export type CreateMemberInput = z.infer<typeof createMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type ListMembersQuery = z.infer<typeof listMembersSchema>;

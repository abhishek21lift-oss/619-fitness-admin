import { z } from "zod";

export const memberSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().max(80),
  phone: z.string().trim().regex(/^\d{10,15}$/, "Enter a valid mobile number"),
  email: z.union([z.literal(""), z.email("Enter a valid email")]),
  dob: z.string(),
  gender: z.enum(["", "Male", "Female", "Other"]),
  sourcePromo: z.string(),
  assignedTrainerId: z.string(),
  notes: z.string().max(500, "Keep notes under 500 characters")
});

export type MemberFormValues = z.infer<typeof memberSchema>;

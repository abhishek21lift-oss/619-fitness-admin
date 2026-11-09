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
    company: optionalText(120),
    gstNo: optionalText(20),
    aadhaar: optionalText(20),
    pan: optionalText(10),
    sourcePromo: optionalText(80),
    sourceEnquiry: optionalText(80),
    employmentStatus: optionalText(40),
    occupation: optionalText(120),
    assignedTrainerId: z.number().int().positive().nullable().optional(),
    referralType: optionalText(40),
    referralUserId: z.number().int().positive().nullable().optional(),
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

export const MEDICAL_QUESTIONS = [
  { key: "heart", label: "Heart condition" },
  { key: "diabetes", label: "Diabetes" },
  { key: "chest_pain", label: "Chest pain during exercise" },
  { key: "faintness", label: "Faintness or dizziness" },
  { key: "back_joint", label: "Back or joint pain" },
  { key: "asthma", label: "Asthma or breathing condition" },
  { key: "medication", label: "Taking medication" },
  { key: "surgery", label: "Recent surgery" },
  { key: "injury", label: "Recent injury" },
  { key: "pregnancy", label: "Pregnancy" },
  { key: "allergies", label: "Allergies" },
  { key: "none", label: "No medical problem" }
] as const;

const answer = z.boolean().optional();

export const saveMedicalSchema = z
  .object({
    answers: z
      .strictObject({
        heart: answer,
        diabetes: answer,
        chest_pain: answer,
        faintness: answer,
        back_joint: answer,
        asthma: answer,
        medication: answer,
        surgery: answer,
        injury: answer,
        pregnancy: answer,
        allergies: answer,
        none: answer
      }),
    notes: z.string().trim().max(2000).nullable().optional()
  })
  .strict();

export const referralsQuerySchema = z.object({
  q: z.string().trim().optional()
});

export const birthdaysSchema = z.object({
  month: z.string().regex(/^(0?[1-9]|1[0-2])$/, "Month must be 01 to 12")
});

export type CreateMemberInput = z.infer<typeof createMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type ListMembersQuery = z.infer<typeof listMembersSchema>;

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
  notes: z.string().max(500, "Keep notes under 500 characters"),
  altPhone: z.string().trim().max(30),
  address1: z.string().trim().max(255),
  address2: z.string().trim().max(255),
  city: z.string().trim().max(80),
  state: z.string().trim().max(80),
  pincode: z.string().trim().max(12),
  emergencyName: z.string().trim().max(120),
  emergencyPhone: z.string().trim().max(30),
  emergencyEmail: z.union([z.literal(""), z.email("Enter a valid email")]),
  emergencyRelationship: z.string().trim().max(80),
  referralName: z.string().trim().max(120),
  referralClientId: z.string().trim()
});

export type MemberFormValues = z.infer<typeof memberSchema>;

export const enquirySchema = memberSchema.extend({
  sourceEnquiry: z.string().trim().max(80),
  date: z.string(),
  handledBy: z.string(),
  expectedValueRupees: z
    .string()
    .trim()
    .regex(/^\d*$/, "Enter a whole rupee amount"),
  interestedServiceIds: z.array(z.string()),
  followUpType: z.string().trim().max(40),
  assignedTo: z.string(),
  response: z.string().trim().max(80),
  convertibility: z.string().trim().max(40),
  dueDate: z.string(),
  expectedDate: z.string(),
  contactType: z.string().trim().max(40),
  followUpNotes: z.string().max(2000)
});

export type EnquiryFormValues = z.infer<typeof enquirySchema>;

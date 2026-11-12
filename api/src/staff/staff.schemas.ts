import { z } from "zod";

export const GRANTABLE_PERMISSIONS = [
  "members:read",
  "members:write",
  "enquiries:read",
  "enquiries:write",
  "billing:read",
  "billing:sell",
  "billing:adjust",
  "attendance:read",
  "attendance:write",
  "classes:read",
  "classes:write",
  "appointments:read",
  "appointments:write",
  "staff:read",
  "staff:write",
  "branches:read",
  "branches:write",
  "reports:read",
  "settings:read",
  "settings:write",
  "payments:discount",
  "payments:refund",
  "payments:write-off",
  "payments:edit",
  "trainer-content:read",
  "trainer-content:write",
  "feedback:read",
  "feedback:write",
  "notifications:read",
  "notifications:write",
  "facility:read",
  "facility:write",
  "app-content:read",
  "app-content:write",
  "community:read",
  "community:write",
  "expenses:read",
  "expenses:write",
  "vendors:read",
  "vendors:write",
  "payroll:read",
  "payroll:write",
  "wallet:read",
  "wallet:write",
  "store:read",
  "store:write",
  "biometrics:read",
  "biometrics:write",
  "sms:read",
  "sms:write"
] as const;

export const STAFF_ROLES = ["manager", "front_desk", "trainer"] as const;
const CREATE_STAFF_ROLES = ["front_desk", "trainer"] as const;

const id = z.number().int().positive();
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
  .optional();
const optionalCount = z.number().int().min(0).nullable().optional();

const staffFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: optionalText(30),
  emergencyPhone: optionalText(30),
  dob: optionalDate,
  gender: z
    .union([z.literal(""), z.enum(["Male", "Female", "Other"]), z.null()])
    .optional(),
  employeeType: optionalText(40),
  designation: optionalText(120),
  photo: optionalText(500),
  experienceYears: optionalCount,
  clientLimit: optionalCount,
  showInApp: z.boolean().optional(),
  serviceType: optionalText(80),
  salaryPaise: optionalCount,
  salaryPeriod: z
    .union([z.literal(""), z.enum(["month", "day", "session", "hour"]), z.null()])
    .optional(),
  latePenaltyPaise: optionalCount,
  deductAbsent: z.boolean().optional(),
  address1: optionalText(),
  address2: optionalText(),
  city: optionalText(80),
  state: optionalText(80),
  country: optionalText(80),
  pincode: optionalText(12),
  branchIds: z.array(id).max(50).optional()
};

export const createStaffSchema = z
  .object({
    ...staffFields,
    email: z.string().trim().email("Enter a valid email"),
    password: z.string().min(8, "Password must be at least 8 characters").max(200),
    role: z.enum(CREATE_STAFF_ROLES)
  })
  .strict();

export const updateStaffSchema = z
  .object({
    ...staffFields,
    email: z.string().trim().email("Enter a valid email").optional(),
    password: z.string().min(8, "Password must be at least 8 characters").max(200).optional()
  })
  .partial()
  .strict();

export const listStaffQuerySchema = z.object({
  role: z.string().trim().optional(),
  q: z.string().trim().optional(),
  active: z.enum(["0", "1"]).optional()
});

export const updateAccessSchema = z
  .object({
    role: z.enum(STAFF_ROLES),
    permissions: z.array(z.enum(GRANTABLE_PERMISSIONS))
  })
  .strict();

export const targetsQuerySchema = z.object({
  period: period.optional()
});

export const saveTargetsSchema = z
  .object({
    period,
    rows: z.array(
      z
        .object({
          userId: id,
          targetPaise: z.number().int().min(0),
          achievedPaise: z.number().int().min(0).default(0)
        })
        .strict()
    )
  })
  .strict();

export const createLeaveSchema = z
  .object({
    userId: id,
    fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: optionalText(500)
  })
  .strict();

export const decideLeaveSchema = z
  .object({
    status: z.enum(["approved", "rejected"])
  })
  .strict();

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type ListStaffQuery = z.infer<typeof listStaffQuerySchema>;
export type UpdateAccessInput = z.infer<typeof updateAccessSchema>;
export type SaveTargetsInput = z.infer<typeof saveTargetsSchema>;
export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
export type DecideLeaveInput = z.infer<typeof decideLeaveSchema>;

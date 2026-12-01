import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const CURRENCIES = [
  "INR",
  "USD",
  "CHF",
  "EUR",
  "AED",
  "SCR",
  "KWD",
  "MAD",
  "OMR",
  "QAR",
  "PKR"
] as const;

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat(undefined, { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Use a valid IANA timezone, e.g. Asia/Kolkata");

export const branchProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    code: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9-]{2,20}$/)
      .transform((value) => value.toUpperCase())
      .optional(),
    address1: optionalText(160),
    address2: optionalText(160),
    city: optionalText(80),
    state: optionalText(80),
    pincode: optionalText(10),
    phone: optionalText(20),
    email: z.union([z.literal(""), z.null(), z.string().trim().email().max(160)]).optional(),
    gstNo: z
      .union([
        z.literal(""),
        z.null(),
        z
          .string()
          .trim()
          .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Use a valid 15-character GSTIN")
      ])
      .optional(),
    currency: z.enum(CURRENCIES).optional(),
    timezone: timezoneSchema.optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const FC_BOOL_KEYS = [
  "send_message_on_enquiry",
  "send_message_on_expiry",
  "send_message_on_birthday",
  "email_on_bill_generation",
  "show_live_traffic",
  "allow_diet_plan",
  "allow_workout_plan",
  "allow_personal_training",
  "allow_qr_tab",
  "allow_recipes",
  "show_batch_info",
  "show_appointments",
  "allow_freezing",
  "class_limiter",
  "auto_approve_challenge",
  "auto_approve_community",
  "nav_left_align",
  "renew_add_subs",
  "only_pt_request_cancel"
] as const;

export const FC_TEXT_KEYS = [
  "website_url",
  "web_app_url",
  "android_app_url",
  "ios_app_url",
  "daily_export_email",
  "dashboard_select",
  "checkin_search_by",
  "cancel_pt_session_access",
  "push_notification_to"
] as const;

export const FC_NUMBER_KEYS = ["mem_block_days"] as const;

const bool = z.boolean().optional();
const text = z.string().trim().max(300).optional();

export const fitnessCenterSchema = z
  .object({
    send_message_on_enquiry: bool,
    send_message_on_expiry: bool,
    send_message_on_birthday: bool,
    email_on_bill_generation: bool,
    show_live_traffic: bool,
    allow_diet_plan: bool,
    allow_workout_plan: bool,
    allow_personal_training: bool,
    allow_qr_tab: bool,
    allow_recipes: bool,
    show_batch_info: bool,
    show_appointments: bool,
    allow_freezing: bool,
    class_limiter: bool,
    auto_approve_challenge: bool,
    auto_approve_community: bool,
    nav_left_align: bool,
    renew_add_subs: bool,
    only_pt_request_cancel: bool,
    website_url: text,
    web_app_url: text,
    android_app_url: text,
    ios_app_url: text,
    daily_export_email: text,
    dashboard_select: text,
    checkin_search_by: text,
    cancel_pt_session_access: text,
    push_notification_to: text,
    mem_block_days: z.number().int().min(0).max(3650).optional()
  })
  .strict();

export type BranchProfileInput = z.infer<typeof branchProfileSchema>;
export type FitnessCenterInput = z.infer<typeof fitnessCenterSchema>;

import { z } from "zod";
import { NOTIFICATION_GROUPS } from "../notifications/notifications.schemas.js";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const GROUP_VALUES = NOTIFICATION_GROUPS.map((group) => group.value) as [
  (typeof NOTIFICATION_GROUPS)[number]["value"],
  ...(typeof NOTIFICATION_GROUPS)[number]["value"][]
];
const text = (max: number) => z.string().trim().max(max).optional();

const activationSchema = z
  .object({ entity_id: text(80), sender_id: text(80), template_id: text(120) })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

const dltOtpSchema = z
  .object({
    operator: text(80),
    entity_id: text(80),
    header_id: text(80),
    template_id: text(120),
    vendor_otp_template_id: text(120),
    vendor_api_key: text(200),
    customer_app_name: text(120),
    customer_app_hash: text(200),
    trainer_app_name: text(120),
    trainer_app_hash: text(200),
    sender_id: text(80),
    otp_message: text(500),
    otp_length: z.number().int().min(4).max(8).optional(),
    otp_expiry_minutes: z.number().int().min(1).max(60).optional(),
    whatsapp_otp: z.boolean().optional(),
    firebase_otp: z.boolean().optional(),
    truecaller: z.boolean().optional(),
    allow_abroad_otp: z.boolean().optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const smsSettingsSchema = z
  .object({ activation: activationSchema.optional(), dlt_otp: dltOtpSchema.optional() })
  .strict()
  .refine((input) => input.activation !== undefined || input.dlt_otp !== undefined, "Provide activation or DLT settings");

export const smsRechargeSchema = z
  .object({
    credits: z.number().int().min(1).max(1_000_000),
    amountPaise: z.number().int().min(0).optional(),
    reference: z.string().trim().max(100).nullable().optional()
  })
  .strict();

export const smsBulkSchema = z
  .object({
    group: z.enum(GROUP_VALUES),
    serviceId: z.number().int().positive().optional(),
    body: z.string().trim().min(1, "Message is required").max(2000)
  })
  .strict();

export const smsHistoryQuerySchema = z
  .object({
    relatedType: z.string().trim().max(40).optional(),
    from: dateString.optional(),
    to: dateString.optional(),
    status: z.enum(["queued", "sent", "failed"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(500).default(100)
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "End date must be on or after the start date" });
    }
  });

export type SmsSettingsInput = z.infer<typeof smsSettingsSchema>;
export type SmsRechargeInput = z.infer<typeof smsRechargeSchema>;
export type SmsBulkInput = z.infer<typeof smsBulkSchema>;
export type SmsHistoryQuery = z.infer<typeof smsHistoryQuerySchema>;

const emailText = (max: number) => z.string().trim().max(max).optional();

export const emailSettingsSchema = z
  .object({
    hostname: emailText(160),
    port: z.number().int().min(1).max(65535).optional(),
    security: z.enum(["SSL (465)", "TLS (587)"]).optional(),
    username: emailText(160),
    senderName: emailText(160),
    senderEmail: z
      .union([z.literal(""), z.string().trim().email().max(160)])
      .optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const emailTestSchema = z
  .object({ recipient: z.string().trim().email("Enter a valid email address").max(160) })
  .strict();

export type EmailSettingsInput = z.infer<typeof emailSettingsSchema>;
export type EmailTestInput = z.infer<typeof emailTestSchema>;


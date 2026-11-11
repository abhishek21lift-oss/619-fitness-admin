import { z } from "zod";

export const NOTIFICATION_GROUPS = [
  { value: "all_enquiries", label: "All enquiries" },
  { value: "male_enquiries", label: "Male enquiries" },
  { value: "female_enquiries", label: "Female enquiries" },
  { value: "male_members", label: "Male members" },
  { value: "female_members", label: "Female members" },
  { value: "expired", label: "Expired members" },
  { value: "all_members", label: "Active members" }
] as const;

const GROUP_VALUES = NOTIFICATION_GROUPS.map((group) => group.value) as [
  (typeof NOTIFICATION_GROUPS)[number]["value"],
  ...(typeof NOTIFICATION_GROUPS)[number]["value"][]
];

export const notificationSchema = z
  .object({
    group: z.enum(GROUP_VALUES),
    serviceId: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(2000)
  })
  .strict();

export const whatsappNumberSchema = z
  .object({
    phone: z.string().trim().min(1).max(30)
  })
  .strict();

export const whatsappTestSchema = z
  .object({
    countryCode: z.string().trim().max(10).optional(),
    mobile: z.string().trim().min(1).max(20),
    body: z.string().trim().min(1).max(2000)
  })
  .strict();

export const WA_TRIGGERS = [
  ["birthday", "Birthday"],
  ["balance_due", "Balance due"],
  ["on_expiry", "On expiry"],
  ["before_expiry", "Before expiry"],
  ["after_expiry", "After expiry"],
  ["irregular", "Irregular members"],
  ["event", "Event / announcement"],
  ["welcome", "Welcome message"]
] as const;

export const WA_SALUTATIONS = ["First name", "Full name", "Dear member", "Sir / Madam"] as const;

export const WA_TEXT_KEYS = [
  "birthday_template",
  "irregular_template",
  "enquiry_template",
  "bill_template",
  "suffix_bill",
  "suffix_before_expiry",
  "suffix_after_expiry",
  "suffix_on_expiry",
  "suffix_balance_due",
  "suffix_paid"
] as const;

const bool = z.boolean().optional();
const text = z.string().trim().max(2000).optional();

export const whatsappSettingsSchema = z
  .object({
    birthday: bool,
    balance_due: bool,
    on_expiry: bool,
    before_expiry: bool,
    after_expiry: bool,
    irregular: bool,
    event: bool,
    welcome: bool,
    salutation: z.enum(WA_SALUTATIONS).optional(),
    birthday_template: text,
    irregular_template: text,
    enquiry_template: text,
    bill_template: text,
    suffix_bill: text,
    suffix_before_expiry: text,
    suffix_after_expiry: text,
    suffix_on_expiry: text,
    suffix_balance_due: text,
    suffix_paid: text
  })
  .strict();

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const whatsappHistoryQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  status: z.enum(["queued", "sent", "failed"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(500)
});

export const whatsappResendSchema = z
  .object({
    ids: z.array(z.number().int().positive()).min(1).max(100)
  })
  .strict();

export type NotificationInput = z.infer<typeof notificationSchema>;
export type WhatsappNumberInput = z.infer<typeof whatsappNumberSchema>;
export type WhatsappTestInput = z.infer<typeof whatsappTestSchema>;
export type WhatsappSettingsInput = z.infer<typeof whatsappSettingsSchema>;
export type WhatsappHistoryQuery = z.infer<typeof whatsappHistoryQuerySchema>;
export type WhatsappResendInput = z.infer<typeof whatsappResendSchema>;

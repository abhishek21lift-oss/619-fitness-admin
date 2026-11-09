import { z } from "zod";

const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .union([z.literal(""), z.null(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
  .optional();
const money = z.number().int().min(0);

export const planInputSchema = z
  .object({
    name: z.string().trim().min(1, "Plan name is required").max(120),
    description: optionalText(2000),
    categories: z.array(z.number().int().positive()).optional(),
    showInApp: z.boolean().optional(),
    restrictBuy: z.boolean().optional(),
    allowClassBooking: z.boolean().optional(),
    disableMsgs: z.boolean().optional(),
    tenureValue: z.number().int().min(1).optional(),
    tenureUnit: z.enum(["days", "months", "years"]).optional(),
    isOneTime: z.boolean().optional(),
    freezeDays: z.number().int().min(0).optional(),
    weeklyClassLimit: z.number().int().min(0).nullable().optional(),
    isFreeTrial: z.boolean().optional(),
    pricePaise: money.optional(),
    discountPricePaise: money.optional(),
    planDiscountPaise: money.optional(),
    sequence: z.number().int().min(0).optional(),
    image: optionalText(500),
    appointmentType: optionalText(120),
    terms: optionalText(4000),
    trainerIds: z.array(z.number().int().positive()).optional()
  })
  .strict();

export const serviceInputSchema = z
  .object({
    name: z.string().trim().min(1, "Service name is required").max(120),
    category: optionalText(120)
  })
  .strict();

export const couponInputSchema = z
  .object({
    code: z.string().trim().min(1, "Coupon code is required").max(40),
    name: optionalText(120),
    type: z.enum(["percent", "flat"]).default("percent"),
    value: money,
    validFrom: optionalDate,
    validTo: optionalDate,
    minAmountPaise: money.nullable().optional(),
    usageLimit: z.number().int().min(0).nullable().optional()
  })
  .strict();

export const couponPreviewSchema = z
  .object({
    code: z.string().trim().min(1).max(40),
    billPaise: money
  })
  .strict();

export const comboInputSchema = z
  .object({
    name: z.string().trim().min(1, "Combo name is required").max(120),
    pricePaise: money.optional(),
    validFrom: optionalDate,
    validTo: optionalDate,
    planIds: z.array(z.number().int().positive()).default([])
  })
  .strict();

export const billingSettingsSchema = z
  .object({
    cgstRate: z.number().min(0).max(100),
    sgstRate: z.number().min(0).max(100),
    expiringDays: z.number().int().min(0).max(365),
    freezeMaxDays: z.number().int().min(0).max(365),
    receiptPrefix: z.string().trim().regex(/^[A-Za-z0-9_-]{1,12}$/),
    invoicePrefix: z.string().trim().regex(/^[A-Za-z0-9_-]{1,12}$/)
  })
  .strict();

export type PlanInput = z.infer<typeof planInputSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type CouponInput = z.infer<typeof couponInputSchema>;
export type ComboInput = z.infer<typeof comboInputSchema>;
export type BillingSettingsInput = z.infer<typeof billingSettingsSchema>;

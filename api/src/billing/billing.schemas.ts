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

export const saleInputSchema = z
  .object({
    clientId: z.number().int().positive(),
    planId: z.number().int().positive(),
    trainerId: z.number().int().positive().nullable().optional(),
    startDate: optionalDate,
    endDate: optionalDate,
    basePricePaise: money.optional(),
    sellingPricePaise: money.optional(),
    discountPaise: money.optional(),
    couponCode: z.string().trim().max(40).optional(),
    cgstPaise: money.optional(),
    sgstPaise: money.optional(),
    receivedAmountPaise: z.number().int().optional(),
    paymentMode: z.string().trim().min(1).max(40).optional(),
    invoiceDate: optionalDate,
    nextDueDate: optionalDate,
    notes: optionalText(2000),
    batchId: z.number().int().positive().nullable().optional(),
    previousSubscriptionId: z.number().int().positive().nullable().optional(),
    enquiryId: z.number().int().positive().optional()
  })
  .strict();

export const renewInputSchema = saleInputSchema.omit({ clientId: true }).partial();

export const paymentInputSchema = z
  .object({
    amountPaise: z.number().int(),
    mode: z.string().trim().min(1).max(40).optional(),
    paidAt: optionalDate,
    notes: optionalText(2000),
    nextDueDate: optionalDate
  })
  .strict();

export const freezeInputSchema = z
  .object({
    fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    feePaise: money.optional(),
    reason: optionalText(500)
  })
  .strict();

export const extendInputSchema = z
  .object({
    days: z.number().int().positive(),
    amountPaise: money.optional(),
    feePaise: money.optional(),
    reason: optionalText(500)
  })
  .strict();

export const cancelInputSchema = z
  .object({
    fromDate: optionalDate,
    refundPaise: money.optional(),
    feePaise: money.optional(),
    reason: optionalText(500)
  })
  .strict();

export const transferInputSchema = z
  .object({
    toClientId: z.number().int().positive(),
    amountPaise: money.optional(),
    feePaise: money.optional(),
    reason: optionalText(500)
  })
  .strict();

export const changePlanInputSchema = z
  .object({
    newPlanId: z.number().int().positive(),
    type: z.enum(["upgrade", "downgrade"]),
    amountPaise: money.optional(),
    feePaise: money.optional(),
    endDate: optionalDate,
    reason: optionalText(500)
  })
  .strict();

export const editPaymentSchema = z
  .object({
    amountPaise: money,
    mode: z.string().trim().min(1).max(40).optional(),
    paidAt: optionalDate,
    status: z.enum(["paid", "cancelled"]).optional(),
    notes: optionalText(2000)
  })
  .strict();

export const writeOffSchema = z
  .object({
    subscriptionId: z.number().int().positive().optional(),
    clientId: z.number().int().positive().optional(),
    amountPaise: z.number().int().positive(),
    reason: optionalText(500),
    date: optionalDate
  })
  .strict();

const pageSchema = z.coerce.number().int().min(1).default(1);
const limitSchema = z.coerce.number().int().min(1).max(200).default(50);

export const listSubscriptionsQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.string().trim().optional(),
  planId: z.coerce.number().int().positive().optional(),
  page: pageSchema,
  limit: limitSchema
});

export const listPaymentsQuerySchema = z.object({
  q: z.string().trim().optional(),
  from: optionalDate,
  to: optionalDate,
  mode: z.string().trim().optional(),
  status: z.string().trim().optional(),
  planId: z.coerce.number().int().positive().optional(),
  page: pageSchema,
  limit: limitSchema
});

export const duesQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: pageSchema,
  limit: limitSchema
});

export const billingSettingsSchema = z
  .object({
    cgstRate: z.number().min(0).max(100),
    sgstRate: z.number().min(0).max(100),
    expiringDays: z.number().int().min(0).max(365),
    freezeMaxDays: z.number().int().min(0).max(365),
    receiptPrefix: z.string().trim().regex(/^[A-Za-z0-9_-]{1,12}$/),
    invoicePrefix: z.string().trim().regex(/^[A-Za-z0-9_-]{1,12}$/),
    dunningRetryDays: z.number().int().min(1).max(30).optional()
  })
  .strict();

export type PlanInput = z.infer<typeof planInputSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type CouponInput = z.infer<typeof couponInputSchema>;
export type ComboInput = z.infer<typeof comboInputSchema>;
export type BillingSettingsInput = z.infer<typeof billingSettingsSchema>;
export type SaleInput = z.infer<typeof saleInputSchema>;
export type RenewInput = z.infer<typeof renewInputSchema>;
export type PaymentInput = z.infer<typeof paymentInputSchema>;
export type FreezeInput = z.infer<typeof freezeInputSchema>;
export type ExtendInput = z.infer<typeof extendInputSchema>;
export type CancelInput = z.infer<typeof cancelInputSchema>;
export type TransferInput = z.infer<typeof transferInputSchema>;
export type ChangePlanInput = z.infer<typeof changePlanInputSchema>;
export type EditPaymentInput = z.infer<typeof editPaymentSchema>;
export type WriteOffInput = z.infer<typeof writeOffSchema>;
export type ListSubscriptionsQuery = z.infer<typeof listSubscriptionsQuerySchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type DuesQuery = z.infer<typeof duesQuerySchema>;

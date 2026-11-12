import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ORDER_STATUSES = ["pending", "confirmed", "collected", "cancelled"] as const;
export const PAYMENT_STATUSES = ["pending", "paid", "cancelled", "failed"] as const;
export const PAYMENT_TYPES = ["Online", "Cash", "Card", "UPI"] as const;

export const orderQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25)
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.from && input.to && input.to < input.from) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: "End date must be on or after the start date"
      });
    }
  });

export const orderUpdateSchema = z
  .object({
    status: z.enum(ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    paymentType: z.enum(PAYMENT_TYPES).optional(),
    receivedPaise: z.number().int().min(0).optional()
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type OrderQuery = z.infer<typeof orderQuerySchema>;
export type OrderUpdateInput = z.infer<typeof orderUpdateSchema>;

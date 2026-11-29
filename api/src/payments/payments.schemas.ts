import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const createOrderSchema = z
  .object({
    clientId: z.number().int().positive(),
    purpose: z.enum(["dues", "renewal"]),
    subscriptionId: z.number().int().positive().optional(),
    planId: z.number().int().positive().optional(),
    startDate: isoDate.optional(),
    trainerId: z.number().int().positive().optional()
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.purpose === "dues" && !value.subscriptionId) {
      ctx.addIssue({
        code: "custom",
        path: ["subscriptionId"],
        message: "A subscription is required for a dues payment."
      });
    }
    if (value.purpose === "renewal" && !value.planId) {
      ctx.addIssue({
        code: "custom",
        path: ["planId"],
        message: "A plan is required for a renewal payment."
      });
    }
  });

export const mockPaySchema = z
  .object({
    outcome: z.enum(["captured", "failed"])
  })
  .strict();

export const createMandateSchema = z
  .object({
    clientId: z.number().int().positive(),
    planId: z.number().int().positive()
  })
  .strict();

export const listMandatesQuerySchema = z.object({
  clientId: z.coerce.number().int().positive()
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type MockPayInput = z.infer<typeof mockPaySchema>;
export type CreateMandateInput = z.infer<typeof createMandateSchema>;
export type ListMandatesQuery = z.infer<typeof listMandatesQuerySchema>;

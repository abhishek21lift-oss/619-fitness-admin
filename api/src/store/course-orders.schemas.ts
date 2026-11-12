import { z } from "zod";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const courseOrderQuerySchema = z
  .object({
    from: dateString.optional(),
    to: dateString.optional(),
    q: z.string().trim().max(100).optional()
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

export type CourseOrderQuery = z.infer<typeof courseOrderQuerySchema>;

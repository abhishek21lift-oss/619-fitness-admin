import { z } from "zod";

const id = z.number().int().positive();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z.union([z.literal(""), z.null(), dateString]).optional();

const programFields = {
  description: optionalText(2000),
  schedule: optionalText(255),
  startDate: optionalDate,
  endDate: optionalDate,
  capacity: z.number().int().min(0).optional(),
  trainerId: id.nullable().optional(),
  pricePaise: z.number().int().min(0).optional(),
  active: z.boolean().optional()
};

function refineDates(
  input: { startDate?: string | null; endDate?: string | null },
  ctx: z.RefinementCtx
) {
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date must be on or after the start date"
    });
  }
}

export const createProgramSchema = z
  .object({
    ...programFields,
    name: z.string().trim().min(1, "Name is required").max(120)
  })
  .strict()
  .superRefine(refineDates);

export const updateProgramSchema = z
  .object({
    ...programFields,
    name: z.string().trim().min(1, "Name is required").max(120).optional()
  })
  .strict()
  .superRefine(refineDates);

export const listProgramsQuerySchema = z.object({
  active: z.enum(["0", "1"]).optional(),
  q: z.string().trim().optional()
});

export const programMembersSchema = z
  .object({
    clientIds: z.array(id).min(1, "Choose at least one member")
  })
  .strict();

export const programAttendanceQuerySchema = z.object({
  programId: z.coerce.number().int().positive().optional()
});

export type CreateProgramInput = z.infer<typeof createProgramSchema>;
export type UpdateProgramInput = z.infer<typeof updateProgramSchema>;
export type ListProgramsQuery = z.infer<typeof listProgramsQuerySchema>;
export type ProgramMembersInput = z.infer<typeof programMembersSchema>;
export type ProgramAttendanceQuery = z.infer<typeof programAttendanceQuerySchema>;

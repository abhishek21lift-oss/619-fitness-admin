import { z } from "zod";

export const briefingSchema = z.object({ refresh: z.boolean().optional().default(false) }).strict();
export type BriefingInput = z.infer<typeof briefingSchema>;

export const draftMessageSchema = z
  .object({
    clientId: z.number().int().positive(),
    kind: z.enum(["renewal", "winback", "payment"])
  })
  .strict();
export type DraftMessageInput = z.infer<typeof draftMessageSchema>;

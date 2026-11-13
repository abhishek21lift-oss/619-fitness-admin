import { z } from "zod";

export const briefingSchema = z.object({ refresh: z.boolean().optional().default(false) }).strict();
export type BriefingInput = z.infer<typeof briefingSchema>;

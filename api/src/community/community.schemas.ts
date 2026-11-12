import { z } from "zod";

export const communityPostQuerySchema = z
  .object({
    status: z.enum(["pending", "approved", "rejected", "all"]).default("pending")
  })
  .strict();

export const communityPostModerateSchema = z
  .object({ status: z.enum(["approved", "rejected"]) })
  .strict();

export type CommunityPostQuery = z.infer<typeof communityPostQuerySchema>;
export type CommunityPostModerateInput = z.infer<typeof communityPostModerateSchema>;

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const challengeFields = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    description: optionalText(5000),
    startDate: dateString,
    endDate: dateString,
    rules: optionalText(5000),
    status: z.enum(["draft", "active", "completed"]).optional()
  })
  .strict();

const datesInOrder = (input: { startDate: string; endDate: string }) => input.endDate >= input.startDate;

export const challengeCreateSchema = challengeFields.refine(datesInOrder, {
  message: "End date cannot be before start date",
  path: ["endDate"]
});

export const challengeUpdateSchema = challengeFields
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field")
  .refine(
    (input) =>
      !input.startDate || !input.endDate || datesInOrder({ startDate: input.startDate, endDate: input.endDate }),
    { message: "End date cannot be before start date", path: ["endDate"] }
  );

export const challengeTeamCreateSchema = z
  .object({ name: z.string().trim().min(1, "Team name is required").max(120) })
  .strict();

export const challengeMemberCreateSchema = z
  .object({ clientId: z.number().int().positive() })
  .strict();

export type ChallengeCreateInput = z.infer<typeof challengeCreateSchema>;
export type ChallengeUpdateInput = z.infer<typeof challengeUpdateSchema>;
export type ChallengeTeamCreateInput = z.infer<typeof challengeTeamCreateSchema>;
export type ChallengeMemberCreateInput = z.infer<typeof challengeMemberCreateSchema>;

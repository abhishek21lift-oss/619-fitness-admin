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

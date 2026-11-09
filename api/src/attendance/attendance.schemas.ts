import { z } from "zod";

const id = z.number().int().positive();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const checkInSchema = z
  .object({
    clientId: id,
    batchId: id.nullable().optional()
  })
  .strict();

export const trafficQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  q: z.string().trim().optional(),
  status: z.string().trim().optional(),
  current: z.enum(["0", "1"]).optional()
});

export const leaderboardQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional()
});

export const staffMonthQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional()
});

export const markStaffAttendanceSchema = z
  .object({
    date: dateString.optional(),
    status: z.enum(["present", "absent", "leave", "half_day"]),
    userIds: z.array(id).min(1, "Select at least one staff member")
  })
  .strict();

export type CheckInInput = z.infer<typeof checkInSchema> & {
  source?: "manual" | "class";
};
export type TrafficQuery = z.infer<typeof trafficQuerySchema>;
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;
export type StaffMonthQuery = z.infer<typeof staffMonthQuerySchema>;
export type MarkStaffAttendanceInput = z.infer<typeof markStaffAttendanceSchema>;

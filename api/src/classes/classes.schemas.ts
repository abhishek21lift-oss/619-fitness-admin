import { z } from "zod";

export const SESSION_STATUSES = ["scheduled", "cancelled", "deleted", "completed"] as const;
export const BOOKING_STATUSES = [
  "booked",
  "attended",
  "no_show",
  "cancelled",
  "waiting"
] as const;

const id = z.number().int().positive();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeString = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");
const optionalText = (max = 255) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .union([z.literal(""), z.null(), dateString])
  .optional();

const slotSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startTime: timeString,
    endTime: timeString,
    gender: z.string().trim().max(20).nullable().optional()
  })
  .strict();

function refineBatch(
  input: {
    slots?: Array<{ weekday: number; startTime: string; endTime: string }>;
    startDate?: string | null;
    endDate?: string | null;
  },
  ctx: z.RefinementCtx
) {
  const weekdays = new Set<number>();
  (input.slots ?? []).forEach((slot, index) => {
    if (slot.endTime <= slot.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["slots", index, "endTime"],
        message: "End time must be after the start time"
      });
    }
    if (weekdays.has(slot.weekday)) {
      ctx.addIssue({
        code: "custom",
        path: ["slots", index, "weekday"],
        message: "Each weekday can only appear once"
      });
    }
    weekdays.add(slot.weekday);
  });
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    ctx.addIssue({
      code: "custom",
      path: ["endDate"],
      message: "End date must be on or after the start date"
    });
  }
}

const batchFields = {
  info: optionalText(2000),
  capacity: z.number().int().min(0).optional(),
  room: optionalText(120),
  trainerId: id.nullable().optional(),
  serviceId: id.nullable().optional(),
  startDate: optionalDate,
  endDate: optionalDate,
  gender: z.string().trim().max(20).optional(),
  slots: z.array(slotSchema).optional()
};

export const createBatchSchema = z
  .object({
    ...batchFields,
    name: z.string().trim().min(1, "Name is required").max(120)
  })
  .strict()
  .superRefine(refineBatch);

export const updateBatchSchema = z
  .object({
    ...batchFields,
    name: z.string().trim().min(1, "Name is required").max(120).optional()
  })
  .partial()
  .strict()
  .superRefine(refineBatch);

export const listBatchesQuerySchema = z.object({
  active: z.enum(["0", "1"]).optional()
});

export const batchMembersSchema = z
  .object({
    clientIds: z.array(id).min(1, "Choose at least one member")
  })
  .strict();

export const createSessionSchema = z
  .object({
    batchId: id,
    date: dateString.optional(),
    startTime: timeString.optional(),
    endTime: timeString.optional(),
    capacity: z.number().int().min(0).optional(),
    room: optionalText(120),
    trainerId: id.nullable().optional()
  })
  .strict();

export const listSessionsQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  batchId: z.coerce.number().int().positive().optional(),
  status: z.enum(SESSION_STATUSES).optional()
});

export const sessionStatusSchema = z
  .object({
    status: z.enum(SESSION_STATUSES)
  })
  .strict();

export const bookSchema = z
  .object({
    clientId: id
  })
  .strict();

export const bookingStatusSchema = z
  .object({
    status: z.enum(BOOKING_STATUSES)
  })
  .strict();

export const batchAttendanceQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional()
});

export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;
export type ListBatchesQuery = z.infer<typeof listBatchesQuerySchema>;
export type BatchMembersInput = z.infer<typeof batchMembersSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
export type SessionStatusInput = z.infer<typeof sessionStatusSchema>;
export type BookInput = z.infer<typeof bookSchema>;
export type BookingStatusInput = z.infer<typeof bookingStatusSchema>;
export type BatchAttendanceQuery = z.infer<typeof batchAttendanceQuerySchema>;
export type BookingStatus = BookingStatusInput["status"];

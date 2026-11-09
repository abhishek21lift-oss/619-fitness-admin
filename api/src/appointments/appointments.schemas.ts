import { z } from "zod";

export const APPOINTMENT_STATUSES = [
  "open",
  "no_action",
  "attended",
  "no_show",
  "cancelled",
  "confirmed",
  "wait_list",
  "other"
] as const;

export const APPOINTMENT_PURPOSES = [
  "Meeting",
  "Class",
  "Diet Consultation",
  "PT Session",
  "Live Video Session",
  "Telephonic appointment",
  "Therapy",
  "Wellness Profile"
] as const;

const id = z.number().int().positive();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeString = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");

const appointmentFields = {
  clientId: id,
  purpose: z.string().trim().min(1, "Purpose is required").max(120),
  date: dateString,
  startTime: timeString,
  endTime: timeString,
  handledBy: id.nullable().optional(),
  room: z.string().trim().max(120).nullable().optional(),
  comments: z.string().trim().max(2000).nullable().optional(),
  notifyClient: z.boolean().optional()
};

export const createAppointmentSchema = z
  .object({
    ...appointmentFields,
    status: z.enum(APPOINTMENT_STATUSES).optional()
  })
  .strict();

export const updateAppointmentSchema = z.object(appointmentFields).partial().strict();

export const listAppointmentsQuerySchema = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  purpose: z.string().trim().optional(),
  staffId: z.coerce.number().int().positive().optional()
});

export const appointmentStatusSchema = z
  .object({
    status: z.enum(APPOINTMENT_STATUSES)
  })
  .strict();

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;
export type AppointmentStatusInput = z.infer<typeof appointmentStatusSchema>;

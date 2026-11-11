import { z } from "zod";

export const listQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    q: z.string().trim().max(100).optional()
  })
  .strict();

const dayList = z.array(z.string().trim().min(1).max(80)).max(31);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const workoutCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    goal: optionalText(160),
    level: optionalText(80),
    days: dayList.optional(),
    active: z.boolean().optional()
  })
  .strict();

export const workoutUpdateSchema = workoutCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const dietCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    calories: z.number().int().min(0).max(20000).nullable().optional(),
    meals: dayList.optional(),
    active: z.boolean().optional()
  })
  .strict();

export const dietUpdateSchema = dietCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const exerciseCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    muscleGroup: optionalText(80),
    equipment: optionalText(120),
    mediaUrl: optionalText(500),
    active: z.boolean().optional()
  })
  .strict();

export const exerciseUpdateSchema = exerciseCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const CONTENT_TYPES = ["recipe", "diet_item"] as const;

export const contentCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    body: optionalText(2000),
    image: optionalText(500),
    sortOrder: z.number().int().min(0).optional(),
    active: z.boolean().optional()
  })
  .strict();

export const contentUpdateSchema = contentCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const measurementSettingsSchema = z
  .object({
    fields: z.array(z.string().trim().min(1).max(60)).max(30)
  })
  .strict();

export const assignmentKindSchema = z.enum(["workout", "diet"]);
export const assignmentCreateSchema = z
  .object({
    kind: assignmentKindSchema,
    planId: z.number().int().positive()
  })
  .strict();

export type ListQuery = z.infer<typeof listQuerySchema>;
export type WorkoutCreateInput = z.infer<typeof workoutCreateSchema>;
export type WorkoutUpdateInput = z.infer<typeof workoutUpdateSchema>;
export type DietCreateInput = z.infer<typeof dietCreateSchema>;
export type DietUpdateInput = z.infer<typeof dietUpdateSchema>;
export type ExerciseCreateInput = z.infer<typeof exerciseCreateSchema>;
export type ExerciseUpdateInput = z.infer<typeof exerciseUpdateSchema>;
export type ContentType = (typeof CONTENT_TYPES)[number];
export type ContentCreateInput = z.infer<typeof contentCreateSchema>;
export type ContentUpdateInput = z.infer<typeof contentUpdateSchema>;
export type MeasurementSettingsInput = z.infer<typeof measurementSettingsSchema>;
export type AssignmentKind = z.infer<typeof assignmentKindSchema>;
export type AssignmentCreateInput = z.infer<typeof assignmentCreateSchema>;

import { z } from "zod";
import { todayISO } from "../common/dates.js";

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");
const money = z.number().int().min(0);

export const payrollQuerySchema = z
  .object({ month: monthString.default(todayISO().slice(0, 7)) })
  .strict();

export const payrollGenerateSchema = z.object({ month: monthString }).strict();

export const payrollUpdateSchema = z
  .object({ incentivesPaise: money.optional(), deductionsPaise: money.optional() })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type PayrollQuery = z.infer<typeof payrollQuerySchema>;
export type PayrollGenerateInput = z.infer<typeof payrollGenerateSchema>;
export type PayrollUpdateInput = z.infer<typeof payrollUpdateSchema>;

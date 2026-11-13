import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3002),
  UPLOAD_DIR: z.string().default("../uploads"),
  SESSION_COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  OPENAPI_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  AI_PROVIDER: z.enum(["mock", "openai", "anthropic", "google"]).default("mock"),
  AI_MODEL: z.string().optional(),
  AI_BASE_URL: z.string().optional(),
  AI_API_KEY: z.string().optional(),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(400),
  AI_DAILY_QUOTA: z.coerce.number().int().positive().default(20),
  AI_MONTHLY_BUDGET_PAISE: z.coerce.number().int().nonnegative().default(50000),
  AI_INPUT_PRICE_PAISE_PER_1K: z.coerce.number().nonnegative().default(0),
  AI_OUTPUT_PRICE_PAISE_PER_1K: z.coerce.number().nonnegative().default(0)
});

export type Env = z.infer<typeof schema>;

export function loadEnv(): Env {
  return schema.parse(process.env);
}

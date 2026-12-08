import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3002),
  REALTIME_ORIGIN: z.string().url().default("http://localhost:3001"),
  UPLOAD_DIR: z.string().default("../uploads"),
  SESSION_COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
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
  AI_OUTPUT_PRICE_PAISE_PER_1K: z.coerce.number().nonnegative().default(0),
  RAZORPAY_PROVIDER: z.enum(["mock", "razorpay"]).default("mock"),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_BASE_URL: z.string().url().default("https://api.razorpay.com/v1"),
  MESSAGING_PROVIDER: z.enum(["outbox", "http"]).default("outbox"),
  MESSAGING_WEBHOOK_URL: z.string().url().optional(),
  MESSAGING_WEBHOOK_TOKEN: z.string().optional(),
  BIOMETRIC_PUSH_TOKEN: z.string().optional()
}).superRefine((value, ctx) => {
  if (value.RAZORPAY_PROVIDER === "razorpay") {
    for (const key of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] as const) {
      if (!value[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} is required when RAZORPAY_PROVIDER=razorpay.`
        });
      }
    }
  }
  if (value.MESSAGING_PROVIDER === "http" && !value.MESSAGING_WEBHOOK_URL) {
    ctx.addIssue({
      code: "custom",
      path: ["MESSAGING_WEBHOOK_URL"],
      message: "MESSAGING_WEBHOOK_URL is required when MESSAGING_PROVIDER=http."
    });
  }
});

export type Env = z.infer<typeof schema>;

export function loadEnv(): Env {
  return schema.parse(process.env);
}

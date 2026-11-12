import { z } from "zod";

const bool = z.boolean().optional();
const text = (max: number) => z.string().trim().max(max).optional();

const basicSchema = z
  .object({
    has_biometric: bool,
    essl_server: text(120),
    biometric_serial: text(120),
    biometric_serial_two: text(120),
    enable_pt_biometric: bool,
    biometric_email_alert: bool,
    biometric_alert_email: text(160),
    has_vital: bool,
    vital_device_id: text(120),
    vital_mqtt_client_id: text(120),
    vital_display_message: text(500),
    vital_display_ou_id: text(120)
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

const extendedSchema = z
  .object({
    block_expired: bool,
    checkout_mode: z.enum(["Alternate", "Direct"]).optional(),
    block_balance: bool,
    block_freeze: bool,
    record_checkout: bool,
    stop_staff_duplicate: bool,
    stop_trainer_duplicate: bool,
    personal_training_filter: bool,
    checkout_time: z.number().int().min(0).max(1440).optional(),
    alert_email: text(160)
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const biometricsSettingsSchema = z
  .object({ basic: basicSchema.optional(), extended: extendedSchema.optional() })
  .strict()
  .refine((input) => input.basic !== undefined || input.extended !== undefined, "Provide basic or extended settings");

export const biometricDeviceCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(160),
    serialNumber: z.string().trim().max(120).nullable().optional(),
    deviceType: z.string().trim().max(60).optional(),
    server: z.string().trim().max(60).optional()
  })
  .strict();

export type BiometricsSettingsInput = z.infer<typeof biometricsSettingsSchema>;
export type BiometricDeviceCreateInput = z.infer<typeof biometricDeviceCreateSchema>;

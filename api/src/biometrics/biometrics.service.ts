import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type {
  BiometricDeviceCreateInput,
  BiometricsSettingsInput
} from "./biometrics.schemas.js";
import { serializeDevice } from "./biometrics.serializers.js";

const BASIC_DEFAULTS = {
  has_biometric: false,
  essl_server: "EPUSH SERVER",
  biometric_serial: "",
  biometric_serial_two: "",
  enable_pt_biometric: false,
  biometric_email_alert: false,
  biometric_alert_email: "",
  has_vital: false,
  vital_device_id: "",
  vital_mqtt_client_id: "",
  vital_display_message: "",
  vital_display_ou_id: ""
};

const EXTENDED_DEFAULTS = {
  block_expired: true,
  checkout_mode: "Alternate" as "Alternate" | "Direct",
  block_balance: false,
  block_freeze: true,
  record_checkout: true,
  stop_staff_duplicate: true,
  stop_trainer_duplicate: true,
  personal_training_filter: false,
  checkout_time: 15,
  alert_email: ""
};

function notFound(): ApiError {
  return new ApiError(404, "NOT_FOUND", "Device not found.");
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value === true || value === 1 || value === "1";
}

function asText(value: unknown, fallback: string): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  return Math.max(0, Math.floor(Number(value) || 0));
}

function parseJson(value: string | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function storedDefaults(
  defaults: Record<string, boolean | string | number>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [
      key,
      typeof value === "boolean" ? (value ? 1 : 0) : value
    ])
  );
}

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class BiometricsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const [basicRow, extendedRow, devices] = await Promise.all([
      this.prisma.setting.findUnique({
        where: { branchId_key: { branchId, key: "fc_settings" } }
      }),
      this.prisma.setting.findUnique({
        where: { branchId_key: { branchId, key: "biometric_extended" } }
      }),
      this.prisma.biometricDevice.findMany({
        where: { branchId },
        orderBy: { id: "desc" }
      })
    ]);

    return {
      basic: this.viewBasic(parseJson(basicRow?.value)),
      extended: this.viewExtended(parseJson(extendedRow?.value)),
      devices: devices.map(serializeDevice)
    };
  }

  async updateSettings(user: SessionUser, input: BiometricsSettingsInput) {
    const branchId = resolveBranchId(user);
    const [basicRow, extendedRow] = await Promise.all([
      this.prisma.setting.findUnique({
        where: { branchId_key: { branchId, key: "fc_settings" } }
      }),
      this.prisma.setting.findUnique({
        where: { branchId_key: { branchId, key: "biometric_extended" } }
      })
    ]);
    const basic = basicRow
      ? { ...parseJson(basicRow.value) }
      : storedDefaults(BASIC_DEFAULTS);
    const extended = extendedRow
      ? { ...parseJson(extendedRow.value) }
      : storedDefaults(EXTENDED_DEFAULTS);

    for (const [key, value] of Object.entries(input.basic ?? {})) {
      if (value === undefined) continue;
      basic[key] = typeof value === "boolean" ? (value ? 1 : 0) : value;
    }
    for (const [key, value] of Object.entries(input.extended ?? {})) {
      if (value === undefined) continue;
      extended[key] = typeof value === "boolean" ? (value ? 1 : 0) : value;
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.basic !== undefined) {
        const value = JSON.stringify(basic);
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key: "fc_settings" } },
          update: { value },
          create: { branchId, key: "fc_settings", value }
        });
      }
      if (input.extended !== undefined) {
        const value = JSON.stringify(extended);
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key: "biometric_extended" } },
          update: { value },
          create: { branchId, key: "biometric_extended", value }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "biometric.settings",
        entity: "settings",
        details: { basic: input.basic ?? null, extended: input.extended ?? null }
      });
    });

    return {
      basic: this.viewBasic(basic),
      extended: this.viewExtended(extended)
    };
  }

  async createDevice(user: SessionUser, input: BiometricDeviceCreateInput) {
    const branchId = resolveBranchId(user);
    const device = await this.prisma.$transaction(async (tx) => {
      const row = await tx.biometricDevice.create({
        data: {
          branchId,
          name: input.name,
          serialNumber: nullableText(input.serialNumber),
          deviceType: input.deviceType ?? "Attendance",
          server: input.server ?? "ESSL"
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "biometric.device.create",
        entity: "biometric_device",
        entityId: row.id,
        details: { name: row.name }
      });
      return row;
    });
    return serializeDevice(device);
  }

  async deleteDevice(user: SessionUser, id: number) {
    const branchId = resolveBranchId(user);
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.biometricDevice.deleteMany({ where: { id, branchId } });
      if (result.count === 0) throw notFound();
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "biometric.device.delete",
        entity: "biometric_device",
        entityId: id
      });
    });
  }

  private viewBasic(raw: Record<string, unknown>) {
    return {
      has_biometric: asBoolean(raw.has_biometric, BASIC_DEFAULTS.has_biometric),
      essl_server: asText(raw.essl_server, BASIC_DEFAULTS.essl_server),
      biometric_serial: asText(raw.biometric_serial, BASIC_DEFAULTS.biometric_serial),
      biometric_serial_two: asText(raw.biometric_serial_two, BASIC_DEFAULTS.biometric_serial_two),
      enable_pt_biometric: asBoolean(raw.enable_pt_biometric, BASIC_DEFAULTS.enable_pt_biometric),
      biometric_email_alert: asBoolean(
        raw.biometric_email_alert,
        BASIC_DEFAULTS.biometric_email_alert
      ),
      biometric_alert_email: asText(
        raw.biometric_alert_email,
        BASIC_DEFAULTS.biometric_alert_email
      ),
      has_vital: asBoolean(raw.has_vital, BASIC_DEFAULTS.has_vital),
      vital_device_id: asText(raw.vital_device_id, BASIC_DEFAULTS.vital_device_id),
      vital_mqtt_client_id: asText(
        raw.vital_mqtt_client_id,
        BASIC_DEFAULTS.vital_mqtt_client_id
      ),
      vital_display_message: asText(
        raw.vital_display_message,
        BASIC_DEFAULTS.vital_display_message
      ),
      vital_display_ou_id: asText(
        raw.vital_display_ou_id,
        BASIC_DEFAULTS.vital_display_ou_id
      )
    };
  }

  private viewExtended(raw: Record<string, unknown>) {
    return {
      block_expired: asBoolean(raw.block_expired, EXTENDED_DEFAULTS.block_expired),
      checkout_mode:
        raw.checkout_mode === "Direct" || raw.checkout_mode === "Alternate"
          ? raw.checkout_mode
          : EXTENDED_DEFAULTS.checkout_mode,
      block_balance: asBoolean(raw.block_balance, EXTENDED_DEFAULTS.block_balance),
      block_freeze: asBoolean(raw.block_freeze, EXTENDED_DEFAULTS.block_freeze),
      record_checkout: asBoolean(raw.record_checkout, EXTENDED_DEFAULTS.record_checkout),
      stop_staff_duplicate: asBoolean(
        raw.stop_staff_duplicate,
        EXTENDED_DEFAULTS.stop_staff_duplicate
      ),
      stop_trainer_duplicate: asBoolean(
        raw.stop_trainer_duplicate,
        EXTENDED_DEFAULTS.stop_trainer_duplicate
      ),
      personal_training_filter: asBoolean(
        raw.personal_training_filter,
        EXTENDED_DEFAULTS.personal_training_filter
      ),
      checkout_time: asNumber(raw.checkout_time, EXTENDED_DEFAULTS.checkout_time),
      alert_email: asText(raw.alert_email, EXTENDED_DEFAULTS.alert_email)
    };
  }
}

import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { kolkataDayEnd, kolkataDayStart } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { findRecipients } from "../notifications/recipients.js";
import { NOTIFICATION_GROUPS } from "../notifications/notifications.schemas.js";
import type {
  EmailSettingsInput,
  EmailTestInput,
  SmsBulkInput,
  SmsHistoryQuery,
  SmsRechargeInput,
  SmsSettingsInput
} from "./messaging.schemas.js";
import { serializeMessage, serializeRecharge } from "./messaging.serializers.js";
import { deliver, deliveryMode, providerName } from "./delivery.js";

const SMS_ACTIVATION_DEFAULTS = { entity_id: "", sender_id: "", template_id: "" };

const DLT_DEFAULTS = {
  operator: "VIL POWER",
  entity_id: "",
  header_id: "",
  template_id: "",
  vendor_otp_template_id: "",
  vendor_api_key: "",
  customer_app_name: "",
  customer_app_hash: "",
  trainer_app_name: "",
  trainer_app_hash: "",
  sender_id: "",
  otp_message: "Your verification code is {{otp}}. It expires in {{minutes}} minutes.",
  otp_length: 6,
  otp_expiry_minutes: 10,
  whatsapp_otp: false,
  firebase_otp: false,
  truecaller: false,
  allow_abroad_otp: false
};

const EMAIL_DEFAULTS = {
  hostname: "",
  port: 587,
  security: "TLS (587)" as "TLS (587)" | "SSL (465)",
  username: "",
  sender_name: "",
  sender_email: ""
};

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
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

function nullableText(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

@Injectable()
export class MessagingService {
  constructor(private readonly prisma: PrismaService) {}

  async get(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const [settings, creditSum, used, recharges, smsHistory, emailHistory, services] =
      await Promise.all([
        this.prisma.setting.findMany({
          where: {
            branchId,
            key: { in: ["sms_activation", "dlt_otp", "email_settings"] }
          }
        }),
        this.prisma.smsRecharge.aggregate({
          where: { branchId },
          _sum: { credits: true }
        }),
        this.prisma.message.count({ where: { branchId, channel: "sms" } }),
        this.prisma.smsRecharge.findMany({
          where: { branchId },
          orderBy: { id: "desc" },
          take: 50
        }),
        this.prisma.message.findMany({
          where: { branchId, channel: "sms" },
          orderBy: { id: "desc" },
          take: 200
        }),
        this.prisma.message.findMany({
          where: { branchId, channel: "email" },
          orderBy: { id: "desc" },
          take: 100
        }),
        this.prisma.service.findMany({
          where: { branchId, active: true },
          select: { id: true, name: true },
          orderBy: { name: "asc" }
        })
      ]);

    const byKey = new Map(settings.map((row) => [row.key, row.value]));
    const credits = creditSum._sum.credits ?? 0;

    return {
      sms: {
        activation: this.viewActivation(parseJson(byKey.get("sms_activation"))),
        dlt_otp: this.viewDlt(parseJson(byKey.get("dlt_otp"))),
        credits,
        used,
        balance: credits - used,
        recharges: recharges.map(serializeRecharge),
        history: smsHistory.map(serializeMessage)
      },
      email: {
        settings: this.viewEmail(parseJson(byKey.get("email_settings"))),
        history: emailHistory.map(serializeMessage)
      },
      groups: NOTIFICATION_GROUPS.map((group) => ({ ...group })),
      services,
      delivery: deliveryMode()
    };
  }

  async processQueue(limit = 25) {
    const rows = await this.prisma.message.findMany({
      where: { status: "queued", provider: "http" },
      orderBy: { id: "asc" },
      take: limit
    });
    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      const result = await deliver(row);
      if (result === "skipped") continue;
      await this.prisma.message.update({
        where: { id: row.id },
        data:
          result === "sent"
            ? { status: "sent", sentAt: new Date(), error: null }
            : { status: "failed", error: "Delivery failed" }
      });
      if (result === "sent") sent += 1;
      else failed += 1;
    }
    return { processed: sent + failed, sent, failed };
  }

  async updateSmsSettings(user: SessionUser, input: SmsSettingsInput) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.setting.findMany({
      where: { branchId, key: { in: ["sms_activation", "dlt_otp"] } }
    });
    const byKey = new Map(rows.map((row) => [row.key, row.value]));
    const activationRow = byKey.get("sms_activation");
    const dltRow = byKey.get("dlt_otp");
    const activation = activationRow
      ? { ...parseJson(activationRow) }
      : storedDefaults(SMS_ACTIVATION_DEFAULTS);
    const dlt = dltRow ? { ...parseJson(dltRow) } : storedDefaults(DLT_DEFAULTS);

    for (const [key, value] of Object.entries(input.activation ?? {})) {
      if (value === undefined) continue;
      activation[key] = value;
    }
    for (const [key, value] of Object.entries(input.dlt_otp ?? {})) {
      if (value === undefined) continue;
      dlt[key] = typeof value === "boolean" ? (value ? 1 : 0) : value;
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.activation !== undefined) {
        const value = JSON.stringify(activation);
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key: "sms_activation" } },
          update: { value },
          create: { branchId, key: "sms_activation", value }
        });
      }
      if (input.dlt_otp !== undefined) {
        const value = JSON.stringify(dlt);
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key: "dlt_otp" } },
          update: { value },
          create: { branchId, key: "dlt_otp", value }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "sms.settings",
        entity: "settings",
        details: { activation: input.activation ?? null, dlt_otp: input.dlt_otp ?? null }
      });
    });

    return {
      activation: this.viewActivation(activation),
      dlt_otp: this.viewDlt(dlt)
    };
  }

  async recharge(user: SessionUser, input: SmsRechargeInput) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.smsRecharge.create({
        data: {
          branchId,
          credits: input.credits,
          amountPaise: input.amountPaise ?? 0,
          reference: nullableText(input.reference),
          createdBy: user.id
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "sms.recharge",
        entity: "sms_recharge",
        entityId: created.id,
        details: { credits: created.credits, amountPaise: created.amountPaise }
      });
      return created;
    });
    return serializeRecharge(row);
  }

  async bulk(user: SessionUser, input: SmsBulkInput) {
    const branchId = resolveBranchId(user);

    if (input.serviceId !== undefined) {
      const service = await this.prisma.service.findFirst({
        where: { id: input.serviceId, branchId, active: true },
        select: { id: true }
      });
      if (!service) throw invalid({ serviceId: "Service not found" });
    }

    const recipients = await findRecipients(
      this.prisma,
      branchId,
      input.group,
      input.serviceId
    );

    await this.prisma.$transaction(async (tx) => {
      if (recipients.length > 0) {
        await tx.message.createMany({
          data: recipients.map((client) => ({
            branchId,
            channel: "sms",
            clientId: client.id,
            recipient: client.phone,
            subject: "Bulk campaign",
            body: input.body.replace(/\{\{\s*name\s*\}\}/gi, client.firstName || "member"),
            status: "queued",
            provider: providerName(),
            relatedType: "campaign",
            createdBy: user.id
          }))
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "sms.bulk",
        entity: "message",
        details: { group: input.group, serviceId: input.serviceId ?? null, count: recipients.length }
      });
    });

    return { queued: recipients.length };
  }

  async smsHistory(user: SessionUser, query: SmsHistoryQuery) {
    const branchId = resolveBranchId(user);
    const where: Prisma.MessageWhereInput = {
      branchId,
      channel: "sms",
      ...(query.relatedType ? { relatedType: query.relatedType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: kolkataDayStart(query.from) } : {}),
              ...(query.to ? { lte: kolkataDayEnd(query.to) } : {})
            }
          }
        : {})
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.message.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit
      }),
      this.prisma.message.count({ where })
    ]);
    return {
      rows: rows.map(serializeMessage),
      total,
      page: query.page,
      limit: query.limit
    };
  }

  async emailHistory(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const rows = await this.prisma.message.findMany({
      where: { branchId, channel: "email" },
      orderBy: { id: "desc" },
      take: 100
    });
    return { rows: rows.map(serializeMessage) };
  }

  async updateEmailSettings(user: SessionUser, input: EmailSettingsInput) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "email_settings" } }
    });
    const current = row ? parseJson(row.value) : storedDefaults(EMAIL_DEFAULTS);
    const keyMap: Record<string, string> = {
      senderName: "sender_name",
      senderEmail: "sender_email"
    };

    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      current[keyMap[key] ?? key] = value;
    }

    const value = JSON.stringify(current);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "email_settings" } },
        update: { value },
        create: { branchId, key: "email_settings", value }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "email.settings",
        entity: "settings",
        details: { ...input }
      });
    });

    return this.viewEmail(current);
  }

  async sendTestEmail(user: SessionUser, input: EmailTestInput) {
    const branchId = resolveBranchId(user);
    await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          branchId,
          channel: "email",
          recipient: input.recipient,
          subject: "Test email",
          body: "This is a test message. It is delivered when MESSAGING_PROVIDER=http.",
          status: "queued",
          provider: providerName(),
          relatedType: "test",
          createdBy: user.id
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "email.test",
        entity: "message",
        entityId: created.id,
        details: { recipient: created.recipient }
      });
    });
    return { queued: 1 };
  }

  private viewActivation(raw: Record<string, unknown>) {
    return {
      entity_id: asText(raw.entity_id, SMS_ACTIVATION_DEFAULTS.entity_id),
      sender_id: asText(raw.sender_id, SMS_ACTIVATION_DEFAULTS.sender_id),
      template_id: asText(raw.template_id, SMS_ACTIVATION_DEFAULTS.template_id)
    };
  }

  private viewDlt(raw: Record<string, unknown>) {
    return {
      operator: asText(raw.operator, DLT_DEFAULTS.operator),
      entity_id: asText(raw.entity_id, DLT_DEFAULTS.entity_id),
      header_id: asText(raw.header_id, DLT_DEFAULTS.header_id),
      template_id: asText(raw.template_id, DLT_DEFAULTS.template_id),
      vendor_otp_template_id: asText(
        raw.vendor_otp_template_id,
        DLT_DEFAULTS.vendor_otp_template_id
      ),
      vendor_api_key: asText(raw.vendor_api_key, DLT_DEFAULTS.vendor_api_key),
      customer_app_name: asText(raw.customer_app_name, DLT_DEFAULTS.customer_app_name),
      customer_app_hash: asText(raw.customer_app_hash, DLT_DEFAULTS.customer_app_hash),
      trainer_app_name: asText(raw.trainer_app_name, DLT_DEFAULTS.trainer_app_name),
      trainer_app_hash: asText(raw.trainer_app_hash, DLT_DEFAULTS.trainer_app_hash),
      sender_id: asText(raw.sender_id, DLT_DEFAULTS.sender_id),
      otp_message: asText(raw.otp_message, DLT_DEFAULTS.otp_message),
      otp_length: asNumber(raw.otp_length, DLT_DEFAULTS.otp_length),
      otp_expiry_minutes: asNumber(
        raw.otp_expiry_minutes,
        DLT_DEFAULTS.otp_expiry_minutes
      ),
      whatsapp_otp: asBoolean(raw.whatsapp_otp, DLT_DEFAULTS.whatsapp_otp),
      firebase_otp: asBoolean(raw.firebase_otp, DLT_DEFAULTS.firebase_otp),
      truecaller: asBoolean(raw.truecaller, DLT_DEFAULTS.truecaller),
      allow_abroad_otp: asBoolean(raw.allow_abroad_otp, DLT_DEFAULTS.allow_abroad_otp)
    };
  }

  private viewEmail(raw: Record<string, unknown>) {
    return {
      hostname: asText(raw.hostname, EMAIL_DEFAULTS.hostname),
      port: asNumber(raw.port, EMAIL_DEFAULTS.port),
      security:
        raw.security === "SSL (465)" || raw.security === "TLS (587)"
          ? raw.security
          : EMAIL_DEFAULTS.security,
      username: asText(raw.username, EMAIL_DEFAULTS.username),
      sender_name: asText(raw.sender_name, EMAIL_DEFAULTS.sender_name),
      sender_email: asText(raw.sender_email, EMAIL_DEFAULTS.sender_email)
    };
  }
}

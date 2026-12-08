import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { ApiError } from "../common/api-error.js";
import { writeAudit } from "../common/audit.js";
import { addDays, kolkataDayEnd, kolkataDayStart, todayISO } from "../common/dates.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { serializeMessage } from "./notifications.serializer.js";
import {
  WA_SALUTATIONS,
  WA_TEXT_KEYS,
  WA_TRIGGERS,
  type WhatsappHistoryQuery,
  type WhatsappResendInput,
  type WhatsappSettingsInput,
  type WhatsappTestInput
} from "./notifications.schemas.js";
import { deliveryMode, providerName } from "../messaging/delivery.js";

export const WA_DEFAULTS: Record<string, boolean | string> = {
  birthday: true,
  balance_due: true,
  on_expiry: true,
  before_expiry: true,
  after_expiry: true,
  irregular: true,
  event: false,
  welcome: true,
  salutation: "First name",
  birthday_template: "Happy birthday {{name}}! Wishing you a strong and healthy year ahead.",
  irregular_template:
    "Hi {{name}}, we have missed you at the gym. Come back and keep your streak going!",
  enquiry_template:
    "Hi {{name}}, thanks for your interest. Our team will help you choose the right membership.",
  bill_template: "Hi {{name}}, your bill has been created. Thank you for choosing us.",
  suffix_bill: "Please contact the front desk for any billing questions.",
  suffix_before_expiry: "Your membership is expiring soon. Renew at the front desk.",
  suffix_after_expiry: "Your membership has expired. We would love to welcome you back.",
  suffix_on_expiry: "This is a reminder that your membership expires today.",
  suffix_balance_due: "A balance is due on your membership.",
  suffix_paid: "Your payment has been received. Thank you!"
};

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError(400, "VALIDATION_FAILED", "Validation failed", fields);
}

export function storedJson(value?: string | null): Record<string, unknown> {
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

function asBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

@Injectable()
export class WhatsappService {
  constructor(private readonly prisma: PrismaService) {}

  async get(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const [rows, tests] = await Promise.all([
      this.prisma.setting.findMany({
        where: {
          branchId,
          key: { in: ["whatsapp_number", "whatsapp_linked_at", "whatsapp_settings"] }
        }
      }),
      this.prisma.message.findMany({
        where: { branchId, channel: "whatsapp" },
        orderBy: { id: "desc" },
        take: 10
      })
    ]);
    const values = new Map(rows.map((row) => [row.key, row.value]));

    return {
      number: values.get("whatsapp_number") ?? "",
      linked_at: values.get("whatsapp_linked_at") ?? "",
      settings: this.view(values.get("whatsapp_settings")),
      tests: tests.map(serializeMessage),
      delivery: deliveryMode()
    };
  }

  async saveNumber(user: SessionUser, phone: string) {
    const branchId = resolveBranchId(user);
    const number = phone.replace(/[^\d+]/g, "");
    if (number.replace(/\D/g, "").length < 10 || number.replace(/\D/g, "").length > 15) {
      throw invalid({ phone: "Enter a valid mobile number" });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "whatsapp_number" } },
        create: { branchId, key: "whatsapp_number", value: number },
        update: { value: number }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "whatsapp.number",
        entity: "settings",
        details: { number }
      });
    });

    return { number };
  }

  async logout(user: SessionUser) {
    const branchId = resolveBranchId(user);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "whatsapp_linked_at" } },
        create: { branchId, key: "whatsapp_linked_at", value: "" },
        update: { value: "" }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "whatsapp.logout",
        entity: "settings",
        details: {}
      });
    });
    return { linked_at: "" };
  }

  async test(user: SessionUser, input: WhatsappTestInput) {
    const branchId = resolveBranchId(user);
    const countryCode = (input.countryCode ?? "+91").replace(/[^\d+]/g, "") || "+91";
    const mobile = input.mobile.replace(/\D/g, "");
    if (mobile.length < 10 || mobile.length > 15) {
      throw invalid({ mobile: "Enter a valid mobile number" });
    }
    const recipient = `${countryCode}${mobile}`;

    const message = await this.prisma.$transaction(async (tx) => {
      const row = await tx.message.create({
        data: {
          branchId,
          channel: "whatsapp",
          recipient,
          subject: "Test message",
          body: input.body,
          status: "queued",
          provider: providerName(),
          relatedType: "test",
          createdBy: user.id
        }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "whatsapp.test",
        entity: "message",
        entityId: row.id,
        details: { recipient }
      });
      return row;
    });

    return { message: serializeMessage(message) };
  }

  async getSettings(user: SessionUser) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "whatsapp_settings" } }
    });
    return {
      triggers: WA_TRIGGERS.map(([key, label]) => ({ key, label })),
      salutations: [...WA_SALUTATIONS],
      settings: this.view(row?.value)
    };
  }

  async updateSettings(user: SessionUser, input: WhatsappSettingsInput) {
    const branchId = resolveBranchId(user);
    const row = await this.prisma.setting.findUnique({
      where: { branchId_key: { branchId, key: "whatsapp_settings" } }
    });
    const stored = storedJson(row?.value);

    for (const [key] of WA_TRIGGERS) {
      if (input[key] !== undefined) stored[key] = input[key] ? 1 : 0;
    }
    if (input.salutation !== undefined) stored.salutation = input.salutation;
    for (const key of WA_TEXT_KEYS) {
      if (input[key] !== undefined) stored[key] = String(input[key]).trim();
    }

    const value = JSON.stringify(stored);
    await this.prisma.$transaction(async (tx) => {
      await tx.setting.upsert({
        where: { branchId_key: { branchId, key: "whatsapp_settings" } },
        create: { branchId, key: "whatsapp_settings", value },
        update: { value }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "whatsapp.settings",
        entity: "settings",
        details: { fields: Object.keys(input) }
      });
    });

    return { settings: this.view(value) };
  }

  async history(user: SessionUser, query: WhatsappHistoryQuery) {
    const branchId = resolveBranchId(user);
    const today = todayISO();
    const from = query.from ?? addDays(today, -6);
    const to = query.to ?? today;

    const where: Prisma.MessageWhereInput = {
      branchId,
      channel: "whatsapp",
      createdAt: { gte: kolkataDayStart(from), lte: kolkataDayEnd(to) }
    };
    if (query.status) where.status = query.status;

    const todayRange = {
      gte: kolkataDayStart(today),
      lte: kolkataDayEnd(today)
    };
    const weekRange = {
      gte: kolkataDayStart(addDays(today, -6)),
      lte: kolkataDayEnd(today)
    };

    const [rows, total, todayCount, todaySent, weekCount, weekSent, queued] =
      await Promise.all([
        this.prisma.message.findMany({
          where,
          orderBy: { id: "desc" },
          skip: (query.page - 1) * query.limit,
          take: query.limit
        }),
        this.prisma.message.count({ where }),
        this.prisma.message.count({
          where: { branchId, channel: "whatsapp", createdAt: todayRange }
        }),
        this.prisma.message.count({
          where: { branchId, channel: "whatsapp", status: "sent", createdAt: todayRange }
        }),
        this.prisma.message.count({
          where: { branchId, channel: "whatsapp", createdAt: weekRange }
        }),
        this.prisma.message.count({
          where: { branchId, channel: "whatsapp", status: "sent", createdAt: weekRange }
        }),
        this.prisma.message.count({
          where: { branchId, channel: "whatsapp", status: "queued" }
        })
      ]);

    return {
      rows: rows.map(serializeMessage),
      total,
      page: query.page,
      limit: query.limit,
      stats: { today: todayCount, todaySent, week: weekCount, weekSent, queued },
      from,
      to
    };
  }

  async resend(user: SessionUser, input: WhatsappResendInput) {
    const branchId = resolveBranchId(user);
    const ids = [...new Set(input.ids)];

    const count = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.message.updateMany({
        where: { id: { in: ids }, branchId, channel: "whatsapp" },
        data: { status: "queued", provider: providerName(), sentAt: null, error: null }
      });
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "whatsapp.resend",
        entity: "message",
        details: { ids, count: updated.count }
      });
      return updated.count;
    });

    return { requeued: count };
  }

  private view(raw?: string | null) {
    const merged = { ...WA_DEFAULTS, ...storedJson(raw) };
    const settings: Record<string, boolean | string> = {};
    for (const [key] of WA_TRIGGERS) settings[key] = asBoolean(merged[key]);
    settings.salutation = WA_SALUTATIONS.includes(
      merged.salutation as (typeof WA_SALUTATIONS)[number]
    )
      ? String(merged.salutation)
      : "First name";
    for (const key of WA_TEXT_KEYS) settings[key] = String(merged[key] ?? "");
    return settings;
  }
}

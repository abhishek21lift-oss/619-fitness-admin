import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { BillingSettingsInput } from "./billing.schemas.js";
import { NumberingService } from "./numbering.service.js";

const DEFAULTS = {
  cgst_rate: "0",
  sgst_rate: "0",
  expiring_days: "7",
  freeze_max_days: "30",
  receipt_prefix: "RCPT",
  invoice_prefix: "INV",
  dunning_retry_days: "2"
} as const;

const KEYS = Object.keys(DEFAULTS) as Array<keyof typeof DEFAULTS>;

export type BillingSettingsJson = {
  cgst_rate: number;
  sgst_rate: number;
  expiring_days: number;
  freeze_max_days: number;
  receipt_prefix: string;
  invoice_prefix: string;
  dunning_retry_days: number;
  next_receipt_no: string;
  next_invoice_no: string;
};

@Injectable()
export class BillingSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService
  ) {}

  async get(user: SessionUser): Promise<BillingSettingsJson> {
    return this.read(resolveBranchId(user));
  }

  async update(user: SessionUser, input: BillingSettingsInput): Promise<BillingSettingsJson> {
    const branchId = resolveBranchId(user);
    const values: Record<string, string> = {
      cgst_rate: String(input.cgstRate),
      sgst_rate: String(input.sgstRate),
      expiring_days: String(input.expiringDays),
      freeze_max_days: String(input.freezeMaxDays),
      receipt_prefix: input.receiptPrefix,
      invoice_prefix: input.invoicePrefix
    };
    if (input.dunningRetryDays !== undefined) {
      values.dunning_retry_days = String(input.dunningRetryDays);
    }

    await this.prisma.$transaction(async (tx) => {
      const existingRates = await tx.setting.findMany({
        where: { branchId, key: { in: ["cgst_rate", "sgst_rate"] } }
      });
      const rateMap = new Map(existingRates.map((row) => [row.key, Number(row.value) || 0]));
      const taxChanged =
        (rateMap.get("cgst_rate") ?? Number(DEFAULTS.cgst_rate)) !== input.cgstRate ||
        (rateMap.get("sgst_rate") ?? Number(DEFAULTS.sgst_rate)) !== input.sgstRate;

      for (const [key, value] of Object.entries(values)) {
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key } },
          create: { branchId, key, value },
          update: { value }
        });
      }
      if (taxChanged) {
        await tx.membershipPlan.updateMany({
          where: { branchId, gatewayPlanId: { not: null } },
          data: { gatewayPlanId: null }
        });
      }
      await writeAudit(tx, {
        branchId,
        userId: user.id,
        action: "settings.billing",
        entity: "settings",
        details: values
      });
    });

    return this.read(branchId);
  }

  private async read(branchId: number): Promise<BillingSettingsJson> {
    const rows = await this.prisma.setting.findMany({
      where: { branchId, key: { in: [...KEYS] } }
    });
    const values = new Map(rows.map((row) => [row.key, row.value]));
    const number = (key: keyof typeof DEFAULTS) => {
      const parsed = Number(values.get(key) ?? DEFAULTS[key]);
      return Number.isFinite(parsed) ? parsed : Number(DEFAULTS[key]);
    };

    return {
      cgst_rate: number("cgst_rate"),
      sgst_rate: number("sgst_rate"),
      expiring_days: number("expiring_days"),
      freeze_max_days: number("freeze_max_days"),
      receipt_prefix: values.get("receipt_prefix") || DEFAULTS.receipt_prefix,
      invoice_prefix: values.get("invoice_prefix") || DEFAULTS.invoice_prefix,
      dunning_retry_days: this.clampDunningDays(number("dunning_retry_days")),
      ...(await this.numbering.peek(branchId))
    };
  }

  async dunningRetryDays(
    tx: Prisma.TransactionClient,
    branchId: number
  ): Promise<number> {
    const row = await tx.setting.findUnique({
      where: { branchId_key: { branchId, key: "dunning_retry_days" } }
    });
    return this.clampDunningDays(Number(row?.value ?? DEFAULTS.dunning_retry_days));
  }

  private clampDunningDays(value: number): number {
    if (!Number.isFinite(value)) return Number(DEFAULTS.dunning_retry_days);
    return Math.min(30, Math.max(1, Math.trunc(value)));
  }
}

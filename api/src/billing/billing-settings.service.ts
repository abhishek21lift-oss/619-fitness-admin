import { Injectable } from "@nestjs/common";
import { resolveBranchId } from "../auth/branch-scope.js";
import type { SessionUser } from "../auth/auth.types.js";
import { writeAudit } from "../common/audit.js";
import { PrismaService } from "../db/prisma.service.js";
import type { BillingSettingsInput } from "./billing.schemas.js";
import { NumberingService } from "./numbering.service.js";

const DEFAULTS = {
  cgst_rate: "0",
  sgst_rate: "0",
  expiring_days: "7",
  freeze_max_days: "30",
  receipt_prefix: "RCPT",
  invoice_prefix: "INV"
} as const;

const KEYS = Object.keys(DEFAULTS) as Array<keyof typeof DEFAULTS>;

export type BillingSettingsJson = {
  cgst_rate: number;
  sgst_rate: number;
  expiring_days: number;
  freeze_max_days: number;
  receipt_prefix: string;
  invoice_prefix: string;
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

    await this.prisma.$transaction(async (tx) => {
      for (const key of KEYS) {
        await tx.setting.upsert({
          where: { branchId_key: { branchId, key } },
          create: { branchId, key, value: values[key] },
          update: { value: values[key] }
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
      ...(await this.numbering.peek(branchId))
    };
  }
}

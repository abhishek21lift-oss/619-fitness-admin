import { Injectable } from "@nestjs/common";
import { PrismaService } from "../db/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";

const PREFIX_DEFAULTS = { receipt_prefix: "RCPT", invoice_prefix: "INV" } as const;

type Kind = "receipt" | "invoice";

function cleanPrefix(value: string | undefined, fallback: string): string {
  const stripped = String(value ?? "").replace(/-+$/, "");
  return stripped || fallback;
}

@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  nextReceiptNo(tx: Prisma.TransactionClient, branchId: number): Promise<string> {
    return this.next(tx, branchId, "receipt");
  }

  nextInvoiceNo(tx: Prisma.TransactionClient, branchId: number): Promise<string> {
    return this.next(tx, branchId, "invoice");
  }

  async peek(branchId: number): Promise<{ next_receipt_no: string; next_invoice_no: string }> {
    const settings = await this.prisma.setting.findMany({
      where: { branchId, key: { in: ["receipt_prefix", "invoice_prefix"] } }
    });
    const values = new Map(settings.map((row) => [row.key, row.value]));
    const receiptPrefix = cleanPrefix(values.get("receipt_prefix"), PREFIX_DEFAULTS.receipt_prefix);
    const invoicePrefix = cleanPrefix(values.get("invoice_prefix"), PREFIX_DEFAULTS.invoice_prefix);
    const [receiptMax, invoiceMax] = await Promise.all([
      this.maxSuffix(this.prisma, "receipt", receiptPrefix),
      this.maxSuffix(this.prisma, "invoice", invoicePrefix)
    ]);
    return {
      next_receipt_no: compose(receiptPrefix, receiptMax),
      next_invoice_no: compose(invoicePrefix, invoiceMax)
    };
  }

  private async next(
    tx: Prisma.TransactionClient,
    branchId: number,
    kind: Kind
  ): Promise<string> {
    const key = kind === "receipt" ? "receipt_prefix" : "invoice_prefix";
    const setting = await tx.setting.findUnique({
      where: { branchId_key: { branchId, key } }
    });
    const prefix = cleanPrefix(setting?.value, PREFIX_DEFAULTS[key]);

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${kind === "receipt" ? "receipt_no" : "invoice_no"}))`;
    const max = await this.maxSuffix(tx, kind, prefix);
    return compose(prefix, max);
  }

  private async maxSuffix(
    client: Prisma.TransactionClient | PrismaService,
    kind: Kind,
    prefix: string
  ): Promise<number> {
    const like = `${prefix}-%`;
    const rows =
      kind === "receipt"
        ? await client.$queryRaw<Array<{ max: bigint | number | null }>>`
            SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no FROM '(\\d+)$') AS BIGINT)), 0) AS max
            FROM payments
            WHERE receipt_no LIKE ${like}
          `
        : await client.$queryRaw<Array<{ max: bigint | number | null }>>`
            SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_no FROM '(\\d+)$') AS BIGINT)), 0) AS max
            FROM payments
            WHERE invoice_no LIKE ${like}
          `;
    return Number(rows[0]?.max ?? 0);
  }
}

function compose(prefix: string, max: number): string {
  return `${prefix}-${String(max + 1).padStart(6, "0")}`;
}

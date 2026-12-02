import { hashArgon2 } from "../auth/password.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { gstinSchema } from "../settings/settings.schemas.js";

export type BootstrapInput = {
  branchCode: string;
  branchName: string;
  ownerEmail: string;
  ownerName: string;
  ownerPassword: string;
  gstin?: string;
  cgstRate?: number;
  sgstRate?: number;
  receiptPrefix?: string;
  invoicePrefix?: string;
  supportEmail?: string;
  supportPhone?: string;
};

export async function bootstrapProduction(
  prisma: PrismaClient,
  input: BootstrapInput
): Promise<{ branchId: number; ownerId: number }> {
  if (input.ownerPassword.length < 12 || input.ownerPassword === "admin123") {
    throw new Error("BOOTSTRAP_OWNER_PASSWORD must be at least 12 characters and must not be the demo password.");
  }
  const gstin = input.gstin ? gstinSchema.parse(input.gstin) : null;

  const branch = await prisma.branch.upsert({
    where: { code: input.branchCode },
    update: { name: input.branchName },
    create: { code: input.branchCode, name: input.branchName }
  });

  if (gstin) {
    const current = await prisma.branch.findUniqueOrThrow({
      where: { id: branch.id },
      select: { settingsJson: true }
    });
    const settings =
      current.settingsJson && typeof current.settingsJson === "object" && !Array.isArray(current.settingsJson)
        ? { ...(current.settingsJson as Record<string, unknown>) }
        : {};
    settings.gst_no = gstin;
    await prisma.branch.update({
      where: { id: branch.id },
      data: { settingsJson: settings as Prisma.InputJsonValue }
    });
  }

  const existing = await prisma.user.findUnique({ where: { email: input.ownerEmail } });
  const passwordHash = existing ? existing.passwordHash : await hashArgon2(input.ownerPassword);
  const owner = await prisma.user.upsert({
    where: { email: input.ownerEmail },
    update: { name: input.ownerName, role: "owner", branchId: branch.id, isActive: true },
    create: {
      email: input.ownerEmail,
      name: input.ownerName,
      role: "owner",
      branchId: branch.id,
      passwordHash
    }
  });
  await prisma.userBranch.upsert({
    where: { userId_branchId: { userId: owner.id, branchId: branch.id } },
    update: {},
    create: { userId: owner.id, branchId: branch.id }
  });

  const settingsRows = [
    { key: "cgst_rate", value: String(input.cgstRate ?? 0) },
    { key: "sgst_rate", value: String(input.sgstRate ?? 0) },
    { key: "receipt_prefix", value: input.receiptPrefix ?? "RCPT" },
    { key: "invoice_prefix", value: input.invoicePrefix ?? "INV" },
    { key: "support_email", value: input.supportEmail ?? "" },
    { key: "support_phone", value: input.supportPhone ?? "" },
    { key: "expiring_days", value: "7" },
    { key: "freeze_max_days", value: "30" }
  ];
  for (const row of settingsRows) {
    await prisma.setting.upsert({
      where: { branchId_key: { branchId: branch.id, key: row.key } },
      update: { value: row.value },
      create: { branchId: branch.id, ...row }
    });
  }

  return { branchId: branch.id, ownerId: owner.id };
}

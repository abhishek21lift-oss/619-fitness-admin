import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { bootstrapProduction } from "../src/bootstrap/production.js";
import { PrismaClient } from "../src/generated/prisma/client.js";

const required = [
  "DATABASE_URL",
  "BOOTSTRAP_BRANCH_CODE",
  "BOOTSTRAP_BRANCH_NAME",
  "BOOTSTRAP_OWNER_EMAIL",
  "BOOTSTRAP_OWNER_NAME",
  "BOOTSTRAP_OWNER_PASSWORD"
] as const;
for (const key of required) {
  if (!process.env[key]) throw new Error(`${key} is required.`);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" })
});

bootstrapProduction(prisma, {
  branchCode: process.env.BOOTSTRAP_BRANCH_CODE!,
  branchName: process.env.BOOTSTRAP_BRANCH_NAME!,
  ownerEmail: process.env.BOOTSTRAP_OWNER_EMAIL!,
  ownerName: process.env.BOOTSTRAP_OWNER_NAME!,
  ownerPassword: process.env.BOOTSTRAP_OWNER_PASSWORD!,
  gstin: process.env.BOOTSTRAP_GSTIN,
  cgstRate: Number(process.env.BOOTSTRAP_CGST_RATE ?? 0),
  sgstRate: Number(process.env.BOOTSTRAP_SGST_RATE ?? 0),
  receiptPrefix: process.env.BOOTSTRAP_RECEIPT_PREFIX,
  invoicePrefix: process.env.BOOTSTRAP_INVOICE_PREFIX,
  supportEmail: process.env.BOOTSTRAP_SUPPORT_EMAIL,
  supportPhone: process.env.BOOTSTRAP_SUPPORT_PHONE
})
  .then((result) => console.log(`Bootstrap complete: branch ${result.branchId}, owner ${result.ownerId}.`))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

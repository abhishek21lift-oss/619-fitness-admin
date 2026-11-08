import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { hashScrypt } from "../src/auth/password.js";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" })
});

async function main() {
  const branch = await prisma.branch.upsert({
    where: { code: "KALYANPUR" },
    update: { name: "619 Fitness Studio (Kalyanpur)", city: "Kalyanpur", state: "Uttar Pradesh" },
    create: {
      code: "KALYANPUR",
      name: "619 Fitness Studio (Kalyanpur)",
      city: "Kalyanpur",
      state: "Uttar Pradesh"
    }
  });

  const passwordHash = hashScrypt("admin123");
  const users = [
    { email: "admin@ydl.local", name: "Abhishek Katiyar", role: "owner" },
    { email: "narayan@ydl.local", name: "Narayan Singh", role: "trainer" },
    { email: "riya@ydl.local", name: "Riya Sharma", role: "trainer" },
    { email: "sonam@ydl.local", name: "Sonam Katiyar", role: "front_desk" }
  ];

  for (const user of users) {
    const record = await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role, branchId: branch.id, isActive: true },
      create: { ...user, branchId: branch.id, passwordHash }
    });
    await prisma.userBranch.upsert({
      where: { userId_branchId: { userId: record.id, branchId: branch.id } },
      update: {},
      create: { userId: record.id, branchId: branch.id }
    });
  }

  const settings = [
    { key: "cgst_rate", value: "0" },
    { key: "sgst_rate", value: "0" },
    { key: "expiring_days", value: "7" },
    { key: "freeze_max_days", value: "30" },
    { key: "receipt_prefix", value: "RCPT" },
    { key: "invoice_prefix", value: "INV" },
    { key: "support_email", value: "support@ydl.local" },
    { key: "support_phone", value: "9876500000" }
  ];

  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { branchId_key: { branchId: branch.id, key: setting.key } },
      update: { value: setting.value },
      create: { branchId: branch.id, key: setting.key, value: setting.value }
    });
  }

  const plans = [
    { name: "Monthly", pricePaise: 200000, tenureValue: 1 },
    { name: "Quarterly", pricePaise: 540000, tenureValue: 3 },
    { name: "Annual", pricePaise: 1800000, tenureValue: 12 }
  ];

  for (const plan of plans) {
    const existing = await prisma.membershipPlan.findFirst({
      where: { branchId: branch.id, name: plan.name }
    });
    if (existing) {
      await prisma.membershipPlan.update({
        where: { id: existing.id },
        data: { pricePaise: plan.pricePaise, totalPricePaise: plan.pricePaise, tenureValue: plan.tenureValue }
      });
    } else {
      await prisma.membershipPlan.create({
        data: {
          branchId: branch.id,
          name: plan.name,
          pricePaise: plan.pricePaise,
          totalPricePaise: plan.pricePaise,
          tenureValue: plan.tenureValue,
          tenureUnit: "months"
        }
      });
    }
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

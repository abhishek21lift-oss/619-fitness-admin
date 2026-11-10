import { hashScrypt } from "../../src/auth/password.js";
import type { PrismaService } from "../../src/db/prisma.service.js";

function date(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function at(iso: string, time = "04:30:00.000Z"): Date {
  return new Date(`${iso}T${time}`);
}

export async function seedReportFixtures(
  prisma: PrismaService,
  branchId: number,
  suffix: string
) {
  const passwordHash = hashScrypt("admin123");

  const trainer1 = await prisma.user.create({
    data: {
      branchId,
      role: "trainer",
      name: "Trainer One",
      email: `trainer1-${suffix}@example.com`,
      passwordHash
    }
  });
  const trainer2 = await prisma.user.create({
    data: {
      branchId,
      role: "trainer",
      name: "Trainer Two",
      email: `trainer2-${suffix}@example.com`,
      passwordHash
    }
  });
  const desk1 = await prisma.user.create({
    data: {
      branchId,
      role: "front_desk",
      name: "Desk One",
      email: `desk1-${suffix}@example.com`,
      passwordHash
    }
  });

  const standard = await prisma.membershipPlan.create({
    data: { branchId, name: "Standard", pricePaise: 100000, totalPricePaise: 100000 }
  });
  const premium = await prisma.membershipPlan.create({
    data: { branchId, name: "Premium", pricePaise: 200000, totalPricePaise: 200000 }
  });
  const trial = await prisma.membershipPlan.create({
    data: { branchId, name: "Trial", pricePaise: 0, totalPricePaise: 0, isFreeTrial: true }
  });

  const c1 = await prisma.client.create({
    data: {
      branchId,
      code: `C1-${suffix}`,
      firstName: "Aarav",
      gender: "Male",
      phone: "9000000001",
      status: "active",
      createdAt: at("2026-10-01")
    }
  });
  const c2 = await prisma.client.create({
    data: {
      branchId,
      code: `C2-${suffix}`,
      firstName: "Diya",
      gender: "Female",
      phone: "9000000002",
      status: "active",
      createdAt: at("2026-10-02")
    }
  });
  const c3 = await prisma.client.create({
    data: {
      branchId,
      code: `C3-${suffix}`,
      firstName: "Kabir",
      gender: "Male",
      phone: "9000000003",
      status: "expired",
      createdAt: at("2026-10-03")
    }
  });
  const c4 = await prisma.client.create({
    data: {
      branchId,
      code: `C4-${suffix}`,
      firstName: "Meera",
      gender: "Female",
      phone: "9000000004",
      status: "enquiry",
      createdAt: at("2026-10-04")
    }
  });
  const c5 = await prisma.client.create({
    data: {
      branchId,
      code: `C5-${suffix}`,
      firstName: "Rohan",
      gender: "Male",
      phone: "9000000005",
      status: "deleted",
      createdAt: at("2026-10-05")
    }
  });
  const c6 = await prisma.client.create({
    data: {
      branchId,
      code: `C6-${suffix}`,
      firstName: "Isha",
      gender: "Female",
      phone: "9000000006",
      status: "active",
      createdAt: at("2026-10-06")
    }
  });

  const s1 = await prisma.subscription.create({
    data: {
      branchId,
      code: `S1-${suffix}`,
      clientId: c1.id,
      planId: standard.id,
      trainerId: trainer1.id,
      startDate: date("2026-10-01"),
      endDate: date("2026-12-31"),
      totalAmountPaise: 100000,
      status: "active",
      paymentStatus: "partial",
      sessionsTotal: 10,
      sessionsUsed: 3,
      createdAt: at("2026-10-01")
    }
  });
  const s2 = await prisma.subscription.create({
    data: {
      branchId,
      code: `S2-${suffix}`,
      clientId: c2.id,
      planId: premium.id,
      trainerId: trainer2.id,
      startDate: date("2026-10-05"),
      endDate: date("2026-10-20"),
      totalAmountPaise: 200000,
      status: "expired",
      paymentStatus: "paid",
      sessionsTotal: 8,
      sessionsUsed: 8,
      createdAt: at("2026-10-05")
    }
  });
  const s3 = await prisma.subscription.create({
    data: {
      branchId,
      code: `S3-${suffix}`,
      clientId: c3.id,
      planId: standard.id,
      trainerId: trainer1.id,
      startDate: date("2026-09-01"),
      endDate: date("2026-09-30"),
      totalAmountPaise: 100000,
      status: "expired",
      paymentStatus: "pending",
      sessionsTotal: 10,
      sessionsUsed: 0,
      createdAt: at("2026-09-01")
    }
  });
  const s4 = await prisma.subscription.create({
    data: {
      branchId,
      code: `S4-${suffix}`,
      clientId: c5.id,
      planId: standard.id,
      trainerId: trainer2.id,
      startDate: date("2026-10-10"),
      endDate: date("2026-11-09"),
      totalAmountPaise: 100000,
      status: "deleted",
      paymentStatus: "paid",
      sessionsTotal: 10,
      sessionsUsed: 0,
      createdAt: at("2026-10-10")
    }
  });
  const s5 = await prisma.subscription.create({
    data: {
      branchId,
      code: `S5-${suffix}`,
      clientId: c1.id,
      planId: trial.id,
      trainerId: trainer1.id,
      startDate: date("2026-10-15"),
      endDate: date("2026-10-24"),
      totalAmountPaise: 0,
      status: "active",
      paymentStatus: "paid",
      sessionsTotal: 4,
      sessionsUsed: 1,
      createdAt: at("2026-10-15")
    }
  });

  const p1 = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `R1-${suffix}`,
      invoiceNo: `I1-${suffix}`,
      clientId: c1.id,
      subscriptionId: s1.id,
      amountPaise: 40000,
      totalPaise: 100000,
      mode: "UPI",
      status: "paid",
      paidAt: date("2026-10-02"),
      nextDueDate: date("2026-11-01"),
      createdBy: desk1.id,
      createdAt: at("2026-10-02")
    }
  });
  const p2 = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `R2-${suffix}`,
      invoiceNo: `I2-${suffix}`,
      clientId: c2.id,
      subscriptionId: s2.id,
      amountPaise: 200000,
      totalPaise: 200000,
      cgstPaise: 9000,
      sgstPaise: 9000,
      mode: "Cash",
      status: "paid",
      paidAt: date("2026-10-06"),
      createdBy: trainer2.id,
      createdAt: at("2026-10-06")
    }
  });
  const p3 = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `R3-${suffix}`,
      invoiceNo: `I3-${suffix}`,
      clientId: c1.id,
      subscriptionId: s1.id,
      amountPaise: 50000,
      totalPaise: 50000,
      mode: "Cash",
      status: "cancelled",
      paidAt: date("2026-10-07"),
      createdBy: desk1.id,
      createdAt: at("2026-10-07")
    }
  });
  const p4 = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `R4-${suffix}`,
      invoiceNo: `I4-${suffix}`,
      clientId: c1.id,
      subscriptionId: s1.id,
      amountPaise: 10000,
      totalPaise: 100000,
      mode: "Card",
      status: "paid",
      paidAt: date("2026-10-20"),
      createdBy: desk1.id,
      createdAt: at("2026-11-02")
    }
  });
  const p5 = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `R5-${suffix}`,
      invoiceNo: `I5-${suffix}`,
      clientId: c5.id,
      subscriptionId: s4.id,
      amountPaise: 100000,
      totalPaise: 100000,
      mode: "UPI",
      status: "paid",
      paidAt: date("2026-10-10"),
      createdBy: desk1.id,
      createdAt: at("2026-10-10")
    }
  });

  const cp1 = await prisma.coupon.create({
    data: {
      branchId,
      code: "SAVE10",
      name: "Save 10",
      type: "percent",
      value: 10,
      validFrom: date("2026-10-01"),
      validTo: date("2026-12-31"),
      usedCount: 3,
      usageLimit: 100,
      active: true,
      createdAt: at("2026-10-03")
    }
  });
  const cp2 = await prisma.coupon.create({
    data: {
      branchId,
      code: "OLD5",
      name: "Old 5",
      type: "percent",
      value: 5,
      usedCount: 0,
      usageLimit: 10,
      active: false,
      createdAt: at("2026-09-30")
    }
  });

  const w1 = await prisma.writeOff.create({
    data: {
      branchId,
      clientId: c1.id,
      amountPaise: 5000,
      reason: "Goodwill",
      date: date("2026-10-04"),
      createdBy: desk1.id,
      createdAt: at("2026-10-04")
    }
  });

  const sf1 = await prisma.sessionFeedback.create({
    data: {
      clientId: c1.id,
      trainerId: trainer1.id,
      rating: 4,
      status: "open",
      createdAt: at("2026-10-08")
    }
  });
  const sf2 = await prisma.sessionFeedback.create({
    data: {
      clientId: c2.id,
      trainerId: trainer2.id,
      rating: 5,
      status: "closed",
      createdAt: at("2026-10-09")
    }
  });
  const sf3 = await prisma.sessionFeedback.create({
    data: {
      clientId: c1.id,
      trainerId: trainer1.id,
      rating: 3,
      status: "deleted",
      createdAt: at("2026-10-10")
    }
  });

  await prisma.attendance.createMany({
    data: [
      {
        branchId,
        clientId: c1.id,
        checkinAt: at("2026-10-01"),
        checkoutAt: at("2026-10-01", "05:30:00.000Z")
      },
      {
        branchId,
        clientId: c2.id,
        checkinAt: at("2026-10-01", "05:30:00.000Z"),
        checkoutAt: at("2026-10-01", "06:30:00.000Z")
      },
      {
        branchId,
        clientId: c1.id,
        checkinAt: at("2026-10-02"),
        checkoutAt: at("2026-10-02", "05:30:00.000Z")
      }
    ]
  });

  const e1 = await prisma.enquiry.create({
    data: {
      branchId,
      clientId: c4.id,
      code: `E1-${suffix}`,
      date: date("2026-10-01"),
      handledBy: desk1.id,
      stage: "tapped",
      status: "converted",
      sourcePromo: "Facebook",
      sourceEnquiry: "Facebook",
      expectedValuePaise: 50000,
      createdAt: at("2026-10-01")
    }
  });
  const e2 = await prisma.enquiry.create({
    data: {
      branchId,
      clientId: c4.id,
      code: `E2-${suffix}`,
      date: date("2026-10-02"),
      handledBy: trainer1.id,
      stage: "untapped",
      status: "open",
      sourcePromo: "Google",
      sourceEnquiry: "Google",
      expectedValuePaise: 30000,
      createdAt: at("2026-10-02")
    }
  });

  const f1 = await prisma.followup.create({
    data: {
      branchId,
      clientId: c4.id,
      enquiryId: e1.id,
      assignedTo: trainer1.id,
      dueDate: date("2026-10-03"),
      status: "done",
      completedAt: at("2026-10-03"),
      createdAt: at("2026-10-01")
    }
  });
  const f2 = await prisma.followup.create({
    data: {
      branchId,
      clientId: c4.id,
      enquiryId: e2.id,
      assignedTo: trainer1.id,
      dueDate: date("2026-10-04"),
      status: "open",
      createdAt: at("2026-10-02")
    }
  });
  const f3 = await prisma.followup.create({
    data: {
      branchId,
      clientId: c4.id,
      enquiryId: e1.id,
      dueDate: date("2026-10-05"),
      status: "open",
      createdAt: at("2026-10-01")
    }
  });

  const x1 = await prisma.expense.create({
    data: {
      branchId,
      category: "Rent",
      amountPaise: 30000,
      date: date("2026-10-05"),
      createdBy: desk1.id,
      createdAt: at("2026-10-05")
    }
  });
  const x2 = await prisma.expense.create({
    data: {
      branchId,
      category: "Salary",
      amountPaise: 50000,
      date: date("2026-10-06"),
      createdBy: desk1.id,
      createdAt: at("2026-10-06")
    }
  });
  const x3 = await prisma.expense.create({
    data: {
      branchId,
      category: "Rent",
      amountPaise: 10000,
      date: date("2026-09-30"),
      createdBy: desk1.id,
      createdAt: at("2026-09-30")
    }
  });

  const ev1 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "cancel",
      amountPaise: 1000,
      feePaise: 100,
      reason: "Relocation",
      createdBy: desk1.id,
      createdAt: at("2026-10-11")
    }
  });
  const ev2 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "transfer",
      newClientId: c6.id,
      feePaise: 500,
      reason: "Shift",
      createdBy: desk1.id,
      createdAt: at("2026-10-12")
    }
  });
  const ev3 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "freeze",
      fromDate: date("2026-10-13"),
      toDate: date("2026-10-20"),
      days: 7,
      feePaise: 200,
      createdBy: desk1.id,
      createdAt: at("2026-10-13")
    }
  });
  const ev4 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "upgrade",
      newPlanId: premium.id,
      amountPaise: 50000,
      createdBy: desk1.id,
      createdAt: at("2026-10-14")
    }
  });
  const ev5 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "extend",
      fromDate: date("2026-10-20"),
      toDate: date("2026-10-27"),
      days: 7,
      amountPaise: 20000,
      feePaise: 100,
      createdBy: desk1.id,
      createdAt: at("2026-10-15")
    }
  });
  const ev6 = await prisma.subscriptionEvent.create({
    data: {
      subscriptionId: s1.id,
      type: "downgrade",
      newPlanId: standard.id,
      amountPaise: 0,
      createdBy: desk1.id,
      createdAt: at("2026-10-16")
    }
  });

  const pr1 = await prisma.program.create({
    data: {
      branchId,
      name: "Foundation",
      startDate: date("2026-10-01"),
      endDate: date("2026-10-31"),
      pricePaise: 150000,
      trainerId: trainer1.id
    }
  });
  const pm1 = await prisma.programMember.create({
    data: { programId: pr1.id, clientId: c1.id, joinedAt: at("2026-10-02") }
  });

  const tr1 = await prisma.transformationRecord.create({
    data: {
      clientId: c1.id,
      trainerId: trainer1.id,
      weightBefore: "80",
      weightAfter: "75",
      notes: "Cut",
      createdAt: at("2026-10-17")
    }
  });

  return {
    users: { trainer1, trainer2, desk1 },
    plans: { standard, premium, trial },
    clients: { c1, c2, c3, c4, c5, c6 },
    subscriptions: { s1, s2, s3, s4, s5 },
    payments: { p1, p2, p3, p4, p5 },
    coupons: { cp1, cp2 },
    writeOffs: { w1 },
    sessionFeedback: { sf1, sf2, sf3 },
    enquiries: { e1, e2 },
    followUps: { f1, f2, f3 },
    expenses: { x1, x2, x3 },
    subscriptionEvents: { ev1, ev2, ev3, ev4, ev5, ev6 },
    program: { pr1, pm1 },
    transformation: { tr1 }
  };
}

export async function seedBranchBFixtures(
  prisma: PrismaService,
  branchId: number,
  suffix: string
) {
  const client = await prisma.client.create({
    data: {
      branchId,
      code: `B-C1-${suffix}`,
      firstName: "Branch B Member",
      gender: "Female",
      phone: "9100000001",
      status: "active",
      createdAt: date("2026-10-01")
    }
  });
  const payment = await prisma.payment.create({
    data: {
      branchId,
      receiptNo: `B-R1-${suffix}`,
      invoiceNo: `B-I1-${suffix}`,
      clientId: client.id,
      amountPaise: 25000,
      totalPaise: 25000,
      mode: "UPI",
      status: "paid",
      paidAt: date("2026-10-05"),
      createdAt: at("2026-10-05")
    }
  });
  const expense = await prisma.expense.create({
    data: {
      branchId,
      category: "Rent",
      amountPaise: 5000,
      date: date("2026-10-06"),
      createdAt: at("2026-10-06")
    }
  });
  return { client, payment, expense };
}

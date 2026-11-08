import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, migrate } from "../src/db.js";
import { seedBase } from "../src/seed.js";
import { createClient, getClient } from "../src/services/clients.js";
import { createEnquiry } from "../src/services/enquiries.js";
import {
  createSubscriptionWithPayment,
  addPayment,
  freezeSubscription,
  getSubscriptionBalance,
  resolveCoupon
} from "../src/services/billing.js";
import { checkIn } from "../src/services/attendance.js";
import { getDashboardStats } from "../src/services/dashboard.js";

function fresh() {
  const db = createDb(":memory:");
  migrate(db);
  const base = seedBase(db, { today: "2026-11-05" });
  return { db, ...base };
}

test("migration creates the core tables", () => {
  const db = createDb(":memory:");
  migrate(db);
  const names = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all()
    .map((row) => row.name);
  for (const table of ["branches", "users", "clients", "enquiries", "followups", "membership_plans", "subscriptions", "payments", "attendance"]) {
    assert.ok(names.includes(table), `missing ${table}`);
  }
});

test("seedBase creates a usable branch, owner, trainer and plan", () => {
  const { db, branchId, ownerId, trainerId, planId } = fresh();
  assert.equal(db.prepare("SELECT name FROM branches WHERE id=?").get(branchId).name, "619 Fitness Studio (Kalyanpur)");
  assert.equal(db.prepare("SELECT role FROM users WHERE id=?").get(ownerId).role, "owner");
  assert.equal(db.prepare("SELECT role FROM users WHERE id=?").get(trainerId).role, "trainer");
  const plan = db.prepare("SELECT * FROM membership_plans WHERE id=?").get(planId);
  assert.equal(plan.tenure_value, 1);
  assert.equal(plan.tenure_unit, "months");
});

test("creating a client without a subscription leaves them as an enquiry", () => {
  const { db, branchId, ownerId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Aditya",
    lastName: "Kalra",
    phone: "8004136135",
    gender: "Male",
    clientRepId: ownerId
  });
  assert.match(client.code, /^YDL-\d+$/);
  assert.equal(client.status, "enquiry");
  assert.equal(getClient(db, client.id).phone, "8004136135");
});

test("createEnquiry stores the client, enquiry and first follow-up", () => {
  const { db, branchId, ownerId } = fresh();
  const result = createEnquiry(db, {
    branchId,
    firstName: "Saumya",
    lastName: "Srivastava",
    phone: "8176941363",
    gender: "Female",
    clientRepId: ownerId,
    sourcePromo: "Walk In",
    sourceEnquiry: "Walk In",
    assignedTrainerId: null,
    notes: "Wants a trial",
    followUp: {
      type: "Enquiry",
      assignedTo: ownerId,
      response: "Follow up Again",
      convertibility: "Hot",
      dueDate: "2026-11-06",
      contactType: "Phone",
      notes: "Call after 5pm"
    }
  });
  assert.equal(result.client.status, "enquiry");
  assert.equal(result.enquiry.status, "open");
  assert.equal(result.enquiry.client_id, result.client.id);
  assert.equal(result.followup.due_date, "2026-11-06");
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM followups WHERE client_id=?").get(result.client.id).n,
    1
  );
});

test("selling a plan creates an active subscription, receipt and balance", () => {
  const { db, branchId, ownerId, planId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Anurag",
    lastName: "Shukla",
    phone: "9559625455",
    gender: "Male",
    clientRepId: ownerId
  });
  const sale = createSubscriptionWithPayment(db, {
    branchId,
    clientId: client.id,
    planId,
    trainerId: null,
    startDate: "2026-11-05",
    basePrice: 200000,
    sellingPrice: 200000,
    receivedAmount: 100000,
    paymentMode: "Cash",
    paymentStatus: "Pending",
    invoiceDate: "2026-11-05",
    billRepId: ownerId,
    createdBy: ownerId
  });

  assert.equal(sale.subscription.status, "active");
  assert.equal(sale.subscription.start_date, "2026-11-05");
  assert.equal(sale.subscription.end_date, "2026-12-04");
  assert.equal(sale.payment.amount_paise, 100000);
  assert.equal(sale.payment.status, "pending");
  assert.equal(getSubscriptionBalance(db, sale.subscription.id), 100000);
  assert.equal(getClient(db, client.id).status, "active");
  assert.match(sale.payment.receipt_no, /^RCPT-/);

  const stats = getDashboardStats(db, branchId, { from: "2026-11-05", to: "2026-11-05" });
  assert.equal(stats.activeClients, 1);
  assert.equal(stats.collected, 100000);
});

test("a coupon reduces the bill and increments its used count", () => {
  const { db, branchId, ownerId, planId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Neha",
    lastName: "Saxena",
    phone: "9123456780",
    gender: "Female",
    clientRepId: ownerId
  });
  const couponId = Number(db.prepare(
    "INSERT INTO coupons (branch_id, code, name, type, value, valid_from, valid_to, usage_limit) VALUES (?, 'TENOFF', '10% off', 'percent', 10, '2026-11-01', '2026-12-31', 1)"
  ).run(branchId).lastInsertRowid);
  const applied = resolveCoupon(db, branchId, "tenoff", 200000, "2026-11-05");
  assert.equal(applied.discount, 20000);
  assert.throws(() => resolveCoupon(db, branchId, "TENOFF", 200000, "2027-01-15"), /expired/);

  const sale = createSubscriptionWithPayment(db, {
    branchId,
    clientId: client.id,
    planId,
    startDate: "2026-11-05",
    sellingPrice: 200000,
    couponId,
    couponDiscount: applied.discount,
    receivedAmount: 180000,
    invoiceDate: "2026-11-05",
    createdBy: ownerId
  });
  assert.equal(sale.subscription.coupon_id, couponId);
  assert.equal(sale.subscription.coupon_discount_paise, 20000);
  assert.equal(sale.subscription.total_amount_paise, 180000);
  assert.equal(db.prepare("SELECT used_count FROM coupons WHERE id=?").get(couponId).used_count, 1);
  assert.throws(() => resolveCoupon(db, branchId, "TENOFF", 200000, "2026-11-05"), /usage limit/);
});

test("a second payment clears the subscription balance", () => {
  const { db, branchId, ownerId, planId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Vikas",
    lastName: "Shukla",
    phone: "6387325537",
    gender: "Male",
    clientRepId: ownerId
  });
  const sale = createSubscriptionWithPayment(db, {
    branchId,
    clientId: client.id,
    planId,
    startDate: "2026-11-05",
    basePrice: 200000,
    sellingPrice: 200000,
    receivedAmount: 50000,
    paymentMode: "UPI",
    paymentStatus: "Pending",
    invoiceDate: "2026-11-05",
    billRepId: ownerId,
    createdBy: ownerId
  });
  const payment = addPayment(db, {
    subscriptionId: sale.subscription.id,
    clientId: client.id,
    amount: 150000,
    mode: "Cash",
    paidAt: "2026-11-06",
    createdBy: ownerId
  });
  assert.equal(payment.status, "paid");
  assert.equal(getSubscriptionBalance(db, sale.subscription.id), 0);
  assert.equal(
    db.prepare("SELECT payment_status FROM subscriptions WHERE id=?").get(sale.subscription.id).payment_status,
    "paid"
  );
});

test("freezing a subscription extends its end date and records the event", () => {
  const { db, branchId, ownerId, planId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Shikha",
    lastName: "Singh",
    phone: "9795013273",
    gender: "Female",
    clientRepId: ownerId
  });
  const sale = createSubscriptionWithPayment(db, {
    branchId,
    clientId: client.id,
    planId,
    startDate: "2026-11-05",
    basePrice: 200000,
    sellingPrice: 200000,
    receivedAmount: 200000,
    paymentMode: "Cash",
    paymentStatus: "Paid",
    invoiceDate: "2026-11-05",
    billRepId: ownerId,
    createdBy: ownerId
  });

  const frozen = freezeSubscription(db, {
    subscriptionId: sale.subscription.id,
    fromDate: "2026-11-10",
    toDate: "2026-11-16",
    fee: 0,
    reason: "Travel",
    createdBy: ownerId
  });
  assert.equal(frozen.status, "frozen");
  assert.equal(frozen.end_date, "2026-12-11");
  assert.equal(frozen.freeze_days_used, 7);
  const event = db.prepare("SELECT * FROM subscription_events WHERE subscription_id=? AND type='freeze'").get(sale.subscription.id);
  assert.equal(event.days, 7);
});

test("check-in rejects a second open check-in and accepts checkout then a new check-in", () => {
  const { db, branchId, ownerId, planId } = fresh();
  const client = createClient(db, {
    branchId,
    firstName: "Vini",
    lastName: "Srivastav",
    phone: "8745937928",
    gender: "Female",
    clientRepId: ownerId
  });
  createSubscriptionWithPayment(db, {
    branchId,
    clientId: client.id,
    planId,
    startDate: "2026-11-05",
    basePrice: 200000,
    sellingPrice: 200000,
    receivedAmount: 200000,
    paymentMode: "Cash",
    paymentStatus: "Paid",
    invoiceDate: "2026-11-05",
    billRepId: ownerId,
    createdBy: ownerId
  });
  const first = checkIn(db, { clientId: client.id, branchId, at: "2026-11-05T09:00:00+05:30", source: "manual", createdBy: ownerId });
  assert.equal(first.client_id, client.id);
  assert.throws(() => checkIn(db, { clientId: client.id, branchId, at: "2026-11-05T10:00:00+05:30", source: "manual", createdBy: ownerId }), /already checked in/i);
  db.prepare("UPDATE attendance SET checkout_at=? WHERE id=?").run("2026-11-05T11:00:00+05:30", first.id);
  const second = checkIn(db, { clientId: client.id, branchId, at: "2026-11-05T12:00:00+05:30", source: "manual", createdBy: ownerId });
  assert.notEqual(second.id, first.id);
});

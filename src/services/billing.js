import { addDays, daysBetween, planEndDate, todayISO } from "../lib/dates.js";
import { transaction } from "../db.js";
import { audit } from "../lib/audit.js";
import { recalculateClientStatus, getClient } from "./clients.js";

function nextNumber(db, table, column, prefix) {
  const row = db.prepare(`SELECT ${column} AS value FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`).get(`${prefix}-%`);
  const current = row ? Number(String(row.value).split("-").pop()) : 0;
  return `${prefix}-${String(current + 1).padStart(6, "0")}`;
}

export function nextReceiptNo(db) {
  return nextNumber(db, "payments", "receipt_no", "RCPT");
}

export function nextInvoiceNo(db) {
  return nextNumber(db, "payments", "invoice_no", "INV");
}

export function resolveCoupon(db, branchId, code, billPaise, onDate) {
  if (!code) return { coupon: null, discount: 0 };
  const coupon = db.prepare("SELECT * FROM coupons WHERE branch_id=? AND code=?").get(branchId, String(code).trim().toUpperCase());
  if (!coupon) throw new Error("Coupon code not found.");
  if (!coupon.active) throw new Error("This coupon is disabled.");
  if (coupon.valid_from && onDate < coupon.valid_from) throw new Error(`This coupon is valid from ${coupon.valid_from}.`);
  if (coupon.valid_to && onDate > coupon.valid_to) throw new Error(`This coupon expired on ${coupon.valid_to}.`);
  if (billPaise < (coupon.min_amount_paise || 0)) throw new Error(`This coupon needs a minimum bill of ${(coupon.min_amount_paise / 100).toFixed(2)}.`);
  if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) throw new Error("This coupon has reached its usage limit.");
  const raw = coupon.type === "percent" ? Math.round((billPaise * coupon.value) / 100) : coupon.value;
  return { coupon, discount: Math.min(Math.max(0, raw), billPaise) };
}

export function createSubscriptionWithPayment(db, data) {
  return transaction(db, () => {
    const plan = db.prepare("SELECT * FROM membership_plans WHERE id=?").get(data.planId);
    if (!plan) throw new Error("Membership plan not found");
    const client = db.prepare("SELECT * FROM clients WHERE id=?").get(data.clientId);
    if (!client) throw new Error("Client not found");

    const startDate = data.startDate || todayISO();
    const endDate = data.endDate || planEndDate(startDate, plan.tenure_value, plan.tenure_unit);
    if (endDate < startDate) throw new Error("End date must be on or after the start date");

    const base = Number(data.basePrice ?? plan.price_paise) || 0;
    const selling = Number(data.sellingPrice ?? plan.discount_price_paise ?? plan.price_paise) || 0;
    const discount = Number(data.discount ?? 0) || 0;
    const couponDiscount = Math.max(0, Number(data.couponDiscount ?? 0) || 0);
    const cgst = Number(data.cgst ?? 0) || 0;
    const sgst = Number(data.sgst ?? 0) || 0;
    const total = Math.max(0, selling + cgst + sgst - discount - couponDiscount);
    const received = Number(data.receivedAmount ?? total) || 0;
    if (received < 0 || received > total) throw new Error("Received amount must be between zero and the bill total");
    const paymentStatus = received >= total ? "paid" : received > 0 ? "partial" : "pending";

    const inserted = db.prepare(
      `INSERT INTO subscriptions
        (branch_id, code, client_id, plan_id, trainer_id, start_date, end_date, base_price_paise, selling_price_paise,
         discount_paise, coupon_id, coupon_discount_paise, cgst_paise, sgst_paise, total_amount_paise, status, payment_status, sessions_total,
         freeze_days_used, previous_subscription_id, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 0, ?, ?, ?, ?)`
    ).run(
      data.branchId,
      `TMP-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      data.clientId,
      data.planId,
      data.trainerId || null,
      startDate,
      endDate,
      base,
      selling,
      discount,
      data.couponId || null,
      couponDiscount,
      cgst,
      sgst,
      total,
      paymentStatus,
      Number(data.sessionsTotal || 0),
      data.previousSubscriptionId || null,
      data.notes || null,
      data.createdBy || null,
      data.createdAt || new Date().toISOString()
    );
    const subscriptionId = Number(inserted.lastInsertRowid);
    const code = `SUB-${100000000 + subscriptionId}`;
    db.prepare("UPDATE subscriptions SET code=? WHERE id=?").run(code, subscriptionId);
    if (data.couponId) db.prepare("UPDATE coupons SET used_count = used_count + 1 WHERE id=?").run(data.couponId);

    const receiptNo = data.receiptNo || nextReceiptNo(db);
    const invoiceNo = data.invoiceNo || nextInvoiceNo(db);
    const payment = db.prepare(
      `INSERT INTO payments
        (branch_id, receipt_no, invoice_no, client_id, subscription_id, amount_paise, total_paise, discount_paise,
         cgst_paise, sgst_paise, mode, status, paid_at, next_due_date, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      data.branchId,
      receiptNo,
      invoiceNo,
      data.clientId,
      subscriptionId,
      received,
      total,
      discount,
      cgst,
      sgst,
      data.paymentMode || "Cash",
      received >= total ? "paid" : "pending",
      data.paidAt || data.invoiceDate || startDate,
      data.nextDueDate || (received < total ? addDays(startDate, 7) : null),
      data.notes || null,
      data.createdBy || null,
      data.createdAt || new Date().toISOString()
    );

    if (data.batchId) {
      db.prepare("INSERT OR IGNORE INTO batch_members (batch_id, client_id) VALUES (?, ?)").run(data.batchId, data.clientId);
    }

    recalculateClientStatus(db, data.clientId, { today: data.today || todayISO() });
    audit(db, {
      branchId: data.branchId,
      userId: data.createdBy,
      action: "subscription.create",
      entity: "subscription",
      entityId: subscriptionId,
      details: { code, clientId: data.clientId, planId: data.planId, total, received }
    });

    return {
      subscription: db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscriptionId),
      payment: db.prepare("SELECT * FROM payments WHERE id=?").get(Number(payment.lastInsertRowid)),
      plan,
      client: getClient(db, data.clientId)
    };
  });
}

export function getSubscriptionBalance(db, subscriptionId) {
  const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscriptionId);
  if (!subscription) throw new Error("Subscription not found");
  const paid = db.prepare("SELECT COALESCE(SUM(amount_paise),0) AS n FROM payments WHERE subscription_id=? AND status != 'cancelled'").get(subscriptionId).n;
  return Math.max(0, subscription.total_amount_paise - paid);
}

export function addPayment(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Payment amount must be greater than zero");
    const balance = getSubscriptionBalance(db, subscription.id);
    if (amount > balance) throw new Error("Payment cannot exceed the outstanding balance");

    const paidAt = data.paidAt || todayISO();
    const receiptNo = data.receiptNo || nextReceiptNo(db);
    const inserted = db.prepare(
      `INSERT INTO payments
        (branch_id, receipt_no, invoice_no, client_id, subscription_id, amount_paise, total_paise, discount_paise,
         cgst_paise, sgst_paise, mode, status, paid_at, next_due_date, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      subscription.branch_id,
      receiptNo,
      data.invoiceNo || nextInvoiceNo(db),
      subscription.client_id,
      subscription.id,
      amount,
      subscription.total_amount_paise,
      subscription.discount_paise,
      subscription.cgst_paise,
      subscription.sgst_paise,
      data.mode || "Cash",
      "paid",
      paidAt,
      null,
      data.notes || null,
      data.createdBy || null,
      data.createdAt || new Date().toISOString()
    );
    const newBalance = getSubscriptionBalance(db, subscription.id);
    db.prepare("UPDATE subscriptions SET payment_status=?, updated_at=datetime('now') WHERE id=?").run(
      newBalance <= 0 ? "paid" : "partial",
      subscription.id
    );
    recalculateClientStatus(db, subscription.client_id, { today: data.today || todayISO() });
    audit(db, {
      branchId: subscription.branch_id,
      userId: data.createdBy,
      action: "payment.create",
      entity: "payment",
      entityId: Number(inserted.lastInsertRowid),
      details: { subscriptionId: subscription.id, amount, balance: newBalance }
    });
    return db.prepare("SELECT * FROM payments WHERE id=?").get(Number(inserted.lastInsertRowid));
  });
}

export function freezeSubscription(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    if (subscription.status !== "active") throw new Error("Only an active subscription can be frozen");
    const fromDate = data.fromDate;
    const toDate = data.toDate;
    if (!fromDate || !toDate) throw new Error("Freeze dates are required");
    const days = daysBetween(fromDate, toDate) + 1;
    if (days <= 0) throw new Error("Freeze end date must be after the start date");
    const plan = db.prepare("SELECT * FROM membership_plans WHERE id=?").get(subscription.plan_id);
    const maxFreeze = Number(plan?.freeze_days || 0);
    if (maxFreeze > 0 && subscription.freeze_days_used + days > maxFreeze) {
      throw new Error(`This plan allows only ${maxFreeze} freeze days`);
    }
    const newEnd = addDays(subscription.end_date, days);
    db.prepare(
      "UPDATE subscriptions SET status='frozen', end_date=?, freeze_days_used=freeze_days_used+?, updated_at=datetime('now') WHERE id=?"
    ).run(newEnd, days, subscription.id);
    db.prepare(
      "INSERT INTO subscription_events (subscription_id, type, from_date, to_date, days, fee_paise, reason, created_by) VALUES (?, 'freeze', ?, ?, ?, ?, ?, ?)"
    ).run(subscription.id, fromDate, toDate, days, Number(data.fee || 0), data.reason || null, data.createdBy || null);
    recalculateClientStatus(db, subscription.client_id, { today: data.today || todayISO() });
    audit(db, {
      branchId: subscription.branch_id,
      userId: data.createdBy,
      action: "subscription.freeze",
      entity: "subscription",
      entityId: subscription.id,
      details: { fromDate, toDate, days, newEnd }
    });
    return db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscription.id);
  });
}

export function extendSubscription(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    if (subscription.status === "cancelled") throw new Error("A cancelled subscription cannot be extended");
    const days = Number(data.days || 0);
    if (!days || days <= 0) throw new Error("Extension days must be greater than zero");
    const newEnd = addDays(subscription.end_date, days);
    db.prepare("UPDATE subscriptions SET end_date=?, status='active', updated_at=datetime('now') WHERE id=?").run(newEnd, subscription.id);
    db.prepare(
      "INSERT INTO subscription_events (subscription_id, type, from_date, to_date, days, amount_paise, fee_paise, reason, created_by) VALUES (?, 'extend', ?, ?, ?, ?, ?, ?, ?)"
    ).run(subscription.id, subscription.end_date, newEnd, days, Number(data.amount || 0), Number(data.fee || 0), data.reason || null, data.createdBy || null);
    recalculateClientStatus(db, subscription.client_id, { today: data.today || todayISO() });
    audit(db, { branchId: subscription.branch_id, userId: data.createdBy, action: "subscription.extend", entity: "subscription", entityId: subscription.id, details: { days, newEnd } });
    return db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscription.id);
  });
}

export function cancelSubscription(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    if (subscription.status === "cancelled") return subscription;
    db.prepare("UPDATE subscriptions SET status='cancelled', updated_at=datetime('now') WHERE id=?").run(subscription.id);
    db.prepare(
      "INSERT INTO subscription_events (subscription_id, type, from_date, to_date, days, amount_paise, fee_paise, reason, created_by) VALUES (?, 'cancel', ?, ?, 0, ?, ?, ?, ?)"
    ).run(subscription.id, data.fromDate || todayISO(), data.fromDate || todayISO(), Number(data.refund || 0), Number(data.fee || 0), data.reason || null, data.createdBy || null);
    recalculateClientStatus(db, subscription.client_id, { today: data.today || todayISO() });
    audit(db, { branchId: subscription.branch_id, userId: data.createdBy, action: "subscription.cancel", entity: "subscription", entityId: subscription.id, details: { reason: data.reason || null } });
    return db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscription.id);
  });
}

export function transferSubscription(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    const target = db.prepare("SELECT * FROM clients WHERE id=?").get(data.toClientId);
    if (!target) throw new Error("Target client not found");
    if (target.id === subscription.client_id) throw new Error("Subscription already belongs to this client");
    const fromClientId = subscription.client_id;
    db.prepare("UPDATE subscriptions SET client_id=?, updated_at=datetime('now') WHERE id=?").run(target.id, subscription.id);
    db.prepare(
      "INSERT INTO subscription_events (subscription_id, type, from_date, to_date, days, amount_paise, fee_paise, new_client_id, reason, created_by) VALUES (?, 'transfer', ?, ?, 0, ?, ?, ?, ?, ?)"
    ).run(subscription.id, todayISO(), subscription.end_date, Number(data.amount || 0), Number(data.fee || 0), target.id, data.reason || null, data.createdBy || null);
    recalculateClientStatus(db, fromClientId, { today: data.today || todayISO() });
    recalculateClientStatus(db, target.id, { today: data.today || todayISO() });
    audit(db, { branchId: subscription.branch_id, userId: data.createdBy, action: "subscription.transfer", entity: "subscription", entityId: subscription.id, details: { fromClientId, toClientId: target.id } });
    return db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscription.id);
  });
}

export function changeSubscriptionPlan(db, data) {
  return transaction(db, () => {
    const subscription = db.prepare("SELECT * FROM subscriptions WHERE id=?").get(data.subscriptionId);
    if (!subscription) throw new Error("Subscription not found");
    const plan = db.prepare("SELECT * FROM membership_plans WHERE id=?").get(data.newPlanId);
    if (!plan) throw new Error("New membership plan not found");
    const type = data.type === "downgrade" ? "downgrade" : "upgrade";
    const difference = Number(data.amount || 0);
    const newEnd = data.endDate || subscription.end_date;
    db.prepare("UPDATE subscriptions SET plan_id=?, end_date=?, total_amount_paise=total_amount_paise+?, updated_at=datetime('now') WHERE id=?").run(plan.id, newEnd, difference, subscription.id);
    db.prepare(
      "INSERT INTO subscription_events (subscription_id, type, from_date, to_date, days, amount_paise, fee_paise, new_plan_id, reason, created_by) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)"
    ).run(subscription.id, type, todayISO(), newEnd, difference, Number(data.fee || 0), plan.id, data.reason || null, data.createdBy || null);
    audit(db, { branchId: subscription.branch_id, userId: data.createdBy, action: `subscription.${type}`, entity: "subscription", entityId: subscription.id, details: { newPlanId: plan.id, difference } });
    return db.prepare("SELECT * FROM subscriptions WHERE id=?").get(subscription.id);
  });
}

export function listSubscriptions(db, { branchId, status = "", search = "", planId = "", limit = 50, offset = 0 } = {}) {
  const where = ["s.branch_id = ?"];
  const params = [branchId];
  if (status) {
    where.push("s.status = ?");
    params.push(status);
  }
  if (planId) {
    where.push("s.plan_id = ?");
    params.push(planId);
  }
  if (search) {
    where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR s.code LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  const rows = db.prepare(
    `SELECT s.*, c.first_name, c.last_name, c.phone, c.code AS client_code, p.name AS plan_name,
       (SELECT COALESCE(SUM(pa.amount_paise),0) FROM payments pa WHERE pa.subscription_id=s.id AND pa.status != 'cancelled') AS paid_paise
     FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans p ON p.id=s.plan_id
     WHERE ${where.join(" AND ")} ORDER BY s.id DESC LIMIT ? OFFSET ?`
  ).all(...params, limit, offset);
  const total = db.prepare(
    `SELECT COUNT(*) AS n FROM subscriptions s JOIN clients c ON c.id=s.client_id WHERE ${where.join(" AND ")}`
  ).get(...params).n;
  return { rows, total };
}

export function getActiveSubscription(db, clientId, { today = todayISO() } = {}) {
  return db.prepare(
    "SELECT * FROM subscriptions WHERE client_id=? AND status IN ('active','frozen') AND end_date >= ? ORDER BY end_date DESC LIMIT 1"
  ).get(clientId, today);
}

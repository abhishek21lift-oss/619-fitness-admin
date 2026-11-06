import { requireAuth } from "../auth.js";
import { audit } from "../lib/audit.js";
import { todayISO, planEndDate } from "../lib/dates.js";
import { rupeesToPaise } from "../lib/money.js";
import { createClient, getClient, recalculateClientStatus } from "../services/clients.js";
import {
  createSubscriptionWithPayment,
  addPayment,
  getSubscriptionBalance,
  listSubscriptions,
  nextReceiptNo,
  resolveCoupon
} from "../services/billing.js";
import { flash, pageParams, csvResponse } from "./_helpers.js";

const MODES = ["Cash", "Online", "UPI", "Credit Card", "Debit Card", "Card", "PayTM", "Bajaj EMI", "Cheque", "NEFT", "RazorPay", "Google Pay", "PhonePe", "Fitternity", "FIT PASS", "Payment Link"];

function billingLookups(db) {
  return {
    clients: db.prepare("SELECT id, code, first_name, last_name, phone, email, gender, assigned_trainer_id FROM clients WHERE status != 'deleted' ORDER BY first_name LIMIT 1000").all(),
    plans: db.prepare("SELECT * FROM membership_plans WHERE active=1 ORDER BY sequence, id").all(),
    trainers: db.prepare("SELECT id, name FROM users WHERE role='trainer' AND is_active=1 ORDER BY name").all(),
    staff: db.prepare("SELECT id, name FROM users WHERE is_active=1 ORDER BY name").all(),
    batches: db.prepare("SELECT id, name FROM batches WHERE active=1 ORDER BY name").all(),
    services: db.prepare("SELECT id, name FROM services WHERE active=1 ORDER BY name").all()
  };
}

function markEnquiryConverted(db, enquiryId, clientId) {
  if (!enquiryId) return;
  db.prepare("UPDATE enquiries SET status='converted', stage='tapped', updated_at=datetime('now') WHERE id=? AND client_id=?").run(enquiryId, clientId);
  db.prepare("UPDATE followups SET status='done', completed_at=datetime('now') WHERE enquiry_id=? AND status='open'").run(enquiryId);
}

export default function billingRoutes(app) {
  const db = () => app.locals.db;

  app.get("/fitness-center/customer/quick-add-customer-subscription/", requireAuth, (req, res) => {
    const selected = req.query.client ? getClient(db(), Number(req.query.client)) : null;
    res.render("pages/quick-billing.ejs", {
      title: "Quick Billing",
      ...billingLookups(db()),
      selected,
      enquiryId: Number(req.query.enquiry) || null,
      modes: MODES,
      today: todayISO()
    });
  });

  app.post("/fitness-center/customer/quick-add-customer-subscription/", requireAuth, (req, res) => {
    const body = req.body;
    const plan = db().prepare("SELECT * FROM membership_plans WHERE id=?").get(Number(body.plan_id));
    if (!plan) return res.redirect(flash("/fitness-center/customer/quick-add-customer-subscription/", "Choose a membership plan.", "error"));
    const startDate = body.start_date || todayISO();
    const endDate = body.end_date || planEndDate(startDate, plan.tenure_value, plan.tenure_unit);
    const selling = rupeesToPaise(body.selling_price) || plan.discount_price_paise || plan.price_paise;
    let coupon = { coupon: null, discount: 0 };
    try {
      coupon = resolveCoupon(db(), req.user.branch_id, body.coupon_code, selling, body.invoice_date || startDate);
    } catch (error) {
      return res.redirect(flash("/fitness-center/customer/quick-add-customer-subscription/", error.message, "error"));
    }
    let clientId = Number(body.client_id) || 0;
    try {
      if (!clientId) {
        const client = createClient(db(), {
          branchId: req.user.branch_id,
          firstName: body.customer_first_name,
          lastName: body.customer_last_name,
          email: body.email,
          phone: body.mobileNo,
          gender: body.gender || "Other",
          dob: body.dob,
          sourcePromo: body.source_promo || "Walk In",
          assignedTrainerId: Number(body.trainer_id) || null,
          clientRepId: req.user.id
        });
        clientId = client.id;
      }
    } catch (error) {
      if (error.code === "DUPLICATE_PHONE") {
        return res.status(409).render("pages/duplicate-client.ejs", { title: "Member already exists", existing: error.client, phone: body.mobileNo });
      }
      throw error;
    }
    const total = Math.max(0, selling + rupeesToPaise(body.cgst) + rupeesToPaise(body.sgst) - rupeesToPaise(body.discount) - coupon.discount);
    const received = body.received_amount === "" || body.received_amount === undefined ? total : rupeesToPaise(body.received_amount);
    try {
      const sale = createSubscriptionWithPayment(db(), {
        branchId: req.user.branch_id,
        clientId,
        planId: plan.id,
        trainerId: Number(body.trainer_id) || null,
        startDate,
        endDate,
        basePrice: rupeesToPaise(body.base_price) || plan.price_paise,
        sellingPrice: selling,
        discount: rupeesToPaise(body.discount),
        couponId: coupon.coupon?.id || null,
        couponDiscount: coupon.discount,
        cgst: rupeesToPaise(body.cgst),
        sgst: rupeesToPaise(body.sgst),
        receivedAmount: Math.min(received, total),
        paymentMode: body.payment_mode || "Cash",
        invoiceDate: body.invoice_date || startDate,
        nextDueDate: body.next_due_date || null,
        notes: body.notes,
        billRepId: Number(body.bill_rep_id) || req.user.id,
        batchId: Number(body.batch_id) || null,
        createdBy: req.user.id
      });
      markEnquiryConverted(db(), Number(body.enquiry_id) || null, clientId);
      audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "billing.quick", entity: "subscription", entityId: sale.subscription.id, details: { clientId, planId: plan.id } });
      res.redirect(`/fitness-center/customer/quick-add-customer-subscription/summary/${sale.payment.id}/?ok=${encodeURIComponent("Membership sold and receipt created.")}`);
    } catch (error) {
      res.redirect(flash("/fitness-center/customer/quick-add-customer-subscription/", error.message, "error"));
    }
  });

  app.get("/fitness-center/customer/quick-add-customer-subscription/summary/:paymentId/", requireAuth, (req, res) => {
    const payment = db().prepare("SELECT * FROM payments WHERE id=? AND branch_id=?").get(req.params.paymentId, req.user.branch_id);
    if (!payment) return res.status(404).render("pages/error.ejs", { title: "Receipt not found", message: "That receipt does not exist." });
    const subscription = db().prepare("SELECT s.*, p.name AS plan_name, c.code AS coupon_code FROM subscriptions s JOIN membership_plans p ON p.id=s.plan_id LEFT JOIN coupons c ON c.id=s.coupon_id WHERE s.id=?").get(payment.subscription_id);
    const client = getClient(db(), payment.client_id);
    const balance = getSubscriptionBalance(db(), payment.subscription_id);
    const payments = db().prepare("SELECT * FROM payments WHERE subscription_id=? ORDER BY id").all(payment.subscription_id);
    res.render("pages/billing-summary.ejs", {
      title: "Bill Summary",
      payment,
      subscription,
      client,
      balance,
      payments,
      step: "summary"
    });
  });

  app.get("/merchant/fitness-center/customers/subscriptions/", requireAuth, (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const { rows, total } = listSubscriptions(db(), {
      branchId: req.user.branch_id,
      status: req.query.status || "",
      search: String(req.query.q || ""),
      planId: req.query.plan || "",
      limit,
      offset
    });
    const plans = db().prepare("SELECT id, name FROM membership_plans WHERE active=1 ORDER BY name").all();
    res.render("pages/subscriptions.ejs", { title: "Subscriptions", rows, total, page, limit, plans, filters: req.query });
  });

  app.get("/merchant/fitness-center/customers/payments/", requireAuth, (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const where = ["pay.branch_id = ?"];
    const params = [req.user.branch_id];
    const q = String(req.query.q || "").trim();
    if (q) {
      where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR c.code LIKE ? OR pay.receipt_no LIKE ? OR pay.invoice_no LIKE ?)");
      for (let i = 0; i < 6; i += 1) params.push(`%${q}%`);
    }
    if (req.query.from) {
      where.push("pay.paid_at >= ?");
      params.push(req.query.from);
    }
    if (req.query.to) {
      where.push("pay.paid_at <= ?");
      params.push(req.query.to);
    }
    if (req.query.mode) {
      where.push("pay.mode = ?");
      params.push(req.query.mode);
    }
    if (req.query.status) {
      where.push("pay.status = ?");
      params.push(req.query.status);
    }
    if (req.query.plan) {
      where.push("s.plan_id = ?");
      params.push(req.query.plan);
    }
    const join = "FROM payments pay JOIN clients c ON c.id=pay.client_id LEFT JOIN subscriptions s ON s.id=pay.subscription_id LEFT JOIN membership_plans p ON p.id=s.plan_id";
    const summary = db()
      .prepare(
        `SELECT COALESCE(SUM(pay.total_paise),0) AS total, COALESCE(SUM(CASE WHEN pay.status!='cancelled' THEN pay.amount_paise ELSE 0 END),0) AS paid,
          COALESCE(SUM(CASE WHEN pay.status='cancelled' THEN pay.amount_paise ELSE 0 END),0) AS cancelled,
          COALESCE(SUM(CASE WHEN pay.status!='cancelled' THEN pay.total_paise - pay.amount_paise ELSE 0 END),0) AS balance
         ${join} WHERE ${where.join(" AND ")}`
      )
      .get(...params);
    const modeTotals = db()
      .prepare(`SELECT pay.mode, COALESCE(SUM(pay.amount_paise),0) AS total ${join} WHERE ${where.join(" AND ")} AND pay.status!='cancelled' GROUP BY pay.mode ORDER BY total DESC`)
      .all(...params);
    const rows = db()
      .prepare(
        `SELECT pay.*, c.first_name, c.last_name, c.phone, c.code AS client_code, s.start_date, s.end_date, p.name AS plan_name,
           (SELECT COALESCE(SUM(x.amount_paise),0) FROM payments x WHERE x.subscription_id=pay.subscription_id AND x.status!='cancelled') AS sub_paid
         ${join} WHERE ${where.join(" AND ")} ORDER BY pay.paid_at DESC, pay.id DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);
    const total = db().prepare(`SELECT COUNT(*) AS n ${join} WHERE ${where.join(" AND ")}`).get(...params).n;
    const plans = db().prepare("SELECT id, name FROM membership_plans ORDER BY name").all();
    if (String(req.query.format || "") === "csv") {
      return csvResponse(res, "receipt-register", [
        { key: "invoice_no", label: "Invoice no" },
        { key: "receipt_no", label: "Receipt no" },
        { key: "paid_at", label: "Receipt date", type: "date" },
        { key: "client_code", label: "Customer ID" },
        { key: "first_name", label: "First name" },
        { key: "last_name", label: "Last name" },
        { key: "phone", label: "Phone" },
        { key: "plan_name", label: "Plan" },
        { key: "start_date", label: "Start", type: "date" },
        { key: "end_date", label: "End", type: "date" },
        { key: "mode", label: "Mode" },
        { key: "total_paise", label: "Total bill", type: "money" },
        { key: "amount_paise", label: "Paid", type: "money" },
        { key: "status", label: "Status" }
      ], rows);
    }
    res.render("pages/receipts.ejs", { title: "Receipt Register", rows, total, page, limit, summary, modeTotals, plans, modes: MODES, filters: req.query });
  });

  app.get("/fitness-center/receipt/:id/", requireAuth, (req, res) => {
    const payment = db().prepare("SELECT * FROM payments WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!payment) return res.status(404).render("pages/error.ejs", { title: "Receipt not found", message: "That receipt does not exist." });
    const subscription = db().prepare("SELECT s.*, p.name AS plan_name, p.terms, c.code AS coupon_code FROM subscriptions s JOIN membership_plans p ON p.id=s.plan_id LEFT JOIN coupons c ON c.id=s.coupon_id WHERE s.id=?").get(payment.subscription_id);
    const client = getClient(db(), payment.client_id);
    const payments = db().prepare("SELECT * FROM payments WHERE subscription_id=? AND status!='cancelled' ORDER BY id").all(payment.subscription_id);
    const paid = payments.reduce((sum, p) => sum + p.amount_paise, 0);
    res.render("pages/receipt.ejs", { title: `Receipt ${payment.receipt_no}`, payment, subscription, client, payments, paid, balance: Math.max(0, (subscription?.total_amount_paise || 0) - paid) });
  });

  app.post("/merchant/fitness-center/customers/payments/:id/edit/", requireAuth, (req, res) => {
    const payment = db().prepare("SELECT * FROM payments WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!payment) return res.redirect(flash("/merchant/fitness-center/customers/payments/", "Receipt not found.", "error"));
    const amount = rupeesToPaise(req.body.amount);
    if (amount < 0 || amount > payment.total_paise) {
      return res.redirect(flash("/merchant/fitness-center/customers/payments/", "Paid amount must be between zero and the bill total.", "error"));
    }
    db().prepare("UPDATE payments SET amount_paise=?, mode=?, paid_at=?, status=?, notes=? WHERE id=?").run(
      amount,
      req.body.mode || payment.mode,
      req.body.paid_at || payment.paid_at,
      req.body.status === "cancelled" ? "cancelled" : "paid",
      req.body.notes ?? payment.notes,
      payment.id
    );
    if (payment.subscription_id) {
      const paid = db().prepare("SELECT COALESCE(SUM(amount_paise),0) AS n FROM payments WHERE subscription_id=? AND status!='cancelled'").get(payment.subscription_id).n;
      const sub = db().prepare("SELECT * FROM subscriptions WHERE id=?").get(payment.subscription_id);
      db().prepare("UPDATE subscriptions SET payment_status=? WHERE id=?").run(paid >= sub.total_amount_paise ? "paid" : paid > 0 ? "partial" : "pending", sub.id);
      recalculateClientStatus(db(), sub.client_id);
    }
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "payment.edit", entity: "payment", entityId: payment.id, details: { amount, status: req.body.status } });
    res.redirect(flash("/merchant/fitness-center/customers/payments/", "Receipt updated and subscription balance recalculated."));
  });

  app.post("/merchant/fitness-center/customers/payments/sms/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.payment_ids || []).map(Number).filter(Boolean);
    if (!ids.length) return res.redirect(flash("/merchant/fitness-center/customers/payments/", "Select at least one receipt.", "error"));
    const get = db().prepare("SELECT pay.*, c.phone FROM payments pay JOIN clients c ON c.id=pay.client_id WHERE pay.id=? AND pay.branch_id=?");
    const insert = db().prepare("INSERT INTO messages (branch_id, channel, client_id, recipient, subject, body, status, provider, related_type, related_id, created_by) VALUES (?, 'sms', ?, ?, 'Receipt', ?, 'simulated', 'local', 'payment', ?, ?)");
    let count = 0;
    for (const id of ids) {
      const row = get.get(id, req.user.branch_id);
      if (!row) continue;
      insert.run(req.user.branch_id, row.client_id, row.phone, `Receipt ${row.receipt_no} for ₹${(row.amount_paise / 100).toFixed(2)} recorded.`, row.id, req.user.id);
      count += 1;
    }
    res.redirect(flash("/merchant/fitness-center/customers/payments/", `${count} SMS message${count === 1 ? "" : "s"} queued in the outbox (provider not configured).`));
  });

  // ---------- membership plans ----------
  app.get("/merchant/fitness-center/membership-plan/", requireAuth, (req, res) => {
    const rows = db()
      .prepare(
        `SELECT p.*, (SELECT COUNT(*) FROM subscriptions s WHERE s.plan_id=p.id) AS subscriber_count
         FROM membership_plans p WHERE p.branch_id=? ORDER BY p.sequence, p.id`
      )
      .all(req.user.branch_id);
    res.render("pages/plans.ejs", { title: "My Membership Plans", rows });
  });

  app.get("/fitness-center/membership-plan/basic-information/", requireAuth, (req, res) => {
    const services = db().prepare("SELECT * FROM services WHERE active=1 ORDER BY name").all();
    const trainers = db().prepare("SELECT id, name FROM users WHERE role='trainer' AND is_active=1 ORDER BY name").all();
    res.render("pages/plan-form.ejs", { title: "Create Membership Plan", action: "/fitness-center/membership-plan/basic-information/", services, trainers, record: {} });
  });

  const savePlan = (req, res, planId = null) => {
    const body = req.body;
    const categories = [].concat(body.categories || []).map(Number);
    const price = rupeesToPaise(body.price);
    const discountPrice = rupeesToPaise(body.discount_price) || price;
    const total = Math.max(0, discountPrice - rupeesToPaise(body.plan_discount));
    const values = [
      String(body.name || "").trim(),
      body.description || null,
      categories.length ? String(categories[0]) : null,
      JSON.stringify(categories),
      body.show_in_app ? 1 : 0,
      body.restrict_buy ? 1 : 0,
      body.allow_class_booking ? 1 : 0,
      body.disable_msgs ? 1 : 0,
      Number(body.tenure_value) || 1,
      body.tenure_unit || "months",
      body.is_one_time ? 1 : 0,
      Number(body.freeze_days) || 0,
      Number(body.weekly_class_limit) || 0,
      body.is_free_trial ? 1 : 0,
      price,
      discountPrice,
      total,
      Number(body.sequence) || 0,
      body.appointment_type || null,
      body.terms || null
    ];
    if (!values[0]) return res.redirect(flash("/fitness-center/membership-plan/basic-information/", "Plan name is required.", "error"));
    if (planId) {
      db().prepare(
        `UPDATE membership_plans SET name=?, description=?, category=?, categories_json=?, show_in_app=?, restrict_buy=?, allow_class_booking=?, disable_msgs=?,
         tenure_value=?, tenure_unit=?, is_one_time=?, freeze_days=?, weekly_class_limit=?, is_free_trial=?, price_paise=?, discount_price_paise=?,
         total_price_paise=?, sequence=?, appointment_type=?, terms=? WHERE id=? AND branch_id=?`
      ).run(...values, planId, req.user.branch_id);
    } else {
      db().prepare(
        `INSERT INTO membership_plans (branch_id, name, description, category, categories_json, show_in_app, restrict_buy, allow_class_booking, disable_msgs,
         tenure_value, tenure_unit, is_one_time, freeze_days, weekly_class_limit, is_free_trial, price_paise, discount_price_paise, total_price_paise,
         sequence, appointment_type, terms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(req.user.branch_id, ...values);
      planId = Number(db().prepare("SELECT last_insert_rowid() AS id").get().id);
    }
    db().prepare("DELETE FROM plan_trainers WHERE plan_id=?").run(planId);
    const trainerIds = [].concat(body.trainer_ids || []).map(Number).filter(Boolean);
    const addTrainer = db().prepare("INSERT INTO plan_trainers (plan_id, user_id, session_count, unlimited_sessions) VALUES (?, ?, ?, ?)");
    for (const trainerId of trainerIds) addTrainer.run(planId, trainerId, Number(body.session_count) || 0, body.unlimited_sessions ? 1 : 0);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: planId ? "plan.update" : "plan.create", entity: "plan", entityId: planId, details: { name: values[0] } });
    res.redirect(flash("/merchant/fitness-center/membership-plan/", "Membership plan saved."));
  };

  app.post("/fitness-center/membership-plan/basic-information/", requireAuth, (req, res) => savePlan(req, res));

  app.get("/fitness-center/membership-plan/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM membership_plans WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Plan not found", message: "That plan does not exist." });
    const services = db().prepare("SELECT * FROM services WHERE active=1 ORDER BY name").all();
    const trainers = db().prepare("SELECT id, name FROM users WHERE role='trainer' AND is_active=1 ORDER BY name").all();
    record.categories = JSON.parse(record.categories_json || "[]");
    record.trainer_ids = db().prepare("SELECT user_id FROM plan_trainers WHERE plan_id=?").all(record.id).map((r) => r.user_id);
    res.render("pages/plan-form.ejs", { title: "Edit Membership Plan", action: `/fitness-center/membership-plan/${record.id}/edit/`, services, trainers, record });
  });

  app.post("/fitness-center/membership-plan/:id/edit/", requireAuth, (req, res) => savePlan(req, res, Number(req.params.id)));

  app.post("/fitness-center/membership-plan/:id/toggle/", requireAuth, (req, res) => {
    db().prepare("UPDATE membership_plans SET active = 1 - active WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    res.redirect(flash("/merchant/fitness-center/membership-plan/", "Plan availability updated."));
  });

  // ---------- coupons ----------
  app.get("/fitness-center/customer/coupon-basic-information/", requireAuth, (req, res) => {
    res.render("pages/coupon-form.ejs", { title: "Create Coupon", action: "/fitness-center/customer/coupon-basic-information/", record: {} });
  });

  const saveCoupon = (req, res, id = null) => {
    const b = req.body;
    const value = b.type === "percent" ? Number(b.value) : rupeesToPaise(b.value);
    const vals = [String(b.code || "").trim().toUpperCase(), b.name || null, b.type || "percent", value, b.valid_from || null, b.valid_to || null, rupeesToPaise(b.min_amount), Number(b.usage_limit) || 0];
    if (!vals[0]) return res.redirect(flash("/fitness-center/customer/coupon-basic-information/", "Coupon code is required.", "error"));
    if (id) {
      db().prepare("UPDATE coupons SET code=?, name=?, type=?, value=?, valid_from=?, valid_to=?, min_amount_paise=?, usage_limit=? WHERE id=? AND branch_id=?").run(...vals, id, req.user.branch_id);
    } else {
      db().prepare("INSERT INTO coupons (branch_id, code, name, type, value, valid_from, valid_to, min_amount_paise, usage_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(req.user.branch_id, ...vals);
    }
    res.redirect(flash("/fitness-center/customer/coupons-list/", "Coupon saved."));
  };

  app.post("/fitness-center/customer/coupon-basic-information/", requireAuth, (req, res) => saveCoupon(req, res));
  app.get("/fitness-center/customer/coupons-list/", requireAuth, (req, res) => {
    const rows = db().prepare("SELECT * FROM coupons WHERE branch_id=? ORDER BY id DESC").all(req.user.branch_id);
    res.render("pages/coupons.ejs", { title: "My Coupons", rows });
  });
  app.get("/fitness-center/customer/coupon/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM coupons WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!record) return res.redirect(flash("/fitness-center/customer/coupons-list/", "Coupon not found.", "error"));
    res.render("pages/coupon-form.ejs", { title: "Edit Coupon", action: `/fitness-center/customer/coupon/${record.id}/edit/`, record });
  });
  app.post("/fitness-center/customer/coupon/:id/edit/", requireAuth, (req, res) => saveCoupon(req, res, Number(req.params.id)));
  app.post("/fitness-center/customer/coupon/:id/toggle/", requireAuth, (req, res) => {
    db().prepare("UPDATE coupons SET active=1-active WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    res.redirect(flash("/fitness-center/customer/coupons-list/", "Coupon availability updated."));
  });

  // ---------- combo offers ----------
  app.get("/merchant/fitness-center/create-combo-offer/", requireAuth, (req, res) => {
    const plans = db().prepare("SELECT id, name, discount_price_paise FROM membership_plans WHERE active=1 ORDER BY name").all();
    res.render("pages/combo-form.ejs", { title: "Add Combo Offer", action: "/merchant/fitness-center/create-combo-offer/", plans, record: {} });
  });

  app.post("/merchant/fitness-center/create-combo-offer/", requireAuth, (req, res) => {
    const b = req.body;
    if (!String(b.name || "").trim()) return res.redirect(flash("/merchant/fitness-center/create-combo-offer/", "Combo name is required.", "error"));
    const result = db().prepare("INSERT INTO combo_offers (branch_id, name, price_paise, valid_from, valid_to) VALUES (?, ?, ?, ?, ?)").run(
      req.user.branch_id, String(b.name).trim(), rupeesToPaise(b.price), b.valid_from || null, b.valid_to || null
    );
    const comboId = Number(result.lastInsertRowid);
    const add = db().prepare("INSERT INTO combo_items (combo_id, plan_id) VALUES (?, ?)");
    for (const planId of [].concat(b.plan_ids || []).map(Number).filter(Boolean)) add.run(comboId, planId);
    res.redirect(flash("/merchant/fitness-center/combo-offer-list/", "Combo offer saved."));
  });

  app.get("/merchant/fitness-center/combo-offer-list/", requireAuth, (req, res) => {
    const rows = db()
      .prepare(
        `SELECT c.*, (SELECT GROUP_CONCAT(p.name, ', ') FROM combo_items ci JOIN membership_plans p ON p.id=ci.plan_id WHERE ci.combo_id=c.id) AS plan_names
         FROM combo_offers c WHERE c.branch_id=? ORDER BY c.id DESC`
      )
      .all(req.user.branch_id);
    res.render("pages/combos.ejs", { title: "Combo Offer List", rows });
  });
}

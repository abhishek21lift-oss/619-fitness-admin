import { requireAuth } from "../auth.js";
import { hashPassword } from "../lib/passwords.js";
import { audit } from "../lib/audit.js";
import { rupeesToPaise } from "../lib/money.js";
import { todayISO, addMonths } from "../lib/dates.js";
import { flash } from "./_helpers.js";

const ACCESS = [
  ["dashboard", "Dashboard"],
  ["members", "Members & subscriptions"],
  ["billing", "Billing & receipts"],
  ["classes", "Batches & classes"],
  ["reports", "Registers & reports"],
  ["settings", "Settings & content"],
  ["staff", "Staff & payroll"]
];

function staffLookups(db, branchId) {
  return {
    trainers: db.prepare("SELECT id, name FROM users WHERE branch_id=? AND role='trainer' AND is_active=1 ORDER BY name").all(branchId),
    clients: db.prepare("SELECT id, code, first_name, last_name FROM clients WHERE branch_id=? ORDER BY first_name LIMIT 1000").all(branchId),
    staff: db.prepare("SELECT * FROM users WHERE branch_id=? ORDER BY is_active DESC, name").all(branchId)
  };
}

const saveUser = (app, req, res, { id = null, role }) => {
  const db = app.locals.db;
  const b = req.body;
  if (!String(b.name || "").trim() || !String(b.email || "").trim()) {
    return res.redirect(flash(req.path, "Name and email are required.", "error"));
  }
  const values = [
    String(b.name).trim(), String(b.email).trim().toLowerCase(), b.phone || null, b.designation || null, b.gender || null, b.dob || null,
    Number(b.experience_years) || 0, Number(b.client_limit) || 0, b.show_in_app ? 1 : 0, b.service_type || null,
    rupeesToPaise(b.salary) || 0, b.salary_period || "month", rupeesToPaise(b.late_penalty) || 0, b.deduct_absent ? 1 : 0,
    b.address1 || null, b.city || null, b.state || null, b.pincode || null, b.employee_type || null, role
  ];
  try {
    if (id) {
      db.prepare(
        `UPDATE users SET name=?, email=?, phone=?, designation=?, gender=?, dob=?, experience_years=?, client_limit=?, show_in_app=?,
         service_type=?, salary_paise=?, salary_period=?, late_penalty_paise=?, deduct_absent=?, address1=?, city=?, state=?, pincode=?,
         employee_type=?, role=? WHERE id=? AND branch_id=?`
      ).run(...values, id, req.user.branch_id);
      if (b.password) db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(hashPassword(b.password), id);
      audit(db, { branchId: req.user.branch_id, userId: req.user.id, action: "user.update", entity: "user", entityId: id, details: { role } });
    } else {
      if (!b.password || String(b.password).length < 6) return res.redirect(flash(req.path, "Password must be at least 6 characters.", "error"));
      const result = db.prepare(
        `INSERT INTO users (branch_id, role, employee_type, name, email, password_hash, phone, designation, gender, dob, experience_years,
         client_limit, show_in_app, service_type, salary_paise, salary_period, late_penalty_paise, deduct_absent, address1, city, state, pincode)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(req.user.branch_id, role, b.employee_type || null, values[0], values[1], hashPassword(b.password), ...values.slice(2));
      audit(db, { branchId: req.user.branch_id, userId: req.user.id, action: "user.create", entity: "user", entityId: Number(result.lastInsertRowid), details: { role } });
    }
    res.redirect(flash(role === "trainer" ? "/merchant/fitness-centers/trainers/" : "/merchant/fitness-centers/accounts/", `${role === "trainer" ? "Trainer" : "Staff account"} saved.`));
  } catch (error) {
    const message = String(error.message).includes("UNIQUE") ? "That email address is already registered." : error.message;
    res.redirect(flash(req.path, message, "error"));
  }
};

export default function staffRoutes(app) {
  const db = () => app.locals.db;

  app.get("/fitness-center/trainer/basic-information/", requireAuth, (req, res) => {
    res.render("pages/user-form.ejs", { title: "Add Trainer", action: "/fitness-center/trainer/basic-information/", role: "trainer", record: {}, today: todayISO() });
  });
  app.post("/fitness-center/trainer/basic-information/", requireAuth, (req, res) => saveUser(app, req, res, { role: "trainer" }));

  app.get("/fitness-center/account/basic-information/", requireAuth, (req, res) => {
    res.render("pages/user-form.ejs", { title: "Add Staff Account", action: "/fitness-center/account/basic-information/", role: "staff", record: {}, today: todayISO() });
  });
  app.post("/fitness-center/account/basic-information/", requireAuth, (req, res) => saveUser(app, req, res, { role: "staff" }));

  app.get("/merchant/fitness-centers/trainers/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT u.*, (SELECT COUNT(*) FROM clients c WHERE c.assigned_trainer_id=u.id) AS clients,
        (SELECT COUNT(*) FROM class_sessions cs WHERE cs.trainer_id=u.id AND cs.date >= ?) AS upcoming_classes
       FROM users u WHERE u.branch_id=? AND u.role='trainer' ORDER BY u.is_active DESC, u.name`
    ).all(todayISO(), req.user.branch_id);
    res.render("pages/users.ejs", { title: "My Trainers", rows, role: "trainer", createPath: "/fitness-center/trainer/basic-information/" });
  });

  app.get("/merchant/fitness-centers/accounts/", requireAuth, (req, res) => {
    const rows = db().prepare("SELECT * FROM users WHERE branch_id=? ORDER BY is_active DESC, role, name").all(req.user.branch_id);
    res.render("pages/users.ejs", { title: "Staff List", rows, role: "staff", createPath: "/fitness-center/account/basic-information/" });
  });

  app.get("/fitness-center/:kind/:id/edit/", requireAuth, (req, res, next) => {
    if (!["trainer", "account"].includes(req.params.kind)) return next();
    const role = req.params.kind === "trainer" ? "trainer" : "staff";
    const record = db().prepare("SELECT * FROM users WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Staff not found", message: "That staff member does not exist." });
    res.render("pages/user-form.ejs", { title: `Edit ${record.name}`, action: `/fitness-center/${req.params.kind}/${record.id}/edit/`, role, record, today: todayISO() });
  });

  app.post("/fitness-center/:kind/:id/edit/", requireAuth, (req, res, next) => {
    if (!["trainer", "account"].includes(req.params.kind)) return next();
    saveUser(app, req, res, { id: Number(req.params.id), role: req.params.kind === "trainer" ? "trainer" : "staff" });
  });

  app.post("/fitness-center/staff/:id/toggle/", requireAuth, (req, res) => {
    if (Number(req.params.id) === req.user.id) return res.redirect(flash("/merchant/fitness-centers/accounts/", "You cannot disable your own account.", "error"));
    db().prepare("UPDATE users SET is_active=1-is_active WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    res.redirect(flash("/merchant/fitness-centers/accounts/", "Staff account availability updated."));
  });

  app.get("/merchant/fitness-centers/accounts-access-control/", requireAuth, (req, res) => {
    const rows = db().prepare("SELECT * FROM users WHERE branch_id=? ORDER BY name").all(req.user.branch_id).map((u) => ({
      ...u,
      permissions: JSON.parse(u.permissions_json || "{}")
    }));
    res.render("pages/access-control.ejs", { title: "Staff Access Control", rows, access: ACCESS });
  });

  app.post("/merchant/fitness-centers/accounts-access-control/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.user_ids || []).map(Number).filter(Boolean);
    const permissions = {};
    for (const [key] of ACCESS) permissions[key] = req.body.permissions && [].concat(req.body.permissions).includes(key) ? 1 : 0;
    const update = db().prepare("UPDATE users SET role=?, permissions_json=? WHERE id=? AND branch_id=?");
    for (const id of ids) {
      const role = String(req.body[`role_${id}`] || "staff");
      update.run(["staff", "trainer", "manager", "admin"].includes(role) ? role : "staff", JSON.stringify(permissions), id, req.user.branch_id);
    }
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "user.permissions", entity: "user", details: { ids, permissions } });
    res.redirect(flash("/merchant/fitness-centers/accounts-access-control/", "Access settings saved."));
  });

  app.get("/merchant/fitness-centers/staff-trainer-target/", requireAuth, (req, res) => {
    const period = String(req.query.period || todayISO().slice(0, 7));
    const rows = db().prepare(
      `SELECT u.id, u.name, u.role, t.target_paise, t.achieved_paise
       FROM users u LEFT JOIN targets t ON t.user_id=u.id AND t.period=?
       WHERE u.branch_id=? AND u.is_active=1 ORDER BY u.name`
    ).all(period, req.user.branch_id);
    res.render("pages/targets.ejs", { title: "Staff/Trainer Target", rows, period });
  });

  app.post("/merchant/fitness-centers/staff-trainer-target/", requireAuth, (req, res) => {
    const period = String(req.body.period || todayISO().slice(0, 7));
    const upsert = db().prepare(
      `INSERT INTO targets (user_id, period, target_paise, achieved_paise) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, period) DO UPDATE SET target_paise=excluded.target_paise, achieved_paise=excluded.achieved_paise`
    );
    const ids = [].concat(req.body.user_ids || []).map(Number).filter(Boolean);
    for (const id of ids) upsert.run(id, period, rupeesToPaise(req.body[`target_${id}`]), rupeesToPaise(req.body[`achieved_${id}`]));
    res.redirect(flash(`/merchant/fitness-centers/staff-trainer-target/?period=${period}`, "Targets saved."));
  });

  app.get("/fitness-center/trainer/client-transformations/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT tr.*, c.code, c.first_name, c.last_name, u.name AS trainer_name FROM transformation_records tr
       JOIN clients c ON c.id=tr.client_id LEFT JOIN users u ON u.id=tr.trainer_id WHERE c.branch_id=? ORDER BY tr.created_at DESC`
    ).all(req.user.branch_id);
    res.render("pages/transformations.ejs", { title: "Manage Client Transformations", rows, ...staffLookups(db(), req.user.branch_id) });
  });

  app.post("/fitness-center/trainer/client-transformations/", requireAuth, (req, res) => {
    db().prepare("INSERT INTO transformation_records (client_id, trainer_id, weight_before, weight_after, notes) VALUES (?, ?, ?, ?, ?)").run(
      Number(req.body.client_id), Number(req.body.trainer_id) || null, req.body.weight_before || null, req.body.weight_after || null, req.body.notes || null
    );
    res.redirect(flash("/fitness-center/trainer/client-transformations/", "Transformation saved."));
  });

  app.post("/fitness-center/trainer/client-transformations/:id/delete/", requireAuth, (req, res) => {
    db().prepare("DELETE FROM transformation_records WHERE id=?").run(req.params.id);
    res.redirect(flash("/fitness-center/trainer/client-transformations/", "Transformation removed."));
  });

  app.get("/fitness-center/trainer/leave-requests/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT lr.*, u.name, u.role FROM leave_requests lr JOIN users u ON u.id=lr.user_id WHERE u.branch_id=? ORDER BY lr.from_date DESC`
    ).all(req.user.branch_id);
    res.render("pages/leave-requests.ejs", { title: "Trainer Leave Requests", rows, ...staffLookups(db(), req.user.branch_id), today: todayISO() });
  });

  app.post("/fitness-center/trainer/leave-requests/", requireAuth, (req, res) => {
    if (!req.body.user_id) return res.redirect(flash("/fitness-center/trainer/leave-requests/", "Choose a trainer.", "error"));
    db().prepare("INSERT INTO leave_requests (user_id, from_date, to_date, reason, status) VALUES (?, ?, ?, ?, 'pending')").run(
      Number(req.body.user_id), req.body.from_date, req.body.to_date, req.body.reason || null
    );
    res.redirect(flash("/fitness-center/trainer/leave-requests/", "Leave request recorded."));
  });

  app.post("/fitness-center/trainer/leave-requests/:id/status/", requireAuth, (req, res) => {
    const status = ["approved", "rejected"].includes(req.body.status) ? req.body.status : "pending";
    db().prepare("UPDATE leave_requests SET status=?, decided_by=? WHERE id=?").run(status, req.user.id, req.params.id);
    res.redirect(flash("/fitness-center/trainer/leave-requests/", `Leave request ${status}.`));
  });

  app.get("/fitness-center/staff/payroll-sales/", requireAuth, (req, res) => {
    const month = String(req.query.month || todayISO().slice(0, 7));
    const staff = db().prepare("SELECT id, name, role, salary_paise FROM users WHERE branch_id=? AND is_active=1 ORDER BY name").all(req.user.branch_id);
    const userId = Number(req.query.user) || staff[0]?.id;
    const user = staff.find((u) => u.id === userId) || null;
    const achieved = userId ? db().prepare("SELECT COALESCE(SUM(amount_paise),0) AS n FROM payments WHERE branch_id=? AND created_by=? AND substr(paid_at,1,7)=?").get(req.user.branch_id, userId, month).n : 0;
    const target = userId ? db().prepare("SELECT * FROM targets WHERE user_id=? AND period=?").get(userId, month) : null;
    res.render("pages/payroll-calculator.ejs", { title: "Payroll Calculator", month, staff, user, achieved, target, existing: userId ? db().prepare("SELECT * FROM payroll WHERE user_id=? AND month=?").get(userId, month) : null });
  });

  app.post("/fitness-center/staff/payroll-sales/", requireAuth, (req, res) => {
    const month = String(req.body.month || todayISO().slice(0, 7));
    const userId = Number(req.body.user_id);
    const base = rupeesToPaise(req.body.base) || 0;
    const incentives = rupeesToPaise(req.body.incentives) || 0;
    const deductions = rupeesToPaise(req.body.deductions) || 0;
    const net = Math.max(0, base + incentives - deductions);
    db().prepare(
      `INSERT INTO payroll (user_id, month, base_paise, incentives_paise, deductions_paise, net_paise, status) VALUES (?, ?, ?, ?, ?, ?, 'pending')
       ON CONFLICT(user_id, month) DO UPDATE SET base_paise=excluded.base_paise, incentives_paise=excluded.incentives_paise,
       deductions_paise=excluded.deductions_paise, net_paise=excluded.net_paise`
    ).run(userId, month, base, incentives, deductions, net);
    res.redirect(flash(`/fitness-center/staff/payroll-register/?month=${month}`, "Payroll entry saved."));
  });

  app.get("/fitness-center/staff/payroll-register/", requireAuth, (req, res) => {
    const month = String(req.query.month || todayISO().slice(0, 7));
    const rows = db().prepare(
      `SELECT p.*, u.name, u.role FROM payroll p JOIN users u ON u.id=p.user_id WHERE u.branch_id=? AND p.month=? ORDER BY u.name`
    ).all(req.user.branch_id, month);
    res.render("pages/payroll-register.ejs", { title: "Payroll Register", rows, month });
  });

  app.post("/fitness-center/staff/payroll/:id/paid/", requireAuth, (req, res) => {
    db().prepare("UPDATE payroll SET status='paid', paid_at=? WHERE id=?").run(new Date().toISOString(), req.params.id);
    res.redirect(flash(`/fitness-center/staff/payroll-register/?month=${req.body.month || todayISO().slice(0, 7)}`, "Payroll marked paid."));
  });

  // ---------- expenses and vendors ----------
  app.get("/fitness-centers/vendor-list/", requireAuth, (req, res) => {
    const rows = db().prepare("SELECT v.*, (SELECT COUNT(*) FROM expenses e WHERE e.vendor_id=v.id) AS expenses FROM vendors v WHERE v.branch_id=? ORDER BY v.name").all(req.user.branch_id);
    res.render("pages/vendors.ejs", { title: "Vendor List", rows });
  });
  app.post("/fitness-centers/vendor-list/", requireAuth, (req, res) => {
    if (!String(req.body.name || "").trim()) return res.redirect(flash("/fitness-centers/vendor-list/", "Vendor name is required.", "error"));
    db().prepare("INSERT INTO vendors (branch_id, name, phone, email, address, gst_no) VALUES (?, ?, ?, ?, ?, ?)").run(req.user.branch_id, req.body.name.trim(), req.body.phone || null, req.body.email || null, req.body.address || null, req.body.gst_no || null);
    res.redirect(flash("/fitness-centers/vendor-list/", "Vendor saved."));
  });
  app.post("/fitness-centers/vendor-list/:id/delete/", requireAuth, (req, res) => {
    try {
      db().prepare("DELETE FROM vendors WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
      res.redirect(flash("/fitness-centers/vendor-list/", "Vendor deleted."));
    } catch (error) {
      res.redirect(flash("/fitness-centers/vendor-list/", `Cannot delete vendor: ${error.message}`, "error"));
    }
  });

  app.get("/fitness-centers/expense/", requireAuth, (req, res) => {
    const from = String(req.query.from || addMonths(todayISO(), -1));
    const to = String(req.query.to || todayISO());
    const rows = db().prepare(
      `SELECT e.*, v.name AS vendor_name FROM expenses e LEFT JOIN vendors v ON v.id=e.vendor_id
       WHERE e.branch_id=? AND e.date BETWEEN ? AND ? ORDER BY e.date DESC, e.id DESC`
    ).all(req.user.branch_id, from, to);
    const total = rows.reduce((sum, r) => sum + r.amount_paise, 0);
    res.render("pages/expenses.ejs", { title: "Expense List", rows, total, from, to, vendors: db().prepare("SELECT id, name FROM vendors WHERE branch_id=? ORDER BY name").all(req.user.branch_id), today: todayISO() });
  });

  app.post("/fitness-centers/expense/", requireAuth, (req, res) => {
    const amount = rupeesToPaise(req.body.amount);
    if (!String(req.body.category || "").trim() || amount <= 0) return res.redirect(flash("/fitness-centers/expense/", "Category and a positive amount are required.", "error"));
    db().prepare("INSERT INTO expenses (branch_id, category, vendor_id, amount_paise, date, mode, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      req.user.branch_id, req.body.category.trim(), Number(req.body.vendor_id) || null, amount, req.body.date || todayISO(), req.body.mode || "Cash", req.body.notes || null, req.user.id
    );
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "expense.create", entity: "expense", details: { amount } });
    res.redirect(flash("/fitness-centers/expense/", "Expense recorded."));
  });

  app.post("/fitness-centers/expense/:id/delete/", requireAuth, (req, res) => {
    db().prepare("DELETE FROM expenses WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    res.redirect(flash("/fitness-centers/expense/", "Expense deleted."));
  });
}

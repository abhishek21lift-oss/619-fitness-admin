import { requireAuth } from "../auth.js";
import { mountCrud } from "./_crud.js";
import { audit } from "../lib/audit.js";
import { addDays, todayISO } from "../lib/dates.js";
import { csvResponse, flash } from "./_helpers.js";
import { getSetting } from "../services/dashboard.js";

function putSetting(db, branchId, key, value) {
  db.prepare(
    "INSERT INTO settings (branch_id, key, value) VALUES (?, ?, ?) ON CONFLICT(branch_id, key) DO UPDATE SET value=excluded.value"
  ).run(branchId, key, value);
}

function jsonSetting(db, branchId, key, fallback = {}) {
  try {
    return { ...fallback, ...JSON.parse(getSetting(db, branchId, key, "{}")) };
  } catch {
    return fallback;
  }
}

const FC_SETTINGS = {
  send_message_on_enquiry: 1,
  send_message_on_expiry: 1,
  send_message_on_birthday: 1,
  email_on_bill_generation: 0,
  show_live_traffic: 1,
  allow_diet_plan: 1,
  allow_workout_plan: 1,
  allow_personal_training: 1,
  allow_qr_tab: 1,
  allow_recipes: 1,
  show_batch_info: 1,
  show_appointments: 1,
  allow_freezing: 1,
  has_biometric: 0,
  essl_server: "EPUSH SERVER",
  biometric_serial: "",
  biometric_serial_two: "",
  enable_pt_biometric: 0,
  biometric_email_alert: 0,
  biometric_alert_email: "",
  has_vital: 0,
  vital_device_id: "",
  vital_mqtt_client_id: "",
  vital_display_message: "",
  vital_display_ou_id: "",
  website_url: "",
  web_app_url: "",
  android_app_url: "",
  ios_app_url: "",
  daily_export_email: "",
  class_limiter: 0,
  auto_approve_challenge: 0,
  auto_approve_community: 0,
  dashboard_select: "New UI",
  nav_left_align: 0,
  checkin_search_by: "Mobile Number",
  renew_add_subs: 1,
  only_pt_request_cancel: 0,
  cancel_pt_session_access: "Head Trainer",
  mem_block_days: 0,
  freeze_max_days: 30,
  push_notification_to: ""
};

const FC_BOOL = [
  "send_message_on_enquiry", "send_message_on_expiry", "send_message_on_birthday", "email_on_bill_generation",
  "show_live_traffic", "allow_diet_plan", "allow_workout_plan", "allow_personal_training", "allow_qr_tab",
  "allow_recipes", "show_batch_info", "show_appointments", "allow_freezing", "has_biometric",
  "enable_pt_biometric", "biometric_email_alert", "has_vital", "class_limiter", "auto_approve_challenge",
  "auto_approve_community", "nav_left_align", "renew_add_subs", "only_pt_request_cancel"
];

const FC_TEXT = [
  "essl_server", "biometric_serial", "biometric_serial_two", "biometric_alert_email",
  "vital_device_id", "vital_mqtt_client_id", "vital_display_message", "vital_display_ou_id",
  "website_url", "web_app_url", "android_app_url", "ios_app_url", "daily_export_email",
  "dashboard_select", "checkin_search_by", "cancel_pt_session_access", "push_notification_to"
];

const FC_NUMBER = ["mem_block_days", "freeze_max_days"];

const INVOICE_DEFAULTS = {
  invoice_type: "Automatic",
  start_num: 1,
  width: 6,
  prefill_zero: 1,
  applicable_from: "",
  restart: "Year",
  prefix: "INV-",
  suffix: "",
  receipt_type: "Automatic",
  receipt_start_num: 1,
  receipt_width: 6,
  receipt_prefill_zero: 1,
  receipt_applicable_from: "",
  receipt_restart: "Year",
  receipt_prefix: "RCPT-",
  receipt_suffix: ""
};

const CURRENCIES = [
  { code: "INR", label: "Indian Rupee (₹)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "CHF", label: "Swiss Franc (CHF)" },
  { code: "EUR", label: "Euro (€)" },
  { code: "AED", label: "UAE Dirham (د.إ)" },
  { code: "SCR", label: "Seychelles Rupee (SCR)" },
  { code: "KWD", label: "Kuwaiti Dinar (KWD)" },
  { code: "MAD", label: "Moroccan Dirham (MAD)" },
  { code: "OMR", label: "Omani Rial (OMR)" },
  { code: "QAR", label: "Qatari Riyal (QAR)" },
  { code: "PKR", label: "Pakistani Rupee (PKR)" }
];

const DLT_DEFAULTS = {
  operator: "VIL POWER",
  entity_id: "",
  header_id: "",
  template_id: "",
  vendor_otp_template_id: "",
  vendor_api_key: "",
  customer_app_name: "",
  customer_app_hash: "",
  trainer_app_name: "",
  trainer_app_hash: "",
  otp_length: 6,
  otp_expiry_minutes: 10,
  sender_id: "",
  otp_message: "Your verification code is {{otp}}. It expires in {{minutes}} minutes.",
  whatsapp_otp: 0,
  firebase_otp: 0,
  truecaller: 0,
  allow_abroad_otp: 0
};

const DLT_TEXT = [
  "operator", "entity_id", "header_id", "template_id", "vendor_otp_template_id", "vendor_api_key",
  "customer_app_name", "customer_app_hash", "trainer_app_name", "trainer_app_hash", "sender_id", "otp_message"
];

export default function settingsRoutes(app) {
  const db = () => app.locals.db;

  // ---------- My Fitness Centers ----------
  const renderBranches = (req, res) => {
    const branches = db().prepare(
      `SELECT b.*,
        (SELECT COUNT(*) FROM clients c WHERE c.branch_id=b.id AND c.status!='deleted') AS members,
        (SELECT COUNT(*) FROM subscriptions s WHERE s.branch_id=b.id AND s.status='active') AS active_subs
      FROM branches b ORDER BY b.name`
    ).all();
    res.render("pages/branches.ejs", { title: "My Fitness Centers", branches });
  };

  app.get("/merchant/fitness-centers/", requireAuth, renderBranches);
  app.get("/merchant/fitness-centers/new/", requireAuth, (req, res) => {
    res.render("pages/branch-form.ejs", { title: "Add Fitness Center", record: {}, isEdit: false, action: "/merchant/fitness-centers/new/" });
  });
  app.post("/merchant/fitness-centers/new/", requireAuth, (req, res) => {
    const name = String(req.body.name || "").trim();
    const code = String(req.body.code || "").trim().toUpperCase();
    if (!name || !code) return res.redirect(flash("/merchant/fitness-centers/new/", "Name and code are required.", "error"));
    try {
      db().prepare(
        `INSERT INTO branches (name, code, address1, address2, city, state, pincode, phone, email, currency, timezone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(name, code, req.body.address1 || null, req.body.address2 || null, req.body.city || null, req.body.state || null,
        req.body.pincode || null, req.body.phone || null, req.body.email || null,
        req.body.currency || "INR", req.body.timezone || "Asia/Kolkata");
      audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "branch.create", entity: "branch", details: { name, code } });
      res.redirect(flash("/merchant/fitness-centers/", "Fitness center added."));
    } catch (error) {
      res.redirect(flash("/merchant/fitness-centers/new/", error.message, "error"));
    }
  });
  app.get("/merchant/fitness-centers/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM branches WHERE id=?").get(req.params.id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Not found", message: "Fitness center not found." });
    res.render("pages/branch-form.ejs", { title: "Edit Fitness Center", record, isEdit: true, action: `/merchant/fitness-centers/${record.id}/edit/` });
  });
  app.post("/merchant/fitness-centers/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM branches WHERE id=?").get(req.params.id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Not found", message: "Fitness center not found." });
    const name = String(req.body.name || "").trim();
    const code = String(req.body.code || "").trim().toUpperCase();
    if (!name || !code) return res.redirect(flash(`/merchant/fitness-centers/${record.id}/edit/`, "Name and code are required.", "error"));
    try {
      db().prepare(
        `UPDATE branches SET name=?, code=?, address1=?, address2=?, city=?, state=?, pincode=?, phone=?, email=?,
         currency=?, timezone=? WHERE id=?`
      ).run(name, code, req.body.address1 || null, req.body.address2 || null, req.body.city || null, req.body.state || null,
        req.body.pincode || null, req.body.phone || null, req.body.email || null,
        req.body.currency || "INR", req.body.timezone || "Asia/Kolkata", record.id);
      audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "branch.update", entity: "branch", entityId: record.id, details: { name } });
      res.redirect(flash("/merchant/fitness-centers/", "Fitness center updated."));
    } catch (error) {
      res.redirect(flash(`/merchant/fitness-centers/${record.id}/edit/`, error.message, "error"));
    }
  });

  // ---------- Fitness center settings ----------
  app.get("/fitness-center/app/settings/", requireAuth, (req, res) => {
    res.render("pages/fc-settings.ejs", { title: "Fitness Center Settings", settings: jsonSetting(db(), req.user.branch_id, "fc_settings", FC_SETTINGS) });
  });
  app.post("/fitness-center/app/settings/", requireAuth, (req, res) => {
    const current = jsonSetting(db(), req.user.branch_id, "fc_settings", FC_SETTINGS);
    for (const key of FC_BOOL) current[key] = req.body[key] ? 1 : 0;
    for (const key of FC_TEXT) current[key] = String(req.body[key] || "").trim();
    for (const key of FC_NUMBER) current[key] = Math.max(0, Number(req.body[key]) || 0);
    putSetting(db(), req.user.branch_id, "fc_settings", JSON.stringify(current));
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "fc.settings", entity: "settings", details: {} });
    res.redirect(flash("/fitness-center/app/settings/", "Fitness center settings saved."));
  });

  // ---------- Invoice settings ----------
  app.get("/fitness-center/overall/settings/", requireAuth, (req, res) => {
    res.render("pages/invoice-settings.ejs", { title: "Fitness Center Invoice Settings", settings: jsonSetting(db(), req.user.branch_id, "invoice_settings", INVOICE_DEFAULTS) });
  });
  app.post("/fitness-center/overall/settings/", requireAuth, (req, res) => {
    const current = jsonSetting(db(), req.user.branch_id, "invoice_settings", INVOICE_DEFAULTS);
    current.invoice_type = req.body.invoice_type === "Manual" ? "Manual" : "Automatic";
    current.receipt_type = req.body.receipt_type === "Manual" ? "Manual" : "Automatic";
    current.start_num = Math.max(1, Number(req.body.start_num) || 1);
    current.receipt_start_num = Math.max(1, Number(req.body.receipt_start_num) || 1);
    current.width = Math.max(1, Number(req.body.width) || 6);
    current.receipt_width = Math.max(1, Number(req.body.receipt_width) || 6);
    current.prefill_zero = req.body.prefill_zero ? 1 : 0;
    current.receipt_prefill_zero = req.body.receipt_prefill_zero ? 1 : 0;
    current.applicable_from = String(req.body.applicable_from || "").trim();
    current.receipt_applicable_from = String(req.body.receipt_applicable_from || "").trim();
    current.restart = req.body.restart === "Month" ? "Month" : "Year";
    current.receipt_restart = req.body.receipt_restart === "Month" ? "Month" : "Year";
    current.prefix = String(req.body.prefix || "");
    current.suffix = String(req.body.suffix || "");
    current.receipt_prefix = String(req.body.receipt_prefix || "");
    current.receipt_suffix = String(req.body.receipt_suffix || "");
    putSetting(db(), req.user.branch_id, "invoice_settings", JSON.stringify(current));
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "invoice.settings", entity: "settings", details: {} });
    res.redirect(flash("/fitness-center/overall/settings/", "Invoice and receipt settings saved. Existing numbers are unchanged."));
  });

  // ---------- Biometric manager ----------
  app.get("/fitness-centers/biometric-manager/", requireAuth, (req, res) => {
    res.render("pages/biometric.ejs", { title: "Fitness Center Biometric Manager", settings: jsonSetting(db(), req.user.branch_id, "fc_settings", FC_SETTINGS) });
  });
  app.post("/fitness-centers/biometric-manager/", requireAuth, (req, res) => {
    const current = jsonSetting(db(), req.user.branch_id, "fc_settings", FC_SETTINGS);
    for (const key of ["has_biometric", "enable_pt_biometric", "biometric_email_alert", "has_vital"]) current[key] = req.body[key] ? 1 : 0;
    for (const key of ["essl_server", "biometric_serial", "biometric_serial_two", "biometric_alert_email", "vital_device_id", "vital_mqtt_client_id", "vital_display_message", "vital_display_ou_id"]) {
      current[key] = String(req.body[key] || "").trim();
    }
    putSetting(db(), req.user.branch_id, "fc_settings", JSON.stringify(current));
    res.redirect(flash("/fitness-centers/biometric-manager/", "Biometric settings saved locally. No device connection is attempted."));
  });

  const BIOMETRIC_EX_DEFAULTS = {
    block_expired: 1, checkout_mode: "Alternate", block_balance: 0, block_freeze: 1,
    record_checkout: 1, stop_staff_duplicate: 1, stop_trainer_duplicate: 1,
    personal_training_filter: 0, checkout_time: 15, alert_email: ""
  };

  app.get("/fitness-centers/extended-biometric-manager/", requireAuth, (req, res) => {
    const settings = jsonSetting(db(), req.user.branch_id, "biometric_extended", BIOMETRIC_EX_DEFAULTS);
    const devices = db().prepare("SELECT * FROM biometric_devices WHERE branch_id=? ORDER BY id DESC").all(req.user.branch_id);
    res.render("pages/biometric-extended.ejs", { title: "Extended Biometric Manager", settings, devices });
  });
  app.post("/fitness-centers/extended-biometric-manager/", requireAuth, (req, res) => {
    if (req.body.action === "add_device") {
      const name = String(req.body.device_name || "").trim();
      if (!name) return res.redirect(flash("/fitness-centers/extended-biometric-manager/", "Device name is required.", "error"));
      db().prepare("INSERT INTO biometric_devices (branch_id, name, serial_number, device_type, server) VALUES (?, ?, ?, ?, ?)").run(
        req.user.branch_id, name, String(req.body.device_serial || "").trim() || null,
        String(req.body.device_type || "Attendance"), String(req.body.device_server || "ESSL")
      );
      return res.redirect(flash("/fitness-centers/extended-biometric-manager/", "Device saved. It is not connected to this app."));
    }
    if (req.body.action === "remove_device") {
      db().prepare("DELETE FROM biometric_devices WHERE id=? AND branch_id=?").run(Number(req.body.device_id) || 0, req.user.branch_id);
      return res.redirect(flash("/fitness-centers/extended-biometric-manager/", "Device removed from the local list."));
    }
    const current = jsonSetting(db(), req.user.branch_id, "biometric_extended", BIOMETRIC_EX_DEFAULTS);
    for (const key of ["block_expired", "block_balance", "block_freeze", "record_checkout", "stop_staff_duplicate", "stop_trainer_duplicate", "personal_training_filter"]) {
      current[key] = req.body[key] ? 1 : 0;
    }
    current.checkout_mode = req.body.checkout_mode === "Direct" ? "Direct" : "Alternate";
    current.checkout_time = Math.max(0, Number(req.body.checkout_time) || 0);
    current.alert_email = String(req.body.alert_email || "").trim();
    putSetting(db(), req.user.branch_id, "biometric_extended", JSON.stringify(current));
    res.redirect(flash("/fitness-centers/extended-biometric-manager/", "Extended biometric settings saved locally."));
  });

  // ---------- DLT OTP manager ----------
  app.get("/fitness-centers/dlt-otp-manager/", requireAuth, (req, res) => {
    res.render("pages/dlt-otp.ejs", { title: "Fitness Center DLT OTP Manager", settings: jsonSetting(db(), req.user.branch_id, "dlt_otp", DLT_DEFAULTS) });
  });
  app.post("/fitness-centers/dlt-otp-manager/", requireAuth, (req, res) => {
    const current = jsonSetting(db(), req.user.branch_id, "dlt_otp", DLT_DEFAULTS);
    for (const key of DLT_TEXT) current[key] = String(req.body[key] || "").trim();
    current.otp_length = Math.min(8, Math.max(4, Number(req.body.otp_length) || 6));
    current.otp_expiry_minutes = Math.min(60, Math.max(1, Number(req.body.otp_expiry_minutes) || 10));
    for (const key of ["whatsapp_otp", "firebase_otp", "truecaller", "allow_abroad_otp"]) current[key] = req.body[key] ? 1 : 0;
    putSetting(db(), req.user.branch_id, "dlt_otp", JSON.stringify(current));
    res.redirect(flash("/fitness-centers/dlt-otp-manager/", "DLT OTP settings saved locally. No OTP provider is connected."));
  });

  // ---------- Fitness center email manager ----------
  app.get("/fitness-centers/email-manager/", requireAuth, (req, res) => {
    const settings = jsonSetting(db(), req.user.branch_id, "email_settings", {
      hostname: "", port: 587, security: "TLS (587)", username: "", sender_name: "", sender_email: ""
    });
    const rows = db().prepare("SELECT * FROM messages WHERE branch_id=? AND channel='email' ORDER BY id DESC LIMIT 50").all(req.user.branch_id);
    res.render("pages/email-manager.ejs", {
      title: "Fitness Center Email Manager",
      settings,
      rows,
      actionPath: "/fitness-centers/email-manager/",
      backPath: "/fitness-center/app/settings/"
    });
  });
  app.post("/fitness-centers/email-manager/", requireAuth, (req, res) => {
    if (req.body.action === "test") {
      const to = String(req.body.test_email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.redirect(flash("/fitness-centers/email-manager/", "Enter a valid test email address.", "error"));
      db().prepare("INSERT INTO messages (branch_id, channel, recipient, subject, body, status, provider, related_type, created_by) VALUES (?, 'email', ?, 'Test email', ?, 'queued', 'local-outbox', 'test', ?)").run(
        req.user.branch_id, to, "This is a local test message. Configure an SMTP provider to deliver it.", req.user.id
      );
      return res.redirect(flash("/fitness-centers/email-manager/", "Test email queued locally. No SMTP provider is connected."));
    }
    putSetting(db(), req.user.branch_id, "email_settings", JSON.stringify({
      hostname: String(req.body.hostname || "").trim(),
      port: Number(req.body.port) || 587,
      security: ["SSL (465)", "TLS (587)"].includes(req.body.security) ? req.body.security : "TLS (587)",
      username: String(req.body.username || "").trim(),
      sender_name: String(req.body.sender_name || "").trim(),
      sender_email: String(req.body.sender_email || "").trim()
    }));
    res.redirect(flash("/fitness-centers/email-manager/", "Email settings saved locally."));
  });

  // ---------- Currency ----------
  app.get("/fitness-centers/change-currency/", requireAuth, (req, res) => {
    const branch = db().prepare("SELECT currency FROM branches WHERE id=?").get(req.user.branch_id);
    res.render("pages/currency.ejs", {
      title: "Currency Setting",
      current: branch?.currency || "INR",
      tax: getSetting(db(), req.user.branch_id, "tax_percent", "0"),
      currencies: CURRENCIES
    });
  });
  app.post("/fitness-centers/change-currency/", requireAuth, (req, res) => {
    const code = String(req.body.currency || "INR");
    if (!CURRENCIES.some((currency) => currency.code === code)) {
      return res.redirect(flash("/fitness-centers/change-currency/", "Choose a supported currency.", "error"));
    }
    db().prepare("UPDATE branches SET currency=? WHERE id=?").run(code, req.user.branch_id);
    putSetting(db(), req.user.branch_id, "tax_percent", String(Math.max(0, Number(req.body.tax) || 0)));
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "currency.update", entity: "branch", entityId: req.user.branch_id, details: { code } });
    res.redirect(flash("/fitness-centers/change-currency/", "Currency preference saved. Monetary values are still stored in paise and displayed in INR by this build."));
  });

  // ---------- Content registers ----------
  mountCrud(app, {
    listPath: "/fitness-centers/events/",
    createPath: "/fitness-centers/events/new/",
    editBase: "/fitness-centers/events",
    table: "events",
    title: "Fitness Center Holiday",
    singular: "Event",
    description: "Gym holidays, public holidays and member wishes.",
    searchColumns: ["title", "description"],
    columns: [
      { key: "event_date", label: "Date", type: "date" },
      { key: "title", label: "Event title" },
      { key: "type", label: "Type", type: "badge" },
      { key: "wish_text", label: "Wish" },
      { key: "active", label: "Active", type: "boolean" }
    ],
    fields: [
      { name: "title", label: "Event title", required: true },
      { name: "event_date", label: "Event date", type: "date", required: true },
      { name: "type", label: "Type", type: "select", options: ["Gym Holiday", "Public Holiday", "Government Holiday", "Member Wish"] },
      { name: "wish_text", label: "Wish text", placeholder: "Shown to members when this is a wish" },
      { name: "description", label: "Description", type: "textarea" },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Show in the member app" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-centers/notices/",
    createPath: "/fitness-centers/notices/new/",
    editBase: "/fitness-centers/notices",
    table: "notices",
    title: "Notices",
    singular: "Notice",
    description: "Short notices shown to members and trainers.",
    searchColumns: ["title", "description"],
    columns: [
      { key: "title", label: "Notice title" },
      { key: "audience", label: "Audience" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "title", label: "Notice title", required: true },
      { name: "description", label: "Notice description", type: "textarea" },
      { name: "audience", label: "Audience", type: "select", options: ["Customer", "Trainer", "All"] },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Visible to the selected audience" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-centers/rules/",
    createPath: "/fitness-centers/rules/new/",
    editBase: "/fitness-centers/rules",
    table: "rules",
    title: "Rules",
    singular: "Rule",
    description: "Fitness center rules shown in the app.",
    searchColumns: ["title", "description"],
    columns: [
      { key: "title", label: "Rule title" },
      { key: "description", label: "Description" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "title", label: "Rule title", required: true },
      { name: "description", label: "Rule description", type: "textarea" },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Visible to members" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-center/equipment/list/",
    createPath: "/fitness-center/equipment/new/",
    editBase: "/fitness-center/equipment",
    table: "equipment",
    title: "Equipment List",
    singular: "Equipment",
    description: "Track gym equipment, serial numbers and working condition.",
    searchColumns: ["name", "serial_number", "status"],
    columns: [
      { key: "name", label: "Equipment name" },
      { key: "serial_number", label: "Serial number" },
      { key: "purchase_date", label: "Purchase date", type: "date" },
      { key: "status", label: "Status", type: "badge" }
    ],
    fields: [
      { name: "name", label: "Equipment name", required: true },
      { name: "serial_number", label: "Serial number" },
      { name: "purchase_date", label: "Purchase date", type: "date" },
      { name: "status", label: "Status", type: "select", options: ["Working", "Faulty", "Inactive"] }
    ]
  });

  // ---------- Feedback ----------
  const feedbackCsv = (columns, rows, res) => csvResponse(res, "feedback", columns, rows);
  app.get("/fitness-centers/feedback/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -89));
    const to = String(req.query.to || today);
    const rows = db().prepare(
      `SELECT f.*, c.code AS client_code, c.first_name, c.last_name, c.phone, c.email
       FROM feedback f LEFT JOIN clients c ON c.id=f.client_id
       WHERE f.branch_id=? AND substr(f.created_at,1,10) BETWEEN ? AND ?
       ORDER BY f.created_at DESC LIMIT 500`
    ).all(req.user.branch_id, from, to);
    const summary = {
      count: rows.length,
      average: rows.length ? (rows.reduce((n, r) => n + (r.rating || 0), 0) / rows.length).toFixed(1) : "—"
    };
    if (String(req.query.format || "") === "csv") {
      return feedbackCsv([
        { key: "id", label: "Feedback No." },
        { key: "client_name", label: "Customer", value: (r) => [r.first_name, r.last_name].filter(Boolean).join(" ") },
        { key: "created_at", label: "Date & Time" },
        { key: "email", label: "Customer Email" },
        { key: "rating", label: "Rating" },
        { key: "body", label: "Feedback" }
      ], rows, res);
    }
    res.render("pages/feedback.ejs", { title: "Feedback", rows, from, to, summary });
  });
}

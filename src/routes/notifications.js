import { requireAuth } from "../auth.js";
import { addDays, todayISO } from "../lib/dates.js";
import { rupeesToPaise } from "../lib/money.js";
import { getSetting } from "../services/dashboard.js";
import { audit } from "../lib/audit.js";
import { flash } from "./_helpers.js";

const WHATSAPP_TRIGGERS = [
  ["birthday", "Birthday"],
  ["balance_due", "Balance due"],
  ["on_expiry", "On expiry"],
  ["before_expiry", "Before expiry"],
  ["after_expiry", "After expiry"],
  ["irregular", "Irregular members"],
  ["event", "Event / announcement"],
  ["welcome", "Welcome message"]
];

const SALUTATIONS = ["First name", "Full name", "Dear member", "Sir / Madam"];

function put(db, branchId, key, value) {
  db.prepare(
    "INSERT INTO settings (branch_id, key, value) VALUES (?, ?, ?) ON CONFLICT(branch_id, key) DO UPDATE SET value=excluded.value"
  ).run(branchId, key, value);
}

function readJson(db, branchId, key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(getSetting(db, branchId, key, "{}")) };
  } catch {
    return fallback;
  }
}

function recipientQuery(group, serviceId) {
  const where = ["c.branch_id=?", "c.status!='deleted'"];
  const params = [];
  if (group === "male_enquiries" || group === "female_enquiries") {
    where.push("c.status='enquiry'", "c.gender=?");
    params.push(group.startsWith("male") ? "Male" : "Female");
  } else if (group === "male_members" || group === "female_members") {
    where.push("c.status='active'", "c.gender=?");
    params.push(group.startsWith("male") ? "Male" : "Female");
  } else if (group === "expired") {
    where.push("c.status IN ('expired','inactive')");
  } else if (group === "all_members") {
    where.push("c.status='active'");
  } else {
    where.push("c.status='enquiry'");
  }
  if (serviceId) {
    where.push("EXISTS (SELECT 1 FROM subscriptions s JOIN membership_plans pl ON pl.id=s.plan_id WHERE s.client_id=c.id AND s.status='active' AND pl.categories_json LIKE ?)");
    params.push(`%${serviceId}%`);
  }
  return { where, params };
}

function queueNotifications(db, branchId, { group, serviceId, title, body, userId, channel = "notification" }) {
  const { where, params } = recipientQuery(group, serviceId);
  const recipients = db.prepare(`SELECT id, first_name, phone, email FROM clients c WHERE ${where.join(" AND ")}`).all(branchId, ...params);
  const insert = db.prepare(
    `INSERT INTO messages (branch_id, channel, client_id, recipient, subject, body, status, provider, related_type, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'queued', 'local-outbox', 'notification', ?)`
  );
  for (const client of recipients) {
    const personal = String(body || "").replace(/\{\{\s*name\s*\}\}/gi, client.first_name || "member");
    insert.run(branchId, channel, client.id, channel === "email" ? client.email : client.phone, title, personal, userId);
  }
  return recipients.length;
}

export default function notificationRoutes(app) {
  const db = () => app.locals.db;

  // ---------- in-app notifications ----------
  app.get("/send-notification/", requireAuth, (req, res) => {
    const services = db().prepare("SELECT id, name FROM services WHERE active=1 ORDER BY name").all();
    const recent = db().prepare(
      "SELECT * FROM messages WHERE branch_id=? AND channel='notification' ORDER BY id DESC LIMIT 20"
    ).all(req.user.branch_id);
    res.render("pages/notification-form.ejs", { title: "Send Notification", services, recent });
  });

  app.post("/send-notification/", requireAuth, (req, res) => {
    const group = String(req.body.group || "all_enquiries");
    const title = String(req.body.title || "").trim();
    const body = String(req.body.body || "").trim();
    if (!title || !body) return res.redirect(flash("/send-notification/", "Message title and body are required.", "error"));
    const count = queueNotifications(db(), req.user.branch_id, {
      group, serviceId: Number(req.body.service_id) || null, title, body, userId: req.user.id
    });
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "notification.queue", entity: "message", details: { group, count } });
    res.redirect(flash("/send-notification/", `${count} notification${count === 1 ? "" : "s"} queued in the local outbox.`));
  });

  // ---------- WhatsApp ----------
  app.get("/improvised-unofficial-whatsapp/", requireAuth, (req, res) => {
    const phone = getSetting(db(), req.user.branch_id, "whatsapp_number", "");
    const settings = readJson(db(), req.user.branch_id, "whatsapp_settings", {});
    const linkedAt = getSetting(db(), req.user.branch_id, "whatsapp_linked_at", "");
    const testMessages = db().prepare(
      "SELECT * FROM messages WHERE branch_id=? AND channel='whatsapp' ORDER BY id DESC LIMIT 10"
    ).all(req.user.branch_id);
    res.render("pages/whatsapp.ejs", { title: "Unofficial WhatsApp Services", phone, linkedAt, settings, testMessages, triggers: WHATSAPP_TRIGGERS });
  });

  app.post("/improvised-unofficial-whatsapp/", requireAuth, (req, res) => {
    if (req.body.action === "logout") {
      put(db(), req.user.branch_id, "whatsapp_linked_at", "");
      return res.redirect(flash("/improvised-unofficial-whatsapp/", "Local WhatsApp link cleared. No external session existed."));
    }
    if (req.body.action === "number") {
      const phone = String(req.body.phone || "").replace(/[^\d+]/g, "");
      if (phone.replace(/\D/g, "").length < 10) return res.redirect(flash("/improvised-unofficial-whatsapp/", "Enter a valid mobile number.", "error"));
      put(db(), req.user.branch_id, "whatsapp_number", phone);
      return res.redirect(flash("/improvised-unofficial-whatsapp/", "WhatsApp contact number saved."));
    }
    const country = String(req.body.country_code || "+91").replace(/[^\d+]/g, "");
    const mobile = String(req.body.mobile || "").replace(/[^\d]/g, "");
    const body = String(req.body.body || "").trim();
    if (mobile.length < 10 || !body) return res.redirect(flash("/improvised-unofficial-whatsapp/", "Enter a mobile number and a message.", "error"));
    db().prepare(
      "INSERT INTO messages (branch_id, channel, recipient, subject, body, status, provider, related_type, created_by) VALUES (?, 'whatsapp', ?, 'Test message', ?, 'queued', 'local-outbox', 'test', ?)"
    ).run(req.user.branch_id, `${country}${mobile}`, body, req.user.id);
    res.redirect(flash("/improvised-unofficial-whatsapp/", "Test message queued locally. Connect a WhatsApp provider to deliver it."));
  });

  app.get("/improvised-unofficial-whatsapp-settings/", requireAuth, (req, res) => {
    const settings = readJson(db(), req.user.branch_id, "whatsapp_settings", {
      birthday: 1, balance_due: 1, on_expiry: 1, before_expiry: 1, after_expiry: 1, irregular: 1, event: 0, welcome: 1,
      salutation: "First name",
      birthday_template: "Happy birthday {{name}}! Wishing you a strong and healthy year ahead.",
      irregular_template: "Hi {{name}}, we have missed you at the gym. Come back and keep your streak going!",
      enquiry_template: "Hi {{name}}, thanks for your interest. Our team will help you choose the right membership.",
      bill_template: "Hi {{name}}, your bill has been created. Thank you for choosing us.",
      suffix_bill: "Please contact the front desk for any billing questions.",
      suffix_before_expiry: "Your membership is expiring soon. Renew at the front desk.",
      suffix_after_expiry: "Your membership has expired. We would love to welcome you back.",
      suffix_on_expiry: "This is a reminder that your membership expires today.",
      suffix_balance_due: "A balance is due on your membership.",
      suffix_paid: "Your payment has been received. Thank you!"
    });
    res.render("pages/whatsapp-settings.ejs", { title: "WhatsApp Settings", settings, triggers: WHATSAPP_TRIGGERS, salutations: SALUTATIONS });
  });

  app.post("/improvised-unofficial-whatsapp-settings/", requireAuth, (req, res) => {
    const settings = {};
    for (const [key] of WHATSAPP_TRIGGERS) settings[key] = req.body[key] ? 1 : 0;
    settings.salutation = SALUTATIONS.includes(req.body.salutation) ? req.body.salutation : "First name";
    for (const key of ["birthday_template", "irregular_template", "enquiry_template", "bill_template", "suffix_bill", "suffix_before_expiry", "suffix_after_expiry", "suffix_on_expiry", "suffix_balance_due", "suffix_paid"]) {
      settings[key] = String(req.body[key] || "");
    }
    put(db(), req.user.branch_id, "whatsapp_settings", JSON.stringify(settings));
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "whatsapp.settings", entity: "settings", details: {} });
    res.redirect(flash("/improvised-unofficial-whatsapp-settings/", "WhatsApp settings saved. Delivery requires an external provider."));
  });

  app.get("/improvised-unofficial-whatsapp-history/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -6));
    const to = String(req.query.to || today);
    const status = String(req.query.status || "");
    const where = ["branch_id=?", "channel='whatsapp'", "substr(created_at,1,10) BETWEEN ? AND ?"];
    const params = [req.user.branch_id, from, to];
    if (status) { where.push("status=?"); params.push(status); }
    const rows = db().prepare(`SELECT * FROM messages WHERE ${where.join(" AND ")} ORDER BY id DESC LIMIT 500`).all(...params);
    const stat = (clause) => db().prepare(`SELECT COUNT(*) AS n FROM messages WHERE branch_id=? AND channel='whatsapp' AND substr(created_at,1,10) ${clause}`).get(req.user.branch_id).n;
    const stats = {
      today: stat("= date('now')"),
      todaySent: db().prepare("SELECT COUNT(*) AS n FROM messages WHERE branch_id=? AND channel='whatsapp' AND status='sent' AND substr(created_at,1,10)=date('now')").get(req.user.branch_id).n,
      week: stat(">= date('now','-6 day')"),
      weekSent: db().prepare("SELECT COUNT(*) AS n FROM messages WHERE branch_id=? AND channel='whatsapp' AND status='sent' AND substr(created_at,1,10)>=date('now','-6 day')").get(req.user.branch_id).n,
      queued: db().prepare("SELECT COUNT(*) AS n FROM messages WHERE branch_id=? AND channel='whatsapp' AND status='queued'").get(req.user.branch_id).n
    };
    res.render("pages/message-history.ejs", { title: "WhatsApp Message History", rows, stats, from, to, status, channel: "whatsapp" });
  });

  app.post("/improvised-unofficial-whatsapp-history/resend/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.ids || []).map(Number).filter(Boolean);
    if (ids.length) {
      const update = db().prepare("UPDATE messages SET status='queued', sent_at=NULL, error=NULL WHERE id=? AND branch_id=? AND channel='whatsapp'");
      for (const id of ids) update.run(id, req.user.branch_id);
    }
    res.redirect(flash("/improvised-unofficial-whatsapp-history/", `${ids.length} message${ids.length === 1 ? "" : "s"} re-queued locally.`));
  });

  // ---------- SMS (DLT activation pages) ----------
  const smsPages = {
    "/sms-balance/": "balance",
    "/dlt-sms-settings/": "settings",
    "/dlt-sms-send-bulk-message/": "bulk",
    "/dlt-sms-message-history/": "history",
    "/dlt-sms-message-bulk-history/": "bulk-history",
    "/dlt-sms-recharge-history/": "recharge-history"
  };

  for (const [path, section] of Object.entries(smsPages)) {
    app.get(path, requireAuth, (req, res) => {
      const activation = readJson(db(), req.user.branch_id, "sms_activation", { entity_id: "", sender_id: "", template_id: "" });
      const credits = db().prepare("SELECT COALESCE(SUM(credits),0) AS n FROM sms_recharges WHERE branch_id=?").get(req.user.branch_id).n;
      const used = db().prepare("SELECT COUNT(*) AS n FROM messages WHERE branch_id=? AND channel='sms'").get(req.user.branch_id).n;
      const recharges = db().prepare("SELECT * FROM sms_recharges WHERE branch_id=? ORDER BY id DESC LIMIT 50").all(req.user.branch_id);
      const smsRows = db().prepare("SELECT * FROM messages WHERE branch_id=? AND channel='sms' ORDER BY id DESC LIMIT 200").all(req.user.branch_id);
      const services = db().prepare("SELECT id, name FROM services WHERE active=1 ORDER BY name").all();
      res.render("pages/sms-service.ejs", {
        title: section === "settings" ? "SMS Settings" : section === "bulk" ? "Send Bulk Messages" : section === "history" ? "Transactional SMS History" : section === "bulk-history" ? "Bulk Campaigns History" : section === "recharge-history" ? "Recharge History" : "Balance & Recharge",
        section,
        activation,
        credits,
        used,
        balance: credits - used,
        recharges,
        rows: section === "bulk-history" ? smsRows.filter((r) => r.related_type === "campaign") : smsRows,
        services
      });
    });
  }

  app.post("/dlt-sms-settings/", requireAuth, (req, res) => {
    put(db(), req.user.branch_id, "sms_activation", JSON.stringify({
      entity_id: String(req.body.entity_id || "").trim(),
      sender_id: String(req.body.sender_id || "").trim(),
      template_id: String(req.body.template_id || "").trim()
    }));
    res.redirect(flash("/dlt-sms-settings/", "SMS activation details saved locally. No DLT provider is connected."));
  });

  app.post("/dlt-sms-recharge-history/", requireAuth, (req, res) => {
    const credits = Math.max(0, Number(req.body.credits) || 0);
    if (!credits) return res.redirect(flash("/dlt-sms-recharge-history/", "Enter the number of SMS credits.", "error"));
    db().prepare("INSERT INTO sms_recharges (branch_id, credits, amount_paise, reference, created_by) VALUES (?, ?, ?, ?, ?)").run(
      req.user.branch_id, credits, rupeesToPaise(req.body.amount), req.body.reference || null, req.user.id
    );
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "sms.recharge", entity: "sms_recharge", details: { credits } });
    res.redirect(flash("/dlt-sms-recharge-history/", `${credits} SMS credits recorded locally.`));
  });

  app.post("/dlt-sms-send-bulk-message/", requireAuth, (req, res) => {
    const body = String(req.body.body || "").trim();
    if (!body) return res.redirect(flash("/dlt-sms-send-bulk-message/", "Write a message before sending.", "error"));
    const count = queueNotifications(db(), req.user.branch_id, {
      group: String(req.body.group || "all_members"),
      serviceId: Number(req.body.service_id) || null,
      title: "Bulk campaign",
      body,
      userId: req.user.id,
      channel: "sms"
    });
    db().prepare("UPDATE messages SET related_type='campaign' WHERE branch_id=? AND channel='sms' AND status='queued' AND related_type='notification'").run(req.user.branch_id);
    res.redirect(flash("/dlt-sms-message-bulk-history/", `${count} SMS queued in the local outbox.`));
  });

  // ---------- Email ----------
  const emailSettings = (branchId) => readJson(db(), branchId, "email_settings", {
    hostname: "", port: 587, security: "TLS (587)", username: "", sender_name: "", sender_email: ""
  });

  app.get("/merchant/fitness-center/customers/customer-message-listing/", requireAuth, (req, res) => {
    const rows = db().prepare("SELECT * FROM messages WHERE branch_id=? AND channel='email' ORDER BY id DESC LIMIT 100").all(req.user.branch_id);
    res.render("pages/email-manager.ejs", { title: "Email Manager", settings: emailSettings(req.user.branch_id), rows });
  });

  app.post("/merchant/fitness-center/customers/customer-message-listing/", requireAuth, (req, res) => {
    if (req.body.action === "test") {
      const to = String(req.body.test_email || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.redirect(flash("/merchant/fitness-center/customers/customer-message-listing/", "Enter a valid test email address.", "error"));
      db().prepare("INSERT INTO messages (branch_id, channel, recipient, subject, body, status, provider, related_type, created_by) VALUES (?, 'email', ?, 'Test email', ?, 'queued', 'local-outbox', 'test', ?)").run(
        req.user.branch_id, to, "This is a local test message. Configure an SMTP provider to deliver it.", req.user.id
      );
      return res.redirect(flash("/merchant/fitness-center/customers/customer-message-listing/", "Test email queued locally. No SMTP provider is connected."));
    }
    put(db(), req.user.branch_id, "email_settings", JSON.stringify({
      hostname: String(req.body.hostname || "").trim(),
      port: Number(req.body.port) || 587,
      security: ["SSL (465)", "TLS (587)"].includes(req.body.security) ? req.body.security : "TLS (587)",
      username: String(req.body.username || "").trim(),
      sender_name: String(req.body.sender_name || "").trim(),
      sender_email: String(req.body.sender_email || "").trim()
    }));
    res.redirect(flash("/merchant/fitness-center/customers/customer-message-listing/", "Email settings saved locally. Sending still requires an SMTP provider."));
  });
}

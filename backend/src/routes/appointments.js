import { requireAuth } from "../auth.js";
import { addDays, todayISO } from "../lib/dates.js";
import { flash } from "./_helpers.js";
import { audit } from "../lib/audit.js";

const STATUSES = ["open", "no_action", "attended", "no_show", "cancelled", "confirmed", "wait_list", "other"];
const PURPOSES = ["Meeting", "Class", "Diet Consultation", "PT Session", "Live Video Session", "Telephonic appointment", "Therapy", "Wellness Profile"];

function appointmentLookups(db, branchId) {
  return {
    staff: db.prepare("SELECT id, name FROM users WHERE branch_id=? AND is_active=1 ORDER BY name").all(branchId),
    clients: db.prepare("SELECT id, code, first_name, last_name, phone FROM clients WHERE branch_id=? AND status!='deleted' ORDER BY first_name LIMIT 1000").all(branchId)
  };
}

function listAppointments(db, branchId, { from, to, status, purpose, staffId }) {
  const where = ["a.branch_id=?", "a.date BETWEEN ? AND ?"];
  const params = [branchId, from, to];
  if (status) { where.push("a.status=?"); params.push(status); }
  if (purpose) { where.push("a.purpose=?"); params.push(purpose); }
  if (staffId) { where.push("a.handled_by=?"); params.push(staffId); }
  return db.prepare(
    `SELECT a.*, c.code AS client_code, c.first_name, c.last_name, c.phone, u.name AS staff_name
     FROM appointments a LEFT JOIN clients c ON c.id=a.client_id LEFT JOIN users u ON u.id=a.handled_by
     WHERE ${where.join(" AND ")} ORDER BY a.date, a.start_time`
  ).all(...params);
}

export default function appointmentRoutes(app) {
  const db = () => app.locals.db;

  app.get("/book-appoinment/", requireAuth, (req, res) => {
    const today = todayISO();
    const month = String(req.query.month || today.slice(0, 7));
    const from = String(req.query.from || `${month}-01`);
    const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
    const to = String(req.query.to || `${month}-${String(lastDay).padStart(2, "0")}`);
    const filters = {
      status: String(req.query.status || ""),
      purpose: String(req.query.purpose || ""),
      staff: String(req.query.staff || "")
    };
    const rows = listAppointments(db(), req.user.branch_id, { from, to, status: filters.status, purpose: filters.purpose, staffId: Number(filters.staff) || 0 });
    const byDay = {};
    for (const row of rows) (byDay[Number(row.date.slice(8, 10))] ||= []).push(row);
    const firstWeekday = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).getDay();
    res.render("pages/appointments.ejs", {
      title: "Schedule Appointments",
      rows, byDay, month, from, to, filters, firstWeekday, lastDay, today,
      statuses: STATUSES, purposes: PURPOSES,
      ...appointmentLookups(db(), req.user.branch_id)
    });
  });

  const save = (req, res, id = null) => {
    const b = req.body;
    const client = db().prepare("SELECT * FROM clients WHERE branch_id=? AND (id=? OR code=?)").get(req.user.branch_id, Number(b.client_id) || 0, String(b.client_code || "").trim());
    if (!client) return res.redirect(flash("/book-appoinment/", "Look up a valid member code before saving.", "error"));
    if (!String(b.purpose || "").trim() || !b.date || !b.start_time || !b.end_time) {
      return res.redirect(flash("/book-appoinment/", "Purpose, date and times are required.", "error"));
    }
    if (b.end_time <= b.start_time) return res.redirect(flash("/book-appoinment/", "End time must be after the start time.", "error"));
    const status = STATUSES.includes(b.status) ? b.status : "open";
    const values = [client.id, b.purpose.trim(), b.comments || null, b.date, b.start_time, b.end_time, Number(b.handled_by) || null, b.room || null, status, b.notify_client ? 1 : 0];
    let appointmentId = id;
    if (id) {
      db().prepare("UPDATE appointments SET client_id=?, purpose=?, comments=?, date=?, start_time=?, end_time=?, handled_by=?, room=?, status=?, notify_client=? WHERE id=? AND branch_id=?").run(...values, id, req.user.branch_id);
    } else {
      appointmentId = Number(db().prepare("INSERT INTO appointments (branch_id, client_id, purpose, comments, date, start_time, end_time, handled_by, room, status, notify_client, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(req.user.branch_id, ...values, req.user.id).lastInsertRowid);
    }
    if (b.notify_client) {
      db().prepare("INSERT INTO messages (branch_id, channel, client_id, recipient, subject, body, status, provider, related_type, related_id, created_by) VALUES (?, 'whatsapp', ?, ?, ?, ?, 'queued', 'local-outbox', 'appointment', ?, ?)").run(
        req.user.branch_id, client.id, client.phone, "Appointment scheduled",
        `Hello ${client.first_name}, your ${b.purpose} appointment is booked for ${b.date} at ${b.start_time}.`, appointmentId, req.user.id
      );
    }
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: id ? "appointment.update" : "appointment.create", entity: "appointment", entityId: appointmentId, details: { clientId: client.id, date: b.date } });
    res.redirect(flash(`/book-appoinment/?month=${b.date.slice(0, 7)}`, "Appointment saved."));
  };

  app.post("/book-appoinment/", requireAuth, (req, res) => save(req, res));
  app.post("/book-appoinment/:id/edit/", requireAuth, (req, res) => save(req, res, Number(req.params.id)));

  app.post("/book-appoinment/:id/status/", requireAuth, (req, res) => {
    const status = STATUSES.includes(req.body.status) ? req.body.status : "open";
    const row = db().prepare("SELECT date FROM appointments WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    db().prepare("UPDATE appointments SET status=? WHERE id=? AND branch_id=?").run(status, req.params.id, req.user.branch_id);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "appointment.status", entity: "appointment", entityId: Number(req.params.id), details: { status } });
    const month = String(req.body.month || row?.date || todayISO()).slice(0, 7);
    res.redirect(flash(`/book-appoinment/?month=${month}`, `Appointment marked ${status.replace(/_/g, " ")}.`));
  });

  app.post("/book-appoinment/:id/delete/", requireAuth, (req, res) => {
    db().prepare("DELETE FROM appointments WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "appointment.delete", entity: "appointment", entityId: Number(req.params.id), details: {} });
    res.redirect(flash("/book-appoinment/", "Appointment deleted."));
  });
}

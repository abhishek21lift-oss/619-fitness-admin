import { requireAuth } from "../auth.js";
import { addDays, todayISO, weekdayName } from "../lib/dates.js";
import { rupeesToPaise } from "../lib/money.js";
import { audit } from "../lib/audit.js";
import { flash, pageParams } from "./_helpers.js";
import { checkIn } from "../services/attendance.js";

function lookups(db, branchId) {
  return {
    trainers: db.prepare("SELECT id, name FROM users WHERE is_active=1 AND role IN ('trainer','owner','admin') ORDER BY name").all(),
    services: db.prepare("SELECT id, name FROM services WHERE active=1 ORDER BY name").all(),
    clients: db.prepare("SELECT id, code, first_name, last_name, phone FROM clients WHERE branch_id=? AND status!='deleted' ORDER BY first_name LIMIT 1000").all(branchId)
  };
}

function sessionsFor(db, branchId, from, to) {
  return db
    .prepare(
      `SELECT cs.*, b.name AS batch_name, b.capacity AS batch_capacity, u.name AS trainer_name,
        (SELECT COUNT(*) FROM class_bookings cb WHERE cb.session_id=cs.id AND cb.status IN ('booked','attended')) AS booked,
        (SELECT COUNT(*) FROM class_bookings cb WHERE cb.session_id=cs.id AND cb.status='waiting') AS waiting
       FROM class_sessions cs JOIN batches b ON b.id=cs.batch_id LEFT JOIN users u ON u.id=cs.trainer_id
       WHERE b.branch_id=? AND cs.date BETWEEN ? AND ? ORDER BY cs.date, cs.start_time`
    )
    .all(branchId, from, to);
}

export default function classRoutes(app) {
  const db = () => app.locals.db;

  // ---------- batches ----------
  app.get("/fitness-center/batch/add-batch/", requireAuth, (req, res) => {
    res.render("pages/batch-form.ejs", { title: "Add Batch", action: "/fitness-center/batch/add-batch/", record: {}, ...lookups(db(), req.user.branch_id) });
  });

  const saveBatch = (req, res, id = null) => {
    const b = req.body;
    if (!String(b.name || "").trim()) return res.redirect(flash("/fitness-center/batch/add-batch/", "Batch name is required.", "error"));
    const values = [String(b.name).trim(), b.info || null, Number(b.capacity) || 0, b.room || null, Number(b.trainer_id) || null, Number(b.service_id) || null, b.start_date || null, b.end_date || null, b.gender || "unisex"];
    let batchId = id;
    if (id) {
      db().prepare("UPDATE batches SET name=?, info=?, capacity=?, room=?, trainer_id=?, service_id=?, start_date=?, end_date=?, gender=? WHERE id=? AND branch_id=?").run(...values, id, req.user.branch_id);
    } else {
      batchId = Number(db().prepare("INSERT INTO batches (branch_id, name, info, capacity, room, trainer_id, service_id, start_date, end_date, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(req.user.branch_id, ...values).lastInsertRowid);
    }
    db().prepare("DELETE FROM batch_slots WHERE batch_id=?").run(batchId);
    const addSlot = db().prepare("INSERT INTO batch_slots (batch_id, weekday, start_time, end_time, gender) VALUES (?, ?, ?, ?, ?)");
    const days = [].concat(b.days || []).map(Number);
    for (const day of days) {
      if (b.start_time && b.end_time) addSlot.run(batchId, day, b.start_time, b.end_time, b.gender || "unisex");
    }
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: id ? "batch.update" : "batch.create", entity: "batch", entityId: batchId, details: { name: values[0] } });
    res.redirect(flash("/fitness-center/batch/batch-list/", "Batch saved."));
  };
  app.post("/fitness-center/batch/add-batch/", requireAuth, (req, res) => saveBatch(req, res));

  app.get("/fitness-center/batch/batch-list/", requireAuth, (req, res) => {
    const rows = db()
      .prepare(
        `SELECT b.*, u.name AS trainer_name, s.name AS service_name,
          (SELECT COUNT(*) FROM batch_members bm WHERE bm.batch_id=b.id) AS members,
          (SELECT GROUP_CONCAT(CASE weekday WHEN 0 THEN 'Sun' WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue' WHEN 3 THEN 'Wed' WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri' WHEN 6 THEN 'Sat' END, ', ')
             FROM batch_slots bs WHERE bs.batch_id=b.id) AS days
         FROM batches b LEFT JOIN users u ON u.id=b.trainer_id LEFT JOIN services s ON s.id=b.service_id
         WHERE b.branch_id=? ORDER BY b.name`
      )
      .all(req.user.branch_id);
    res.render("pages/batches.ejs", { title: "Batch List", rows });
  });

  app.get("/fitness-center/batch/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM batches WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Batch not found", message: "That batch does not exist in this branch." });
    record.days = db().prepare("SELECT * FROM batch_slots WHERE batch_id=?").all(record.id).map((s) => s.weekday);
    const slot = db().prepare("SELECT * FROM batch_slots WHERE batch_id=? LIMIT 1").get(record.id);
    record.start_time = slot?.start_time;
    record.end_time = slot?.end_time;
    res.render("pages/batch-form.ejs", { title: `Edit ${record.name}`, action: `/fitness-center/batch/${record.id}/edit/`, record, ...lookups(db(), req.user.branch_id) });
  });
  app.post("/fitness-center/batch/:id/edit/", requireAuth, (req, res) => saveBatch(req, res, Number(req.params.id)));

  app.post("/fitness-center/batch/:id/toggle/", requireAuth, (req, res) => {
    db().prepare("UPDATE batches SET active=1-active WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    res.redirect(flash("/fitness-center/batch/batch-list/", "Batch availability updated."));
  });

  app.get("/fitness-center/batch/:id/members/", requireAuth, (req, res) => {
    const batch = db().prepare("SELECT * FROM batches WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!batch) return res.status(404).render("pages/error.ejs", { title: "Batch not found", message: "That batch does not exist." });
    const members = db()
      .prepare("SELECT bm.*, c.code, c.first_name, c.last_name, c.phone, c.status FROM batch_members bm JOIN clients c ON c.id=bm.client_id WHERE bm.batch_id=? ORDER BY c.first_name")
      .all(batch.id);
    const available = db().prepare("SELECT id, code, first_name, last_name, phone FROM clients WHERE branch_id=? AND status='active' AND id NOT IN (SELECT client_id FROM batch_members WHERE batch_id=?) ORDER BY first_name").all(req.user.branch_id, batch.id);
    res.render("pages/batch-members.ejs", { title: `Batch Members · ${batch.name}`, batch, members, available });
  });

  app.post("/fitness-center/batch/:id/member/add/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.client_ids || []).map(Number).filter(Boolean);
    const add = db().prepare("INSERT OR IGNORE INTO batch_members (batch_id, client_id) VALUES (?, ?)");
    for (const id of ids) add.run(req.params.id, id);
    res.redirect(flash(`/fitness-center/batch/${req.params.id}/members/`, `${ids.length} member${ids.length === 1 ? "" : "s"} added to the batch.`));
  });

  app.post("/fitness-center/batch/:id/member/:clientId/remove/", requireAuth, (req, res) => {
    db().prepare("DELETE FROM batch_members WHERE batch_id=? AND client_id=?").run(req.params.id, req.params.clientId);
    res.redirect(flash(`/fitness-center/batch/${req.params.id}/members/`, "Member removed from the batch."));
  });

  // ---------- class sessions and calendar ----------
  app.get("/merchant/fitness-center/customers/day-classes/", requireAuth, (req, res) => {
    const today = todayISO();
    const month = String(req.query.month || today.slice(0, 7));
    const from = `${month}-01`;
    const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
    const to = `${month}-${String(lastDay).padStart(2, "0")}`;
    const sessions = sessionsFor(db(), req.user.branch_id, from, to);
    const firstWeekday = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1).getDay();
    const byDay = {};
    for (const s of sessions) (byDay[Number(s.date.slice(8, 10))] ||= []).push(s);
    const batches = db().prepare("SELECT id, name, capacity, room, trainer_id FROM batches WHERE branch_id=? AND active=1 ORDER BY name").all(req.user.branch_id);
    res.render("pages/class-calendar.ejs", {
      title: "Classes Calendar",
      month,
      from,
      to,
      sessions,
      byDay,
      firstWeekday,
      lastDay,
      batches,
      ...lookups(db(), req.user.branch_id),
      today
    });
  });

  app.post("/fitness-center/class/session/add/", requireAuth, (req, res) => {
    const b = req.body;
    const batch = db().prepare("SELECT * FROM batches WHERE id=? AND branch_id=?").get(Number(b.batch_id), req.user.branch_id);
    if (!batch) return res.redirect(flash("/merchant/fitness-center/customers/day-classes/", "Choose a batch.", "error"));
    const result = db().prepare(
      "INSERT INTO class_sessions (batch_id, date, start_time, end_time, capacity, room, trainer_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')"
    ).run(batch.id, b.date || todayISO(), b.start_time || "18:00", b.end_time || "19:00", Number(b.capacity) || batch.capacity || 0, b.room || batch.room, Number(b.trainer_id) || batch.trainer_id || null);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "class_session.create", entity: "class_session", entityId: Number(result.lastInsertRowid), details: { batchId: batch.id } });
    res.redirect(flash(`/merchant/fitness-center/customers/day-classes/?month=${(b.date || todayISO()).slice(0, 7)}`, `Class scheduled for ${b.date || todayISO()}.`));
  });

  app.post("/fitness-center/class/session/:id/status/", requireAuth, (req, res) => {
    const status = ["scheduled", "cancelled", "deleted", "completed"].includes(req.body.status) ? req.body.status : "scheduled";
    db().prepare("UPDATE class_sessions SET status=? WHERE id=? AND batch_id IN (SELECT id FROM batches WHERE branch_id=?)").run(status, req.params.id, req.user.branch_id);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "class_session.status", entity: "class_session", entityId: Number(req.params.id), details: { status } });
    res.redirect(flash("/merchant/fitness-center/customers/day-classes/", `Class marked ${status}.`));
  });

  app.get("/fitness-center/class/class-list/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -7));
    const to = String(req.query.to || addDays(today, 21));
    const sessions = sessionsFor(db(), req.user.branch_id, from, to);
    res.render("pages/class-capacity.ejs", { title: "Classes Capacity Info", sessions, from, to });
  });

  app.get("/fitness-center/class/customer-list/0/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -7));
    const to = String(req.query.to || today);
    const sessions = sessionsFor(db(), req.user.branch_id, from, to);
    const sessionId = Number(req.query.session) || sessions[0]?.id;
    const selected = sessions.find((s) => s.id === sessionId) || null;
    const bookings = sessionId
      ? db().prepare(
        `SELECT cb.*, c.code, c.first_name, c.last_name, c.phone, c.status AS client_status
         FROM class_bookings cb JOIN clients c ON c.id=cb.client_id WHERE cb.session_id=? ORDER BY c.first_name`
      ).all(sessionId)
      : [];
    res.render("pages/class-bookings.ejs", { title: "Class Bookings", sessions, selected, bookings, from, to, ...lookups(db(), req.user.branch_id) });
  });

  app.post("/fitness-center/class/session/:id/book/", requireAuth, (req, res) => {
    const session = db().prepare("SELECT * FROM class_sessions WHERE id=?").get(req.params.id);
    if (!session) return res.redirect(flash("/fitness-center/class/customer-list/0/", "Class not found.", "error"));
    const clientId = Number(req.body.client_id);
    const booked = db().prepare("SELECT COUNT(*) AS n FROM class_bookings WHERE session_id=? AND status IN ('booked','attended')").get(session.id).n;
    const capacity = session.capacity || 0;
    const status = capacity && booked >= capacity ? "waiting" : "booked";
    db().prepare("INSERT INTO class_bookings (session_id, client_id, status) VALUES (?, ?, ?) ON CONFLICT(session_id, client_id) DO UPDATE SET status=excluded.status").run(session.id, clientId, status);
    res.redirect(flash(`/fitness-center/class/customer-list/0/?session=${session.id}`, status === "waiting" ? "Class is full; member added to the waiting list." : "Member booked into the class."));
  });

  app.post("/fitness-center/class/booking/:id/status/", requireAuth, (req, res) => {
    const allowed = ["booked", "attended", "no_show", "cancelled", "waiting"];
    const status = allowed.includes(req.body.status) ? req.body.status : "booked";
    const row = db().prepare("SELECT cb.*, cs.batch_id, b.branch_id FROM class_bookings cb JOIN class_sessions cs ON cs.id=cb.session_id JOIN batches b ON b.id=cs.batch_id WHERE cb.id=?").get(req.params.id);
    if (!row || row.branch_id !== req.user.branch_id) return res.redirect(flash("/fitness-center/class/customer-list/0/", "Booking not found.", "error"));
    db().prepare("UPDATE class_bookings SET status=? WHERE id=?").run(status, row.id);
    if (status === "attended") {
      try {
        checkIn(db(), { clientId: row.client_id, branchId: req.user.branch_id, source: "class", createdBy: req.user.id, batchId: row.batch_id });
      } catch { /* attendance is best-effort for class check-in */ }
    }
    res.redirect(flash(`/fitness-center/class/customer-list/0/?session=${row.session_id}`, `Booking marked ${status.replace("_", " ")}.`));
  });

  app.get("/fitness-center/class/customer-class-bookings/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT cb.*, cs.date, cs.start_time, cs.end_time, b.name AS batch_name, c.code, c.first_name, c.last_name, c.phone
       FROM class_bookings cb JOIN class_sessions cs ON cs.id=cb.session_id JOIN batches b ON b.id=cs.batch_id JOIN clients c ON c.id=cb.client_id
       WHERE b.branch_id=? AND cb.status='waiting' ORDER BY cs.date, cs.start_time`
    ).all(req.user.branch_id);
    res.render("pages/waiting-list.ejs", { title: "Class Waiting List", rows });
  });

  app.get("/fitness-center/batch/batch-attendance-list/", requireAuth, (req, res) => {
    const from = String(req.query.from || addDays(todayISO(), -29));
    const to = String(req.query.to || todayISO());
    const rows = db().prepare(
      `SELECT b.id, b.name, COUNT(DISTINCT bm.client_id) AS members,
        (SELECT COUNT(*) FROM attendance a WHERE a.batch_id=b.id AND a.checkin_at BETWEEN ? AND ?) AS checkins,
        (SELECT COUNT(DISTINCT a.client_id) FROM attendance a WHERE a.batch_id=b.id AND a.checkin_at BETWEEN ? AND ?) AS unique_visitors
       FROM batches b LEFT JOIN batch_members bm ON bm.batch_id=b.id
       WHERE b.branch_id=? GROUP BY b.id ORDER BY checkins DESC`
    ).all(`${from}T00:00:00`, `${to}T23:59:59`, `${from}T00:00:00`, `${to}T23:59:59`, req.user.branch_id);
    res.render("pages/batch-attendance.ejs", { title: "Batchwise Attendance List", rows, from, to });
  });

  app.get("/merchant/fitness-center/customers/class-register/", requireAuth, (req, res) => {
    const from = String(req.query.from || addDays(todayISO(), -29));
    const to = String(req.query.to || todayISO());
    const rows = db().prepare(
      `SELECT cs.*, b.name AS batch_name, u.name AS trainer_name,
        (SELECT COUNT(*) FROM class_bookings cb WHERE cb.session_id=cs.id AND cb.status='attended') AS attended,
        (SELECT COUNT(*) FROM class_bookings cb WHERE cb.session_id=cs.id AND cb.status='no_show') AS no_show
       FROM class_sessions cs JOIN batches b ON b.id=cs.batch_id LEFT JOIN users u ON u.id=cs.trainer_id
       WHERE b.branch_id=? AND cs.date BETWEEN ? AND ? ORDER BY cs.date DESC, cs.start_time`
    ).all(req.user.branch_id, from, to);
    res.render("pages/class-register.ejs", { title: "Class Attendance", rows, from, to, statusFilter: null });
  });

  app.get("/merchant/fitness-center/customers/cancel-class-register/", requireAuth, (req, res) => {
    const rows = db().prepare(
      "SELECT cs.*, b.name AS batch_name FROM class_sessions cs JOIN batches b ON b.id=cs.batch_id WHERE b.branch_id=? AND cs.status='cancelled' ORDER BY cs.date DESC"
    ).all(req.user.branch_id);
    res.render("pages/class-register.ejs", { title: "Cancelled Class Register", rows, from: null, to: null, statusFilter: "cancelled" });
  });

  app.get("/merchant/fitness-center/customers/delete-class-register/", requireAuth, (req, res) => {
    const rows = db().prepare(
      "SELECT cs.*, b.name AS batch_name FROM class_sessions cs JOIN batches b ON b.id=cs.batch_id WHERE b.branch_id=? AND cs.status='deleted' ORDER BY cs.date DESC"
    ).all(req.user.branch_id);
    res.render("pages/class-register.ejs", { title: "Deleted Class Register", rows, from: null, to: null, statusFilter: "deleted" });
  });

  app.get("/merchant/fitness-center/customers/class-feedback-listing/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT cf.*, c.first_name, c.last_name, cs.date, b.name AS batch_name FROM class_feedback cf
       JOIN clients c ON c.id=cf.client_id LEFT JOIN class_sessions cs ON cs.id=cf.session_id LEFT JOIN batches b ON b.id=cs.batch_id
       WHERE c.branch_id=? ORDER BY cf.created_at DESC`
    ).all(req.user.branch_id);
    const sessions = sessionsFor(db(), req.user.branch_id, addDays(todayISO(), -30), todayISO());
    res.render("pages/class-feedback.ejs", { title: "Class Feedbacks", rows, sessions, ...lookups(db(), req.user.branch_id) });
  });

  app.post("/merchant/fitness-center/customers/class-feedback-listing/", requireAuth, (req, res) => {
    db().prepare("INSERT INTO class_feedback (session_id, client_id, rating, comments) VALUES (?, ?, ?, ?)").run(Number(req.body.session_id) || null, Number(req.body.client_id), Math.max(1, Math.min(5, Number(req.body.rating) || 5)), req.body.comments || null);
    res.redirect(flash("/merchant/fitness-center/customers/class-feedback-listing/", "Class feedback recorded."));
  });

  app.get("/merchant/fitness-center/customers/trainer-session-feedback/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT sf.*, c.first_name, c.last_name, u.name AS trainer_name FROM session_feedback sf
       JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
       WHERE c.branch_id=? ORDER BY sf.created_at DESC`
    ).all(req.user.branch_id);
    res.render("pages/session-feedback.ejs", { title: "Session Requests & Feedbacks", rows, ...lookups(db(), req.user.branch_id) });
  });

  app.post("/merchant/fitness-center/customers/trainer-session-feedback/", requireAuth, (req, res) => {
    db().prepare("INSERT INTO session_feedback (trainer_id, client_id, rating, comments, status) VALUES (?, ?, ?, ?, 'open')").run(Number(req.body.trainer_id) || null, Number(req.body.client_id), Math.max(1, Math.min(5, Number(req.body.rating) || 5)), req.body.comments || null);
    res.redirect(flash("/merchant/fitness-center/customers/trainer-session-feedback/", "Session feedback recorded."));
  });

  app.post("/merchant/fitness-center/customers/trainer-session-feedback/:id/status/", requireAuth, (req, res) => {
    const status = ["open", "closed", "deleted"].includes(req.body.status) ? req.body.status : "closed";
    db().prepare("UPDATE session_feedback SET status=? WHERE id=?").run(status, req.params.id);
    res.redirect(flash("/merchant/fitness-center/customers/trainer-session-feedback/", "Feedback status updated."));
  });

  app.get("/merchant/fitness-center/customers/day-classes-appointment/", requireAuth, (req, res) => {
    const day = String(req.query.date || todayISO());
    const appointments = db().prepare(
      `SELECT a.*, c.first_name, c.last_name, c.phone, u.name AS staff_name FROM appointments a
       LEFT JOIN clients c ON c.id=a.client_id LEFT JOIN users u ON u.id=a.handled_by
       WHERE a.branch_id=? AND a.date=? ORDER BY a.start_time`
    ).all(req.user.branch_id, day);
    const sessions = sessionsFor(db(), req.user.branch_id, day, day);
    res.render("pages/day-appointments.ejs", { title: "Daily Booking Appointment", day, appointments, sessions });
  });

  // ---------- programs ----------
  app.get("/fixed-program/basic-information/", requireAuth, (req, res) => {
    res.render("pages/program-form.ejs", { title: "Add Program", action: "/fixed-program/basic-information/", record: {}, ...lookups(db(), req.user.branch_id) });
  });

  const saveProgram = (req, res, id = null) => {
    const b = req.body;
    if (!String(b.name || "").trim()) return res.redirect(flash("/fixed-program/basic-information/", "Program name is required.", "error"));
    const vals = [String(b.name).trim(), b.description || null, b.schedule || null, b.start_date || null, b.end_date || null, Number(b.capacity) || 0, Number(b.trainer_id) || null, rupeesToPaise(b.price)];
    if (id) {
      db().prepare("UPDATE programs SET name=?, description=?, schedule=?, start_date=?, end_date=?, capacity=?, trainer_id=?, price_paise=? WHERE id=? AND branch_id=?").run(...vals, id, req.user.branch_id);
    } else {
      db().prepare("INSERT INTO programs (branch_id, name, description, schedule, start_date, end_date, capacity, trainer_id, price_paise) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(req.user.branch_id, ...vals);
    }
    res.redirect(flash("/fixed-program/list/", "Program saved."));
  };
  app.post("/fixed-program/basic-information/", requireAuth, (req, res) => saveProgram(req, res));

  app.get("/fixed-program/list/", requireAuth, (req, res) => {
    const rows = db().prepare(
      `SELECT p.*, u.name AS trainer_name, (SELECT COUNT(*) FROM program_members pm WHERE pm.program_id=p.id) AS enrolled
       FROM programs p LEFT JOIN users u ON u.id=p.trainer_id WHERE p.branch_id=? ORDER BY p.start_date DESC, p.id DESC`
    ).all(req.user.branch_id);
    res.render("pages/programs.ejs", { title: "Program List", rows });
  });

  app.get("/fixed-program/:id/edit/", requireAuth, (req, res) => {
    const record = db().prepare("SELECT * FROM programs WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Program not found", message: "That program does not exist." });
    res.render("pages/program-form.ejs", { title: `Edit ${record.name}`, action: `/fixed-program/${record.id}/edit/`, record, ...lookups(db(), req.user.branch_id) });
  });
  app.post("/fixed-program/:id/edit/", requireAuth, (req, res) => saveProgram(req, res, Number(req.params.id)));

  app.post("/fixed-program/:id/member/add/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.client_ids || []).map(Number).filter(Boolean);
    const add = db().prepare("INSERT OR IGNORE INTO program_members (program_id, client_id) VALUES (?, ?)");
    for (const id of ids) add.run(req.params.id, id);
    res.redirect(flash(`/fixed-program/program-attendance-list/?program=${req.params.id}`, `${ids.length} participant${ids.length === 1 ? "" : "s"} enrolled.`));
  });

  app.get("/fitness-center/program/program-attendance-list/", requireAuth, (req, res) => {
    const programs = db().prepare("SELECT * FROM programs WHERE branch_id=? ORDER BY id DESC").all(req.user.branch_id);
    const programId = Number(req.query.program) || programs[0]?.id;
    const program = programs.find((p) => p.id === programId) || null;
    const members = program
      ? db().prepare(
        `SELECT pm.*, c.code, c.first_name, c.last_name, c.phone,
          (SELECT COUNT(*) FROM attendance a WHERE a.client_id=c.id AND a.checkin_at BETWEEN ? AND ?) AS visits
         FROM program_members pm JOIN clients c ON c.id=pm.client_id WHERE pm.program_id=? ORDER BY c.first_name`
      ).all(`${program.start_date || "1970-01-01"}T00:00:00`, `${program.end_date || todayISO()}T23:59:59`, program.id)
      : [];
    res.render("pages/program-attendance.ejs", { title: "Program Attendance", programs, program, members, ...lookups(db(), req.user.branch_id) });
  });
}

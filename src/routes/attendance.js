import { requireAuth } from "../auth.js";
import { addDays, todayISO } from "../lib/dates.js";
import { listTraffic, trafficSummary, checkOut } from "../services/attendance.js";
import { audit } from "../lib/audit.js";
import { csvResponse, flash, pageParams } from "./_helpers.js";

export default function attendanceRoutes(app) {
  const db = () => app.locals.db;

  app.get("/fitness-center/traffic/", requireAuth, (req, res) => {
    const today = todayISO();
    res.redirect(`/merchant/fitness-center/customers/traffic/?from=${today}&to=${today}`);
  });

  app.get("/merchant/fitness-center/customers/traffic/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -6));
    const to = String(req.query.to || today);
    const rows = listTraffic(db(), {
      branchId: req.user.branch_id,
      from,
      to,
      search: String(req.query.q || ""),
      status: String(req.query.status || ""),
      currentOnly: req.query.current === "1"
    });
    const summary = trafficSummary(db(), { branchId: req.user.branch_id, from, to });
    if (String(req.query.format || "") === "csv") {
      return csvResponse(res, "client-attendance", [
        { key: "client_code", label: "Member code" },
        { key: "first_name", label: "First name" },
        { key: "last_name", label: "Last name" },
        { key: "phone", label: "Mobile" },
        { key: "plan_name", label: "Plan" },
        { value: (r) => r.checkin_at, label: "Check-in" },
        { value: (r) => r.checkout_at || "", label: "Check-out" },
        { key: "source", label: "Source" }
      ], rows);
    }
    const batches = db().prepare("SELECT id, name FROM batches WHERE branch_id=? AND active=1 ORDER BY name").all(req.user.branch_id);
    res.render("pages/attendance-traffic.ejs", { title: "Client Attendance", rows, summary, from, to, filters: req.query, today, batches });
  });

  app.post("/merchant/fitness-center/customers/traffic/:id/checkout/", requireAuth, (req, res) => {
    try {
      checkOut(db(), Number(req.params.id), { at: new Date().toISOString() });
      audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "attendance.checkout", entity: "attendance", entityId: Number(req.params.id), details: {} });
      res.redirect(flash("/merchant/fitness-center/customers/traffic/?current=1", "Check-out recorded."));
    } catch (error) {
      res.redirect(flash("/merchant/fitness-center/customers/traffic/", error.message, "error"));
    }
  });

  app.get("/merchant/fitness-center/customers/checkins-leaderboard/", requireAuth, (req, res) => {
    const today = todayISO();
    const from = String(req.query.from || addDays(today, -29));
    const to = String(req.query.to || today);
    const rows = db()
      .prepare(
        `SELECT c.id, c.code, c.first_name, c.last_name, c.phone, COUNT(a.id) AS visits,
           MAX(a.checkin_at) AS last_visit,
           SUM(CASE WHEN a.checkout_at IS NULL THEN 1 ELSE 0 END) AS open_visits
         FROM clients c JOIN attendance a ON a.client_id=c.id AND a.branch_id=c.branch_id
         WHERE c.branch_id=? AND a.checkin_at BETWEEN ? AND ?
         GROUP BY c.id ORDER BY visits DESC, last_visit DESC LIMIT 50`
      )
      .all(req.user.branch_id, `${from}T00:00:00`, `${to}T23:59:59`);
    res.render("pages/checkins-leaderboard.ejs", { title: "Check-ins Leaderboard", rows, from, to });
  });

  app.get("/gym-members-report-data/", requireAuth, (req, res) => {
    const month = String(req.query.month || todayISO().slice(0, 7));
    const users = db().prepare("SELECT * FROM users WHERE branch_id=? AND is_active=1 ORDER BY name").all(req.user.branch_id);
    const rows = db()
      .prepare(
        `SELECT sa.*, u.name, u.role, u.designation FROM staff_attendance sa
         JOIN users u ON u.id=sa.user_id
         WHERE sa.branch_id=? AND substr(sa.date,1,7)=? ORDER BY sa.date DESC, u.name`
      )
      .all(req.user.branch_id, month);
    const daysInMonth = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
    const summary = users.map((u) => {
      const own = rows.filter((r) => r.user_id === u.id);
      const counts = { present: 0, absent: 0, leave: 0, half_day: 0 };
      for (const r of own) counts[r.status] = (counts[r.status] || 0) + 1;
      return { ...u, ...counts, records: own.length };
    });
    res.render("pages/staff-attendance.ejs", { title: "Staff & Trainer Attendance", users, rows, summary, month, daysInMonth, today: todayISO() });
  });

  app.post("/gym-members-report-data/mark/", requireAuth, (req, res) => {
    const date = String(req.body.date || todayISO());
    const status = ["present", "absent", "leave", "half_day"].includes(req.body.status) ? req.body.status : "present";
    const ids = [].concat(req.body.user_ids || []).map(Number).filter(Boolean);
    if (!ids.length) return res.redirect(flash("/gym-members-report-data/", "Select at least one staff member.", "error"));
    const upsert = db().prepare(
      `INSERT INTO staff_attendance (branch_id, user_id, date, checkin_at, status)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, date) DO UPDATE SET status=excluded.status, checkin_at=excluded.checkin_at`
    );
    const at = status === "present" || status === "half_day" ? `${date}T09:00:00+05:30` : null;
    for (const id of ids) upsert.run(req.user.branch_id, id, date, at, status);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "staff_attendance.mark", entity: "staff_attendance", details: { date, ids, status } });
    res.redirect(flash(`/gym-members-report-data/?month=${date.slice(0, 7)}`, `${ids.length} attendance record${ids.length === 1 ? "" : "s"} saved.`));
  });
}

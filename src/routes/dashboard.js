import { requireAuth } from "../auth.js";
import { addDays, todayISO } from "../lib/dates.js";
import { getDashboardStats } from "../services/dashboard.js";

function rangeFor(preset, from, to) {
  const today = todayISO();
  if (preset === "7") return { from: addDays(today, -6), to: today, preset };
  if (preset === "30") return { from: addDays(today, -29), to: today, preset };
  if (preset === "90") return { from: addDays(today, -89), to: today, preset };
  if (preset === "month") return { from: today.slice(0, 8) + "01", to: today, preset };
  if (preset === "custom" && from && to) return { from, to, preset };
  return { from: today, to: today, preset: "today" };
}

export default function dashboardRoutes(app) {
  const db = () => app.locals.db;

  app.get("/fitness-center/dashboard/", requireAuth, (req, res) => {
    const branchId = req.user.branch_id;
    const { from, to, preset } = rangeFor(String(req.query.range || "today"), req.query.from, req.query.to);
    const stats = getDashboardStats(db(), branchId, { from, to });
    const expiring = db()
      .prepare(
        `SELECT s.*, c.first_name, c.last_name, c.phone, p.name AS plan_name
         FROM subscriptions s JOIN clients c ON c.id=s.client_id JOIN membership_plans p ON p.id=s.plan_id
         WHERE s.branch_id=? AND s.status='active' AND s.end_date BETWEEN ? AND ?
         ORDER BY s.end_date LIMIT 8`
      )
      .all(branchId, todayISO(), addDays(todayISO(), stats.expiringDays));
    const followups = db()
      .prepare(
        `SELECT f.*, c.first_name, c.last_name, c.phone FROM followups f JOIN clients c ON c.id=f.client_id
         WHERE f.branch_id=? AND f.status='open' ORDER BY f.due_date ASC LIMIT 8`
      )
      .all(branchId);
    const recentPayments = db()
      .prepare(
        `SELECT p.*, c.first_name, c.last_name FROM payments p JOIN clients c ON c.id=p.client_id
         WHERE p.branch_id=? ORDER BY p.paid_at DESC, p.id DESC LIMIT 6`
      )
      .all(branchId);
    const classes = db()
      .prepare(
        `SELECT cs.*, b.name AS batch_name, u.name AS trainer_name FROM class_sessions cs
         JOIN batches b ON b.id=cs.batch_id LEFT JOIN users u ON u.id=cs.trainer_id
         WHERE b.branch_id=? AND cs.date >= ? ORDER BY cs.date, cs.start_time LIMIT 5`
      )
      .all(branchId, todayISO());

    res.render("pages/dashboard.ejs", {
      title: "Dashboard",
      stats,
      from,
      to,
      preset,
      expiring,
      followups,
      recentPayments,
      classes,
      openFollowups: stats.openFollowups
    });
  });
}

import { todayISO } from "../lib/dates.js";
import { getActiveSubscription } from "./billing.js";
import { audit } from "../lib/audit.js";

export function checkIn(db, { clientId, branchId, at = new Date().toISOString(), source = "manual", createdBy = null, batchId = null, allowWithoutSubscription = false }) {
  const open = db.prepare("SELECT * FROM attendance WHERE client_id=? AND checkout_at IS NULL").get(clientId);
  if (open) {
    const error = new Error("Client is already checked in");
    error.code = "ALREADY_CHECKED_IN";
    error.attendance = open;
    throw error;
  }
  const day = String(at).slice(0, 10) || todayISO();
  const subscription = getActiveSubscription(db, clientId, { today: day });
  if (!subscription && !allowWithoutSubscription) {
    const error = new Error("Client does not have an active subscription");
    error.code = "NO_ACTIVE_SUBSCRIPTION";
    throw error;
  }
  const result = db.prepare(
    "INSERT INTO attendance (branch_id, client_id, subscription_id, batch_id, checkin_at, source, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(branchId, clientId, subscription?.id || null, batchId, at, source, createdBy);
  audit(db, { branchId, userId: createdBy, action: "attendance.checkin", entity: "attendance", entityId: Number(result.lastInsertRowid), details: { clientId, source } });
  return db.prepare("SELECT * FROM attendance WHERE id=?").get(Number(result.lastInsertRowid));
}

export function checkOut(db, attendanceId, { at = new Date().toISOString() } = {}) {
  const row = db.prepare("SELECT * FROM attendance WHERE id=?").get(attendanceId);
  if (!row) throw new Error("Attendance record not found");
  if (row.checkout_at) throw new Error("Client is already checked out");
  db.prepare("UPDATE attendance SET checkout_at=? WHERE id=?").run(at, attendanceId);
  return db.prepare("SELECT * FROM attendance WHERE id=?").get(attendanceId);
}

export function listTraffic(db, { branchId, from, to, currentOnly = false, search = "", status = "" } = {}) {
  const where = ["a.branch_id = ?"];
  const params = [branchId];
  if (from) {
    where.push("a.checkin_at >= ?");
    params.push(`${from}T00:00:00`);
  }
  if (to) {
    where.push("a.checkin_at <= ?");
    params.push(`${to}T23:59:59`);
  }
  if (currentOnly) where.push("a.checkout_at IS NULL");
  if (search) {
    where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (status) {
    where.push("c.status = ?");
    params.push(status);
  }
  return db.prepare(
    `SELECT a.*, c.first_name, c.last_name, c.phone, c.gender, c.code AS client_code, c.status AS client_status,
       p.name AS plan_name, s.end_date
     FROM attendance a JOIN clients c ON c.id=a.client_id
     LEFT JOIN subscriptions s ON s.id=a.subscription_id
     LEFT JOIN membership_plans p ON p.id=s.plan_id
     WHERE ${where.join(" AND ")} ORDER BY a.checkin_at DESC`
  ).all(...params);
}

export function trafficSummary(db, { branchId, from, to }) {
  const rows = listTraffic(db, { branchId, from, to });
  const current = rows.filter((r) => !r.checkout_at);
  const men = current.filter((r) => (r.gender || "").toLowerCase() === "male").length;
  const women = current.filter((r) => (r.gender || "").toLowerCase() === "female").length;
  return {
    checkins: rows.length,
    current: current.length,
    men,
    women,
    other: Math.max(0, current.length - men - women)
  };
}

export function attendanceForClient(db, clientId, { limit = 100 } = {}) {
  return db.prepare(
    `SELECT a.*, b.name AS batch_name FROM attendance a LEFT JOIN batches b ON b.id=a.batch_id
     WHERE a.client_id=? ORDER BY a.checkin_at DESC LIMIT ?`
  ).all(clientId, limit);
}

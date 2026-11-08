import { addDays, todayISO } from "../lib/dates.js";

function scalar(db, sql, ...params) {
  const row = db.prepare(sql).get(...params);
  return row ? Number(Object.values(row)[0] || 0) : 0;
}

export function getSetting(db, branchId, key, fallback = "") {
  const row = db.prepare("SELECT value FROM settings WHERE branch_id=? AND key=?").get(branchId, key);
  return row ? row.value : fallback;
}

export function getDashboardStats(db, branchId, { from, to } = {}) {
  const today = todayISO();
  const start = from || today;
  const end = to || today;
  const expiringDays = Number(getSetting(db, branchId, "expiring_days", "7")) || 7;

  const totalClients = scalar(db, "SELECT COUNT(*) FROM clients WHERE branch_id=?", branchId);
  const activeClients = scalar(db, "SELECT COUNT(*) FROM clients WHERE branch_id=? AND status='active'", branchId);
  const frozenClients = scalar(db, "SELECT COUNT(*) FROM clients WHERE branch_id=? AND status='frozen'", branchId);
  const inactiveClients = scalar(db, "SELECT COUNT(*) FROM clients WHERE branch_id=? AND status IN ('inactive','expired')", branchId);
  const totalEnquiries = scalar(db, "SELECT COUNT(*) FROM enquiries WHERE branch_id=?", branchId);
  const openEnquiries = scalar(db, "SELECT COUNT(*) FROM enquiries WHERE branch_id=? AND status='open'", branchId);
  const convertedEnquiries = scalar(db, "SELECT COUNT(*) FROM enquiries WHERE branch_id=? AND status='converted'", branchId);
  const lostEnquiries = scalar(db, "SELECT COUNT(*) FROM enquiries WHERE branch_id=? AND status='lost'", branchId);

  const collected = scalar(
    db,
    "SELECT COALESCE(SUM(amount_paise),0) FROM payments WHERE branch_id=? AND status!='cancelled' AND paid_at BETWEEN ? AND ?",
    branchId,
    start,
    end
  );
  const pendingPayments = scalar(
    db,
    `SELECT COALESCE(SUM(
       s.total_amount_paise - COALESCE((SELECT SUM(p.amount_paise) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled'),0)
     ),0)
     FROM subscriptions s WHERE s.branch_id=? AND s.status IN ('active','frozen')`,
    branchId
  );
  const newClients = scalar(
    db,
    "SELECT COUNT(*) FROM clients WHERE branch_id=? AND date(created_at) BETWEEN ? AND ?",
    branchId,
    start,
    end
  );
  const renewals = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND previous_subscription_id IS NOT NULL AND date(created_at) BETWEEN ? AND ?",
    branchId,
    start,
    end
  );
  const upgrades = scalar(
    db,
    `SELECT COUNT(*) FROM subscription_events e JOIN subscriptions s ON s.id=e.subscription_id
     WHERE s.branch_id=? AND e.type IN ('upgrade','downgrade') AND date(e.created_at) BETWEEN ? AND ?`,
    branchId,
    start,
    end
  );
  const checkins = scalar(
    db,
    "SELECT COUNT(*) FROM attendance WHERE branch_id=? AND date(checkin_at) BETWEEN ? AND ?",
    branchId,
    start,
    end
  );
  const expiring = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND status='active' AND end_date BETWEEN ? AND ?",
    branchId,
    today,
    addDays(today, expiringDays)
  );
  const appointments = scalar(
    db,
    "SELECT COUNT(*) FROM appointments WHERE branch_id=? AND date BETWEEN ? AND ?",
    branchId,
    start,
    end
  );
  const classes = scalar(
    db,
    `SELECT COUNT(*) FROM class_sessions cs JOIN batches b ON b.id=cs.batch_id
     WHERE b.branch_id=? AND cs.date BETWEEN ? AND ?`,
    branchId,
    start,
    end
  );
  const openFollowups = scalar(
    db,
    "SELECT COUNT(*) FROM followups WHERE branch_id=? AND status='open' AND due_date <= ?",
    branchId,
    end
  );
  const birthdays = scalar(
    db,
    "SELECT COUNT(*) FROM clients WHERE branch_id=? AND substr(dob,6,5)=substr(?,6,5)",
    branchId,
    today
  );
  const anniversaries = scalar(
    db,
    "SELECT COUNT(*) FROM clients WHERE branch_id=? AND substr(created_at,6,5)=substr(?,6,5)",
    branchId,
    today
  );
  const liveInstalls = scalar(db, "SELECT COUNT(*) FROM clients WHERE branch_id=? AND app_installed=1", branchId);
  const activePt = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND status='active' AND sessions_total>0",
    branchId
  );
  const expiredPt = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND status='expired' AND sessions_total>0",
    branchId
  );
  const pendingRenewals = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND status='expired' AND end_date BETWEEN ? AND ?",
    branchId,
    addDays(today, -7),
    today
  );
  const expiredSubscriptions = scalar(
    db,
    "SELECT COUNT(*) FROM subscriptions WHERE branch_id=? AND status='expired'",
    branchId
  );

  return {
    totalClients,
    activeClients,
    frozenClients,
    inactiveClients,
    totalEnquiries,
    openEnquiries,
    convertedEnquiries,
    lostEnquiries,
    todaySale: collected,
    collected,
    pendingPayments,
    newClients,
    renewals,
    upgrades,
    checkins,
    expiring,
    appointments,
    classes,
    openFollowups,
    birthdays,
    anniversaries,
    liveInstalls,
    activePt,
    expiredPt,
    pendingRenewals,
    expiredSubscriptions,
    from: start,
    to: end,
    expiringDays
  };
}

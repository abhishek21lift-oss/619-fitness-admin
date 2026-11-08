import crypto from "node:crypto";
import { todayISO } from "../lib/dates.js";
import { audit } from "../lib/audit.js";

export function normalizePhone(value) {
  return String(value || "").replace(/[^\d]/g, "").slice(-15);
}

export function createClient(db, data, { force = false } = {}) {
  const firstName = String(data.firstName || "").trim();
  const phone = normalizePhone(data.phone);
  const invalid = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
  };
  if (!firstName) throw invalid("First name is required");
  if (!phone) throw invalid("Mobile number is required");
  if (!data.branchId) throw invalid("Branch is required");

  if (!force) {
    const duplicate = db
      .prepare("SELECT id, code, first_name, last_name FROM clients WHERE branch_id=? AND phone=? AND status != 'deleted' LIMIT 1")
      .get(data.branchId, phone);
    if (duplicate) {
      const error = new Error("A client with this mobile number already exists");
      error.code = "DUPLICATE_PHONE";
      error.client = duplicate;
      throw error;
    }
  }

  const tmpCode = `TMP-${crypto.randomUUID()}`;
  const result = db.prepare(
    `INSERT INTO clients
      (branch_id, code, first_name, last_name, email, phone, alt_phone, dob, gender, address1, address2,
       city, state, country, pincode, company, gst_no, aadhaar, pan, source_promo, source_enquiry,
       primary_tag, secondary_tag, employment_status, occupation, client_rep_id, assigned_trainer_id,
       referral_type, referral_user_id, referral_client_id, referral_name, notes, status, app_installed, photo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    data.branchId,
    tmpCode,
    firstName,
    String(data.lastName || "").trim(),
    String(data.email || "").trim() || null,
    phone,
    normalizePhone(data.altPhone) || null,
    data.dob || null,
    data.gender || null,
    data.address1 || null,
    data.address2 || null,
    data.city || null,
    data.state || null,
    data.country || "India",
    data.pincode || null,
    data.company || null,
    data.gstNo || null,
    data.aadhaar || null,
    data.pan || null,
    data.sourcePromo || "Unknown",
    data.sourceEnquiry || null,
    data.primaryTag || null,
    data.secondaryTag || null,
    data.employmentStatus || null,
    data.occupation || null,
    data.clientRepId || null,
    data.assignedTrainerId || null,
    data.referralType || null,
    data.referralUserId || null,
    data.referralClientId || null,
    data.referralName || null,
    data.notes || null,
    data.status || "enquiry",
    data.appInstalled ? 1 : 0,
    data.photo || null
  );
  const id = Number(result.lastInsertRowid);
  const code = `YDL-${100000000 + id}`;
  db.prepare("UPDATE clients SET code=? WHERE id=?").run(code, id);

  if (data.emergencyName || data.emergencyPhone || data.emergencyEmail) {
    db.prepare(
      "INSERT INTO emergency_contacts (client_id, name, phone, email, relationship) VALUES (?, ?, ?, ?, ?)"
    ).run(
      id,
      [data.emergencyFirstName, data.emergencyLastName].filter(Boolean).join(" ") || data.emergencyName || null,
      normalizePhone(data.emergencyPhone) || null,
      data.emergencyEmail || null,
      data.emergencyRelationship || data.relationship || null
    );
  }

  if (data.clientRepId) audit(db, { branchId: data.branchId, userId: data.clientRepId, action: "client.create", entity: "client", entityId: id, details: { code } });
  return getClient(db, id);
}

export function getClient(db, id) {
  const client = db.prepare("SELECT * FROM clients WHERE id=?").get(id);
  if (!client) return null;
  client.emergency = db.prepare("SELECT * FROM emergency_contacts WHERE client_id=? ORDER BY id DESC LIMIT 1").get(id) || null;
  client.branch = db.prepare("SELECT * FROM branches WHERE id=?").get(client.branch_id) || null;
  client.trainer = client.assigned_trainer_id ? db.prepare("SELECT id, name, phone FROM users WHERE id=?").get(client.assigned_trainer_id) : null;
  client.rep = client.client_rep_id ? db.prepare("SELECT id, name FROM users WHERE id=?").get(client.client_rep_id) : null;
  return client;
}

export function updateClient(db, id, data) {
  const existing = db.prepare("SELECT * FROM clients WHERE id=?").get(id);
  if (!existing) throw new Error("Client not found");
  db.prepare(
    `UPDATE clients SET
      first_name=?, last_name=?, email=?, phone=?, alt_phone=?, dob=?, gender=?,
      address1=?, address2=?, city=?, state=?, country=?, pincode=?, company=?, gst_no=?,
      aadhaar=?, pan=?, source_promo=?, source_enquiry=?, primary_tag=?, secondary_tag=?,
      employment_status=?, occupation=?, client_rep_id=?, assigned_trainer_id=?, notes=?, updated_at=datetime('now')
     WHERE id=?`
  ).run(
    String(data.firstName || existing.first_name).trim(),
    data.lastName ?? existing.last_name,
    data.email ?? existing.email,
    normalizePhone(data.phone ?? existing.phone),
    normalizePhone(data.altPhone) || null,
    data.dob ?? existing.dob,
    data.gender ?? existing.gender,
    data.address1 ?? existing.address1,
    data.address2 ?? existing.address2,
    data.city ?? existing.city,
    data.state ?? existing.state,
    data.country ?? existing.country,
    data.pincode ?? existing.pincode,
    data.company ?? existing.company,
    data.gstNo ?? existing.gst_no,
    data.aadhaar ?? existing.aadhaar,
    data.pan ?? existing.pan,
    data.sourcePromo ?? existing.source_promo,
    data.sourceEnquiry ?? existing.source_enquiry,
    data.primaryTag ?? existing.primary_tag,
    data.secondaryTag ?? existing.secondary_tag,
    data.employmentStatus ?? existing.employment_status,
    data.occupation ?? existing.occupation,
    data.clientRepId ?? existing.client_rep_id,
    data.assignedTrainerId ?? existing.assigned_trainer_id,
    data.notes ?? existing.notes,
    id
  );
  if (data.emergencyPhone || data.emergencyName || data.emergencyEmail) {
    const current = db.prepare("SELECT id FROM emergency_contacts WHERE client_id=? ORDER BY id DESC LIMIT 1").get(id);
    const name = [data.emergencyFirstName, data.emergencyLastName].filter(Boolean).join(" ") || data.emergencyName || null;
    if (current) {
      db.prepare("UPDATE emergency_contacts SET name=?, phone=?, email=?, relationship=? WHERE id=?").run(
        name,
        normalizePhone(data.emergencyPhone) || null,
        data.emergencyEmail || null,
        data.emergencyRelationship || data.relationship || null,
        current.id
      );
    } else {
      db.prepare("INSERT INTO emergency_contacts (client_id, name, phone, email, relationship) VALUES (?, ?, ?, ?, ?)").run(
        id,
        name,
        normalizePhone(data.emergencyPhone) || null,
        data.emergencyEmail || null,
        data.emergencyRelationship || data.relationship || null
      );
    }
  }
  return getClient(db, id);
}

export function recalculateClientStatus(db, clientId, { today = todayISO() } = {}) {
  const subscriptions = db.prepare("SELECT * FROM subscriptions WHERE client_id=? ORDER BY end_date DESC").all(clientId);
  let status = "inactive";
  if (subscriptions.some((s) => s.status === "frozen" && s.end_date >= today)) status = "frozen";
  else if (subscriptions.some((s) => ["active", "trial"].includes(s.status) && s.end_date >= today)) status = "active";

  db.prepare("UPDATE subscriptions SET status='expired' WHERE client_id=? AND status='active' AND end_date < ?").run(clientId, today);
  db.prepare("UPDATE clients SET status=?, updated_at=datetime('now') WHERE id=?").run(status, clientId);
  return status;
}

export function listClients(db, { branchId, search = "", status = "", limit = 25, offset = 0 } = {}) {
  const where = ["c.branch_id = ?"];
  const params = [branchId];
  if (search) {
    where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR c.code LIKE ? OR c.email LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  if (status) {
    where.push("c.status = ?");
    params.push(status);
  }
  const rows = db.prepare(
    `SELECT c.*, u.name AS trainer_name,
      (SELECT end_date FROM subscriptions s WHERE s.client_id=c.id ORDER BY end_date DESC LIMIT 1) AS membership_end,
      (SELECT status FROM subscriptions s WHERE s.client_id=c.id ORDER BY end_date DESC LIMIT 1) AS membership_status
     FROM clients c
     LEFT JOIN users u ON u.id=c.assigned_trainer_id
     WHERE ${where.join(" AND ")}
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT ? OFFSET ?`
  ).all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM clients c WHERE ${where.join(" AND ")}`).get(...params).n;
  return { rows, total };
}

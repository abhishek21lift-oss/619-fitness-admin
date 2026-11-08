import { todayISO } from "../lib/dates.js";
import { transaction } from "../db.js";
import { createClient, getClient } from "./clients.js";
import { audit } from "../lib/audit.js";

export function createEnquiry(db, data) {
  return transaction(db, () => {
    const phone = String(data.phone || "").replace(/\D/g, "");
    let client = db.prepare("SELECT * FROM clients WHERE branch_id=? AND phone=? AND status != 'deleted' LIMIT 1").get(data.branchId, phone);
    if (!client) {
      client = createClient(db, { ...data, status: "enquiry" });
    }
    const inquiryDate = data.enquiryDate || todayISO();
    const result = db.prepare(
      `INSERT INTO enquiries (branch_id, client_id, code, date, handled_by, stage, status, source_promo, source_enquiry, interested_services, expected_value_paise, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)`
    ).run(
      data.branchId,
      client.id,
      `TMP-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      inquiryDate,
      data.clientRepId || null,
      data.stage || "untapped",
      data.sourcePromo || client.source_promo || "Unknown",
      data.sourceEnquiry || client.source_enquiry || null,
      JSON.stringify(data.interestedServices || []),
      Number(data.expectedValuePaise || 0),
      data.notes || null
    );
    const enquiryId = Number(result.lastInsertRowid);
    const code = `ENQ-${100000000 + enquiryId}`;
    db.prepare("UPDATE enquiries SET code=? WHERE id=?").run(code, enquiryId);

    const followUp = data.followUp || {};
    const followup = addFollowUp(db, {
      branchId: data.branchId,
      clientId: client.id,
      enquiryId,
      type: followUp.type || "Enquiry",
      assignedTo: followUp.assignedTo || data.clientRepId || null,
      response: followUp.response || "Follow up Again",
      convertibility: followUp.convertibility || "Warm",
      expectedDate: followUp.expectedDate || null,
      expectedAmountPaise: followUp.expectedAmountPaise || 0,
      dueDate: followUp.dueDate || todayISO(),
      contactType: followUp.contactType || "Phone",
      notes: followUp.notes || null,
      createdBy: data.clientRepId || null
    });

    audit(db, {
      branchId: data.branchId,
      userId: data.clientRepId,
      action: "enquiry.create",
      entity: "enquiry",
      entityId: enquiryId,
      details: { code, clientId: client.id }
    });
    return {
      client: getClient(db, client.id),
      enquiry: db.prepare("SELECT * FROM enquiries WHERE id=?").get(enquiryId),
      followup
    };
  });
}

export function addFollowUp(db, data) {
  if (!data.clientId) throw new Error("Client is required");
  const dueDate = data.dueDate || todayISO();
  const result = db.prepare(
    `INSERT INTO followups (branch_id, client_id, enquiry_id, type, assigned_to, response, convertibility, expected_date, expected_amount_paise, due_date, contact_type, notes, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).run(
    data.branchId,
    data.clientId,
    data.enquiryId || null,
    data.type || "Enquiry",
    data.assignedTo || null,
    data.response || null,
    data.convertibility || null,
    data.expectedDate || null,
    Number(data.expectedAmountPaise || 0),
    dueDate,
    data.contactType || "Phone",
    data.notes || null,
    data.createdBy || null
  );
  if (data.enquiryId) {
    db.prepare("UPDATE enquiries SET stage='tapped', updated_at=datetime('now') WHERE id=?").run(data.enquiryId);
  }
  return db.prepare("SELECT * FROM followups WHERE id=?").get(Number(result.lastInsertRowid));
}

export function completeFollowUp(db, id, { status = "done", response = null, notes = null, userId = null } = {}) {
  db.prepare(
    "UPDATE followups SET status=?, response=COALESCE(?, response), notes=COALESCE(?, notes), completed_at=datetime('now') WHERE id=?"
  ).run(status, response, notes, id);
  return db.prepare("SELECT * FROM followups WHERE id=?").get(id);
}

export function listFollowUps(db, { branchId, assignedTo = null, status = null, from = null, to = null, search = "" } = {}) {
  const where = ["f.branch_id = ?"];
  const params = [branchId];
  if (assignedTo) {
    where.push("f.assigned_to = ?");
    params.push(assignedTo);
  }
  if (status) {
    where.push("f.status = ?");
    params.push(status);
  }
  if (from) {
    where.push("f.due_date >= ?");
    params.push(from);
  }
  if (to) {
    where.push("f.due_date <= ?");
    params.push(to);
  }
  if (search) {
    where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  return db.prepare(
    `SELECT f.*, c.first_name, c.last_name, c.phone, c.code AS client_code,
            u.name AS assigned_name, e.code AS enquiry_code
     FROM followups f
     JOIN clients c ON c.id=f.client_id
     LEFT JOIN users u ON u.id=f.assigned_to
     LEFT JOIN enquiries e ON e.id=f.enquiry_id
     WHERE ${where.join(" AND ")}
     ORDER BY CASE WHEN f.status='open' THEN 0 ELSE 1 END, f.due_date ASC, f.id DESC`
  ).all(...params);
}

export function listEnquiries(db, { branchId, status = null, search = "", limit = 50, offset = 0 } = {}) {
  const where = ["e.branch_id = ?"];
  const params = [branchId];
  if (status) {
    where.push("e.status = ?");
    params.push(status);
  }
  if (search) {
    where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR e.code LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  const rows = db.prepare(
    `SELECT e.*, c.first_name, c.last_name, c.phone, c.code AS client_code, u.name AS handled_by_name,
       (SELECT due_date FROM followups f WHERE f.enquiry_id=e.id AND f.status='open' ORDER BY due_date LIMIT 1) AS next_followup,
       (SELECT name FROM users u2 JOIN followups f2 ON f2.assigned_to=u2.id WHERE f2.enquiry_id=e.id AND f2.status='open' ORDER BY f2.due_date LIMIT 1) AS next_assignee
     FROM enquiries e JOIN clients c ON c.id=e.client_id
     LEFT JOIN users u ON u.id=e.handled_by
     WHERE ${where.join(" AND ")} ORDER BY e.date DESC, e.id DESC LIMIT ? OFFSET ?`
  ).all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM enquiries e JOIN clients c ON c.id=e.client_id WHERE ${where.join(" AND ")}`).get(...params).n;
  return { rows, total };
}

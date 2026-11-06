export function audit(db, { branchId = null, userId = null, action, entity = null, entityId = null, details = {} }) {
  db.prepare(
    "INSERT INTO audit_log (branch_id, user_id, action, entity, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(branchId, userId, action, entity, entityId, JSON.stringify(details));
}

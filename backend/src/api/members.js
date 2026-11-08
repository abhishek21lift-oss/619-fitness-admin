import { createClient, getClient, listClients } from "../services/clients.js";
import { apiCsrf, apiRoute, jsonError, requireApiAuth } from "./_helpers.js";

function paging(query) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(5, Number(query.limit) || 25));
  return { page, limit, offset: (page - 1) * limit };
}

function subscriptionsFor(db, clientId) {
  return db
    .prepare(
      `SELECT s.*, p.name AS plan_name, p.tenure_unit, p.tenure_value, u.name AS trainer_name,
        (SELECT COALESCE(SUM(pa.amount_paise),0) FROM payments pa WHERE pa.subscription_id=s.id AND pa.status!='cancelled') AS paid_paise
       FROM subscriptions s JOIN membership_plans p ON p.id=s.plan_id LEFT JOIN users u ON u.id=s.trainer_id
       WHERE s.client_id=? ORDER BY s.start_date DESC, s.id DESC`
    )
    .all(clientId)
    .map((subscription) => ({
      ...subscription,
      balance_paise: Math.max(0, subscription.total_amount_paise - subscription.paid_paise)
    }));
}

export default function membersApi(router, db) {
  router.get(
    "/members",
    requireApiAuth,
    apiRoute((req, res) => {
      const { page, limit, offset } = paging(req.query);
      const result = listClients(db, {
        branchId: req.user.branch_id,
        search: String(req.query.q || ""),
        status: String(req.query.status || ""),
        limit,
        offset
      });
      res.json({ ...result, page, limit });
    })
  );

  router.get(
    "/members/:id",
    requireApiAuth,
    apiRoute((req, res) => {
      const member = getClient(db, Number(req.params.id));
      if (!member || member.branch_id !== req.user.branch_id) {
        return jsonError(res, 404, "MEMBER_NOT_FOUND", "That member does not exist in this branch.");
      }
      res.json({ member, subscriptions: subscriptionsFor(db, member.id) });
    })
  );

  router.post(
    "/members",
    requireApiAuth,
    apiCsrf,
    apiRoute((req, res) => {
      const body = req.body || {};
      const member = createClient(db, {
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        phone: body.phone,
        altPhone: body.altPhone,
        dob: body.dob,
        gender: body.gender,
        address1: body.address1,
        city: body.city,
        state: body.state,
        pincode: body.pincode,
        sourcePromo: body.sourcePromo,
        assignedTrainerId: body.assignedTrainerId ? Number(body.assignedTrainerId) : null,
        notes: body.notes,
        branchId: req.user.branch_id,
        clientRepId: req.user.id
      });
      res.status(201).json({ member });
    })
  );

  router.get(
    "/lookups",
    requireApiAuth,
    apiRoute((req, res) => {
      res.json({
        users: db.prepare("SELECT id, name, role FROM users WHERE branch_id=? AND is_active=1 ORDER BY name").all(req.user.branch_id),
        trainers: db.prepare("SELECT id, name FROM users WHERE branch_id=? AND is_active=1 AND role='trainer' ORDER BY name").all(req.user.branch_id),
        plans: db.prepare("SELECT * FROM membership_plans WHERE branch_id=? AND active=1 ORDER BY sequence, id").all(req.user.branch_id),
        services: db.prepare("SELECT * FROM services WHERE branch_id=? AND active=1 ORDER BY name").all(req.user.branch_id)
      });
    })
  );
}

import { requireAuth } from "../auth.js";
import { todayISO, addDays } from "../lib/dates.js";
import { audit } from "../lib/audit.js";
import { createClient, getClient } from "../services/clients.js";
import { addFollowUp, completeFollowUp, createEnquiry, listEnquiries, listFollowUps } from "../services/enquiries.js";
import { flash, pageParams, csvResponse } from "./_helpers.js";

const SOURCES = ["Walk In", "Facebook", "Instagram", "Google", "Referral", "Flyer", "WhatsApp", "Website", "Unknown"];
const EMPLOYMENT = ["Unknown", "STUDENT", "WORKING", "NOT WORKING", "SELF EMPLOYED", "HOUSE WIFE"];
const RESPONSES = ["Follow up Again", "Successful", "Not Interested", "Busy", "No Answer", "Switch Off", "Call Again", "Joining Call", "Courtesy Call"];
const CONVERTIBILITY = ["Hot", "Warm", "Maybe", "Cold", "Not interested", "Expected", "Successful", "Unpitched"];

function lookups(db) {
  return {
    users: db.prepare("SELECT id, name, role FROM users WHERE is_active=1 ORDER BY name").all(),
    trainers: db.prepare("SELECT id, name FROM users WHERE is_active=1 AND role='trainer' ORDER BY name").all(),
    services: db.prepare("SELECT * FROM services WHERE active=1 ORDER BY name").all()
  };
}

export default function enquiryRoutes(app) {
  const db = () => app.locals.db;

  app.get("/merchant/fitness-center/customers/enquiry-form/", requireAuth, (req, res) => {
    res.render("pages/enquiry-form.ejs", {
      title: "Add Enquiry",
      action: "/merchant/fitness-center/customers/enquiry-form/",
      ...lookups(db()),
      sources: SOURCES,
      employment: EMPLOYMENT,
      responses: RESPONSES,
      convertibility: CONVERTIBILITY,
      today: todayISO(),
      tomorrow: addDays(todayISO(), 1),
      record: {}
    });
  });

  app.post("/merchant/fitness-center/customers/enquiry-form/", requireAuth, (req, res) => {
    const body = req.body;
    let result;
    try {
      result = createEnquiry(db(), {
        branchId: req.user.branch_id,
        firstName: body.customer_first_name,
        lastName: body.customer_last_name,
        email: body.email,
        phone: body.mobileNo,
        altPhone: body.alternate_mobileNo,
        dob: body.dob,
        gender: body.gender,
        address1: body.address1,
        city: body.city,
        state: body.state,
        pincode: body.pincode,
        company: body.company_name,
        gstNo: body.cust_gst_no,
        aadhaar: body.aadhar,
        pan: body.pan_card,
        sourcePromo: body.source_promo || "Unknown",
        sourceEnquiry: body.source_enquiry,
        employmentStatus: body.emp_status,
        occupation: body.occupation_name,
        assignedTrainerId: Number(body.assign_trainer_select) || null,
        referralType: body.referral_type,
        referralUserId: Number(body.referral_user_id) || null,
        referralName: body.cust_outside_referal,
        notes: body.customer_notes,
        clientRepId: Number(body.created_by) || req.user.id,
        enquiryDate: body.enquiry_date || todayISO(),
        expectedValuePaise: Math.round(Number(body.expected_amount || 0) * 100),
        interestedServices: [].concat(body.fitness_category || []),
        followUp: {
          type: body.followup_type || "Enquiry",
          assignedTo: Number(body.assigned_to) || req.user.id,
          response: body.response || "Follow up Again",
          convertibility: body.convertibility || "Warm",
          dueDate: body.next_followup_date || todayISO(),
          expectedDate: body.expected_date,
          expectedAmountPaise: Math.round(Number(body.expected_amount || 0) * 100),
          contactType: body.contact_type || "Phone",
          notes: body.followup_notes || body.customer_notes,
          createdBy: req.user.id
        },
        emergencyFirstName: body.em_first_name,
        emergencyLastName: body.em_last_name,
        emergencyPhone: body.em_mobile,
        emergencyEmail: body.em_email,
        emergencyRelationship: body.relationship
      });
    } catch (error) {
      if (error.code === "DUPLICATE_PHONE") {
        return res.status(409).render("pages/duplicate-client.ejs", { title: "Member already exists", existing: error.client, phone: body.mobileNo });
      }
      throw error;
    }
    res.redirect(flash("/merchant/fitness-center/customers/enquiry-list/", `Enquiry ${result.enquiry.code} saved with a follow-up on ${result.followup.due_date}.`));
  });

  app.get("/merchant/fitness-center/customers/enquiry-list/", requireAuth, (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const { rows, total } = listEnquiries(db(), {
      branchId: req.user.branch_id,
      status: req.query.status || null,
      search: String(req.query.q || ""),
      limit,
      offset
    });
    res.render("pages/enquiry-list.ejs", { title: "Enquiry List", rows, total, page, limit, filters: req.query, sources: SOURCES, users: lookups(db()).users, today: todayISO() });
  });

  app.post("/merchant/fitness-center/customers/enquiry/:id/lost/", requireAuth, (req, res) => {
    db().prepare("UPDATE enquiries SET status='lost', notes=COALESCE(?, notes), updated_at=datetime('now') WHERE id=? AND branch_id=?").run(req.body.reason || "Closed by staff", req.params.id, req.user.branch_id);
    db().prepare("UPDATE followups SET status='closed' WHERE enquiry_id=? AND status='open'").run(req.params.id);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "enquiry.lost", entity: "enquiry", entityId: Number(req.params.id), details: { reason: req.body.reason || "" } });
    res.redirect(flash("/merchant/fitness-center/customers/enquiry-list/", "Enquiry marked lost."));
  });

  app.post("/merchant/fitness-center/customers/enquiry/:id/delete/", requireAuth, (req, res) => {
    db().prepare("UPDATE enquiries SET status='deleted', updated_at=datetime('now') WHERE id=? AND branch_id=?").run(req.params.id, req.user.branch_id);
    db().prepare("UPDATE followups SET status='closed' WHERE enquiry_id=? AND status='open'").run(req.params.id);
    res.redirect(flash("/merchant/fitness-center/customers/enquiry-list/", "Enquiry removed from the active list."));
  });

  app.post("/merchant/fitness-center/customers/enquiry/:id/follow-up/", requireAuth, (req, res) => {
    const enquiry = db().prepare("SELECT * FROM enquiries WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (!enquiry) return res.redirect(flash("/merchant/fitness-center/customers/enquiry-list/", "Enquiry not found.", "error"));
    addFollowUp(db(), {
      branchId: req.user.branch_id,
      clientId: enquiry.client_id,
      enquiryId: enquiry.id,
      type: "Enquiry",
      assignedTo: Number(req.body.assigned_to) || req.user.id,
      response: req.body.response || "Follow up Again",
      convertibility: req.body.convertibility || "Warm",
      dueDate: req.body.due_date || todayISO(),
      contactType: req.body.contact_type || "Phone",
      notes: req.body.notes,
      createdBy: req.user.id
    });
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Follow-up added."));
  });

  app.get("/merchant/fitness-center/customers/follow-up-list/", requireAuth, (req, res) => {
    const tab = String(req.query.tab || "open");
    const today = todayISO();
    let rows = listFollowUps(db(), {
      branchId: req.user.branch_id,
      assignedTo: req.query.staff ? Number(req.query.staff) : null,
      status: ["done", "closed"].includes(tab) ? (tab === "done" ? "done" : "closed") : "open",
      from: req.query.from || null,
      to: req.query.to || null,
      search: String(req.query.q || "")
    });
    if (tab === "due") rows = rows.filter((r) => r.due_date <= today);
    if (tab === "missed") rows = rows.filter((r) => r.due_date < today);
    if (tab === "expected") rows = rows.filter((r) => r.expected_date);
    if (String(req.query.format || "") === "csv") {
      return csvResponse(res, "follow-ups", [
        { key: "due_date", label: "Due date", type: "date" },
        { key: "first_name", label: "First name" },
        { key: "last_name", label: "Last name" },
        { key: "phone", label: "Mobile" },
        { key: "type", label: "Type" },
        { key: "response", label: "Response" },
        { key: "convertibility", label: "Convertibility" },
        { key: "assigned_name", label: "Assigned to" },
        { key: "status", label: "Status" },
        { key: "notes", label: "Notes" }
      ], rows);
    }
    const counts = {
      due: db().prepare("SELECT COUNT(*) AS n FROM followups WHERE branch_id=? AND status='open' AND due_date <= ?").get(req.user.branch_id, today).n,
      missed: db().prepare("SELECT COUNT(*) AS n FROM followups WHERE branch_id=? AND status='open' AND due_date < ?").get(req.user.branch_id, today).n,
      open: db().prepare("SELECT COUNT(*) AS n FROM followups WHERE branch_id=? AND status='open'").get(req.user.branch_id).n,
      done: db().prepare("SELECT COUNT(*) AS n FROM followups WHERE branch_id=? AND status='done'").get(req.user.branch_id).n
    };
    res.render("pages/followups.ejs", { title: "Follow Ups", rows, tab, counts, filters: req.query, staff: lookups(db()).users, today, responses: RESPONSES, convertibility: CONVERTIBILITY });
  });

  app.post("/merchant/fitness-center/customers/follow-up/:id/complete/", requireAuth, (req, res) => {
    completeFollowUp(db(), Number(req.params.id), { status: req.body.outcome === "closed" ? "closed" : "done", response: req.body.response, notes: req.body.notes, userId: req.user.id });
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "followup.complete", entity: "followup", entityId: Number(req.params.id), details: {} });
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Follow-up marked done."));
  });

  app.post("/merchant/fitness-center/customers/follow-up/:id/reschedule/", requireAuth, (req, res) => {
    const due = req.body.due_date || addDays(todayISO(), 1);
    db().prepare("UPDATE followups SET due_date=?, status='open', updated_at=datetime('now') WHERE id=? AND branch_id=?").run(due, req.params.id, req.user.branch_id);
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", `Follow-up rescheduled for ${due}.`));
  });

  app.post("/merchant/fitness-center/customers/follow-up/transfer/", requireAuth, (req, res) => {
    const ids = [].concat(req.body.ids || []).map(Number).filter(Boolean);
    const to = Number(req.body.assigned_to);
    if (!ids.length || !to) return res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Select at least one follow-up and a staff member.", "error"));
    const update = db().prepare("UPDATE followups SET assigned_to=? WHERE id=? AND branch_id=? AND status='open'");
    let moved = 0;
    for (const id of ids) moved += update.run(to, id, req.user.branch_id).changes;
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "followup.transfer", entity: "followup", details: { ids, to, moved } });
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", `${moved} follow-up${moved === 1 ? "" : "s"} transferred.`));
  });

  app.post("/merchant/fitness-center/customers/follow-up/add/", requireAuth, (req, res) => {
    const client = req.body.client_code
      ? db().prepare("SELECT * FROM clients WHERE code=? AND branch_id=?").get(String(req.body.client_code).trim(), req.user.branch_id)
      : null;
    if (!client) return res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Member code not found.", "error"));
    addFollowUp(db(), {
      branchId: req.user.branch_id,
      clientId: client.id,
      type: req.body.type || "Enquiry",
      assignedTo: Number(req.body.assigned_to) || req.user.id,
      response: req.body.response,
      convertibility: req.body.convertibility,
      dueDate: req.body.due_date || todayISO(),
      contactType: req.body.contact_type || "Phone",
      notes: req.body.notes,
      createdBy: req.user.id
    });
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Follow-up added."));
  });

  app.post("/merchant/fitness-center/customers/follow-up/:id/tap/", requireAuth, (req, res) => {
    const followup = db().prepare("SELECT * FROM followups WHERE id=? AND branch_id=?").get(req.params.id, req.user.branch_id);
    if (followup?.enquiry_id) db().prepare("UPDATE enquiries SET stage='tapped', updated_at=datetime('now') WHERE id=?").run(followup.enquiry_id);
    res.redirect(flash("/merchant/fitness-center/customers/follow-up-list/", "Enquiry marked tapped."));
  });
}

export { SOURCES, RESPONSES, CONVERTIBILITY };

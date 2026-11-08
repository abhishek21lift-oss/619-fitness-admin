import multer from "multer";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { requireAuth } from "../auth.js";
import { audit } from "../lib/audit.js";
import { todayISO, addMonths } from "../lib/dates.js";
import { paiseInput, rupeesToPaise } from "../lib/money.js";
import { createClient, getClient, listClients, recalculateClientStatus, updateClient } from "../services/clients.js";
import { createSubscriptionWithPayment, addPayment, freezeSubscription, extendSubscription, cancelSubscription, transferSubscription, changeSubscriptionPlan, listSubscriptions, getSubscriptionBalance } from "../services/billing.js";
import { checkIn, attendanceForClient } from "../services/attendance.js";
import { flash, pageParams } from "./_helpers.js";
import { addFollowUp } from "../services/enquiries.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(here, "..", "..", "..", "frontend", "public", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${path.extname(file.originalname).slice(0, 10)}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.mimetype);
    cb(ok ? null : new Error("Only JPG, PNG, WebP or PDF files up to 5 MB are allowed"), ok);
  }
});

const SOURCES = ["Walk In", "Facebook", "Instagram", "Google", "Referral", "Flyer", "WhatsApp", "Website", "Unknown"];
const EMPLOYMENT = ["Unknown", "STUDENT", "WORKING", "NOT WORKING", "SELF EMPLOYED", "HOUSE WIFE"];
const TAGS = ["", "Weight Loss", "Muscle Gain", "General Fitness", "Rehabilitation", "Sports"];
const MEDICAL_QUESTIONS = [
  ["heart", "Heart condition"],
  ["diabetes", "Diabetes"],
  ["chest_pain", "Chest pain during exercise"],
  ["faintness", "Faintness or dizziness"],
  ["back_joint", "Back or joint pain"],
  ["asthma", "Asthma or breathing condition"],
  ["medication", "Taking medication"],
  ["surgery", "Recent surgery"],
  ["injury", "Recent injury"],
  ["pregnancy", "Pregnancy"],
  ["allergies", "Allergies"],
  ["none", "No medical problem"]
];

function lookups(db) {
  return {
    users: db.prepare("SELECT id, name, role FROM users WHERE is_active=1 ORDER BY name").all(),
    trainers: db.prepare("SELECT id, name FROM users WHERE is_active=1 AND role='trainer' ORDER BY name").all(),
    plans: db.prepare("SELECT * FROM membership_plans WHERE active=1 ORDER BY sequence, id").all(),
    services: db.prepare("SELECT * FROM services WHERE active=1 ORDER BY name").all(),
    batches: db.prepare("SELECT * FROM batches WHERE active=1 ORDER BY name").all()
  };
}

function clientIdFromCode(code) {
  return Number(String(code || "").replace(/\D/g, ""));
}

function clientFormData(body) {
  return {
    firstName: body.customer_first_name,
    lastName: body.customer_last_name,
    email: body.email,
    phone: body.mobileNo,
    altPhone: body.alternate_mobileNo,
    dob: body.dob,
    gender: body.gender,
    address1: body.address1 || body.street1,
    address2: body.address2 || body.street2,
    city: body.city,
    state: body.state,
    country: body.country || "India",
    pincode: body.pincode,
    company: body.company_name,
    gstNo: body.cust_gst_no,
    aadhaar: body.aadhar,
    pan: body.pan_card,
    sourcePromo: body.source_promo || "Unknown",
    sourceEnquiry: body.source_enquiry,
    primaryTag: body.primary_tag,
    secondaryTag: body.secondary_tag,
    employmentStatus: body.emp_status,
    occupation: body.occupation_name,
    clientRepId: Number(body.created_by || body.client_rep_id) || null,
    assignedTrainerId: Number(body.assign_trainer_select) || null,
    referralType: body.referral_type,
    referralUserId: Number(body.referral_user_id) || null,
    referralClientId: clientIdFromCode(body.cust_id) || null,
    referralName: body.cust_outside_referal,
    notes: body.remarks || body.customer_notes,
    emergencyFirstName: body.em_first_name,
    emergencyLastName: body.em_last_name,
    emergencyPhone: body.em_mobile || body.mobileNo,
    emergencyEmail: body.em_email,
    emergencyRelationship: body.relationship
  };
}

export default function memberRoutes(app) {
  const db = () => app.locals.db;

  app.get("/merchant/fitness-centers/customers/", requireAuth, (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const result = listClients(db(), {
      branchId: req.user.branch_id,
      search: String(req.query.q || ""),
      status: String(req.query.status || ""),
      limit,
      offset
    });
    res.render("pages/members.ejs", { title: "My Members", ...result, page, limit, filters: req.query });
  });

  app.get("/merchant/fitness-center/client-database/", requireAuth, (req, res) => {
    const { page, limit, offset } = pageParams(req, 50);
    const appFilter = req.query.app === "1" ? " AND c.app_installed=1" : "";
    const { rows, total } = listClients(db(), {
      branchId: req.user.branch_id,
      search: String(req.query.q || ""),
      status: String(req.query.status || ""),
      limit,
      offset
    });
    res.render("pages/client-database.ejs", { title: "Client DataBase", rows, total, page, limit, filters: req.query });
  });

  app.get("/fitness-center/customer/basic-information/", requireAuth, (req, res) => {
    res.render("pages/member-form.ejs", {
      title: "Add Member",
      quick: false,
      action: "/fitness-center/customer/basic-information/",
      ...lookups(db()),
      services: lookups(db()).services,
      sources: SOURCES,
      employment: EMPLOYMENT,
      tags: TAGS,
      today: todayISO(),
      record: {}
    });
  });

  app.get("/fitness-center/customer-basic/basic-information/", requireAuth, (req, res) => {
    res.render("pages/member-form.ejs", {
      title: "Add Quick Member",
      quick: true,
      action: "/fitness-center/customer-basic/basic-information/",
      ...lookups(db()),
      sources: SOURCES,
      employment: EMPLOYMENT,
      tags: TAGS,
      today: todayISO(),
      record: {}
    });
  });

  const createMember = (req, res) => {
    const data = { ...clientFormData(req.body), branchId: req.user.branch_id };
    let client;
    try {
      client = createClient(db(), data);
    } catch (error) {
      if (error.code === "DUPLICATE_PHONE") {
        return res.status(409).render("pages/duplicate-client.ejs", {
          title: "Member already exists",
          existing: error.client,
          phone: data.phone
        });
      }
      throw error;
    }
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "client.create", entity: "client", entityId: client.id, details: { code: client.code } });
    const planId = Number(req.body.plan_id);
    if (planId) {
      const plan = db().prepare("SELECT * FROM membership_plans WHERE id=?").get(planId);
      const startDate = req.body.start_date || todayISO();
      createSubscriptionWithPayment(db(), {
        branchId: req.user.branch_id,
        clientId: client.id,
        planId,
        trainerId: data.assignedTrainerId,
        startDate,
        basePrice: rupeesToPaise(req.body.base_price) || plan.price_paise,
        sellingPrice: rupeesToPaise(req.body.selling_price) || plan.discount_price_paise || plan.price_paise,
        discount: rupeesToPaise(req.body.discount),
        cgst: rupeesToPaise(req.body.cgst),
        sgst: rupeesToPaise(req.body.sgst),
        receivedAmount: req.body.received_amount === "" ? 0 : rupeesToPaise(req.body.received_amount),
        paymentMode: req.body.payment_mode || "Cash",
        invoiceDate: req.body.invoice_date || startDate,
        billRepId: req.user.id,
        createdBy: req.user.id
      });
      return res.redirect(flash(`/fitness-center/customer/Customer-${client.id}/?tab=subscriptions`, `Member ${client.code} created with an active membership.`));
    }
    res.redirect(flash(`/fitness-center/customer/Customer-${client.id}/`, `Member ${client.code} saved as an enquiry. Assign a membership to activate them.`));
  };
  app.post("/fitness-center/customer/basic-information/", requireAuth, createMember);
  app.post("/fitness-center/customer-basic/basic-information/", requireAuth, createMember);

  app.get("/fitness-center/customer/:code/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    const client = getClient(db(), id);
    if (!client || client.branch_id !== req.user.branch_id) {
      return res.status(404).render("pages/error.ejs", { title: "Member not found", message: "That member code does not exist in this branch." });
    }
    const tab = String(req.query.tab || "information");
    const subscriptions = db()
      .prepare(
        `SELECT s.*, p.name AS plan_name, p.tenure_unit, p.tenure_value, u.name AS trainer_name,
          (SELECT COALESCE(SUM(pa.amount_paise),0) FROM payments pa WHERE pa.subscription_id=s.id AND pa.status!='cancelled') AS paid_paise
         FROM subscriptions s JOIN membership_plans p ON p.id=s.plan_id LEFT JOIN users u ON u.id=s.trainer_id
         WHERE s.client_id=? ORDER BY s.start_date DESC, s.id DESC`
      )
      .all(client.id)
      .map((s) => ({ ...s, balance_paise: Math.max(0, s.total_amount_paise - s.paid_paise) }));
    const payments = db().prepare("SELECT * FROM payments WHERE client_id=? ORDER BY paid_at DESC, id DESC").all(client.id);
    const attendance = attendanceForClient(db(), client.id, { limit: 60 });
    const followups = db().prepare("SELECT f.*, u.name AS assigned_name FROM followups f LEFT JOIN users u ON u.id=f.assigned_to WHERE f.client_id=? ORDER BY f.due_date DESC, f.id DESC").all(client.id);
    const documents = db().prepare("SELECT d.*, u.name AS uploaded_name FROM documents d LEFT JOIN users u ON u.id=d.uploaded_by WHERE d.client_id=? ORDER BY d.id DESC").all(client.id);
    const referrals = db().prepare("SELECT * FROM clients WHERE referral_client_id=? ORDER BY id DESC").all(client.id);
    const medical = {};
    for (const row of db().prepare("SELECT * FROM client_medical WHERE client_id=?").all(client.id)) medical[row.question_key] = row;
    const medicalNotes = medical.notes?.notes || "";
    const workouts = db().prepare("SELECT cw.*, w.name FROM client_workouts cw JOIN workout_plans w ON w.id=cw.workout_plan_id WHERE cw.client_id=? ORDER BY cw.id DESC").all(client.id);
    const diets = db().prepare("SELECT cd.*, d.name FROM client_diets cd JOIN diet_plans d ON d.id=cd.diet_plan_id WHERE cd.client_id=? ORDER BY cd.id DESC").all(client.id);
    const workoutPlans = db().prepare("SELECT id, name FROM workout_plans WHERE active=1 ORDER BY name").all();
    const dietPlans = db().prepare("SELECT id, name FROM diet_plans WHERE active=1 ORDER BY name").all();
    const appointments = db().prepare("SELECT a.*, u.name AS staff_name FROM appointments a LEFT JOIN users u ON u.id=a.handled_by WHERE a.client_id=? ORDER BY a.date DESC, a.start_time DESC LIMIT 30").all(client.id);
    const active = subscriptions.find((s) => s.status === "active" && s.end_date >= todayISO());
    res.render("pages/member-profile.ejs", {
      title: `${client.first_name} ${client.last_name || ""}`.trim(),
      client,
      tab,
      subscriptions,
      payments,
      attendance,
      followups,
      documents,
      referrals,
      medical,
      medicalNotes,
      medicalQuestions: MEDICAL_QUESTIONS,
      workouts,
      diets,
      workoutPlans,
      dietPlans,
      appointments,
      active,
      plans: lookups(db()).plans,
      trainers: lookups(db()).trainers,
      clients: db().prepare("SELECT id, code, first_name, last_name, phone FROM clients WHERE branch_id=? AND id != ? ORDER BY first_name LIMIT 300").all(req.user.branch_id, client.id),
      today: todayISO()
    });
  });

  app.get("/fitness-center/customer/:code/edit/", requireAuth, (req, res) => {
    const client = getClient(db(), clientIdFromCode(req.params.code));
    if (!client) return res.status(404).render("pages/error.ejs", { title: "Member not found", message: "That member does not exist." });
    res.render("pages/member-form.ejs", {
      title: "Edit Member",
      quick: false,
      action: `/fitness-center/customer/Customer-${client.id}/edit/`,
      ...lookups(db()),
      sources: SOURCES,
      employment: EMPLOYMENT,
      tags: TAGS,
      today: todayISO(),
      record: {
        ...client,
        customer_first_name: client.first_name,
        customer_last_name: client.last_name,
        mobileNo: client.phone,
        alternate_mobileNo: client.alt_phone,
        created_by: client.client_rep_id,
        assign_trainer_select: client.assigned_trainer_id,
        source_promo: client.source_promo,
        cust_id: client.referral_client_id ? `Customer-${client.referral_client_id}` : "",
        em_first_name: client.emergency?.name || "",
        em_mobile: client.emergency?.phone || "",
        em_email: client.emergency?.email || "",
        relationship: client.emergency?.relationship || ""
      }
    });
  });

  app.post("/fitness-center/customer/:code/edit/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    const data = clientFormData(req.body);
    updateClient(db(), id, data);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "client.update", entity: "client", entityId: id, details: {} });
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/`, "Member details updated."));
  });

  app.post("/fitness-center/customer/:code/check-in/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    try {
      checkIn(db(), { clientId: id, branchId: req.user.branch_id, at: new Date().toISOString(), source: "manual", createdBy: req.user.id });
      res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=attendance`, "Member checked in."));
    } catch (error) {
      res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=attendance`, error.message, "error"));
    }
  });

  app.post("/fitness-center/customer/:code/notify/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    const client = getClient(db(), id);
    db().prepare("INSERT INTO messages (branch_id, channel, client_id, recipient, subject, body, status, provider, created_by) VALUES (?, 'push', ?, ?, ?, ?, 'queued', 'local', ?)").run(
      req.user.branch_id, id, client.phone, String(req.body.title || "Notification"), String(req.body.body || ""), req.user.id
    );
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "message.notify", entity: "client", entityId: id, details: {} });
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/`, "Notification queued in the local outbox."));
  });

  app.post("/fitness-center/customer/:code/whatsapp/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    const client = getClient(db(), id);
    db().prepare("INSERT INTO messages (branch_id, channel, client_id, recipient, subject, body, status, provider, created_by) VALUES (?, 'whatsapp', ?, ?, 'WhatsApp message', ?, 'simulated', 'local', ?)").run(
      req.user.branch_id, id, client.phone, String(req.body.body || ""), req.user.id
    );
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/`, "WhatsApp message recorded in the outbox (channel not configured, marked simulated)."));
  });

  app.post("/fitness-center/customer/:code/medical/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    const save = db().prepare("INSERT INTO client_medical (client_id, question_key, answer, notes) VALUES (?, ?, ?, ?) ON CONFLICT(client_id, question_key) DO UPDATE SET answer=excluded.answer, notes=excluded.notes");
    for (const [key] of MEDICAL_QUESTIONS) save.run(id, key, req.body[key] ? 1 : 0, req.body.notes || null);
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=information`, "Medical history saved."));
  });

  app.post("/fitness-center/customer/:code/workout/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    if (req.body.workout_plan_id) {
      db().prepare("INSERT INTO client_workouts (client_id, workout_plan_id, assigned_by) VALUES (?, ?, ?)").run(id, Number(req.body.workout_plan_id), req.user.id);
    }
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=workout`, "Workout plan assigned."));
  });

  app.post("/fitness-center/customer/:code/diet/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    if (req.body.diet_plan_id) {
      db().prepare("INSERT INTO client_diets (client_id, diet_plan_id, assigned_by) VALUES (?, ?, ?)").run(id, Number(req.body.diet_plan_id), req.user.id);
    }
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=workout`, "Diet plan assigned."));
  });

  app.post("/fitness-center/customer/:code/follow-up/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    addFollowUp(db(), {
      branchId: req.user.branch_id,
      clientId: id,
      enquiryId: Number(req.body.enquiry_id) || null,
      type: req.body.type || "Enquiry",
      assignedTo: Number(req.body.assigned_to) || req.user.id,
      response: req.body.response,
      convertibility: req.body.convertibility,
      dueDate: req.body.due_date || todayISO(),
      contactType: req.body.contact_type || "Phone",
      notes: req.body.notes,
      createdBy: req.user.id
    });
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=followups`, "Follow-up scheduled."));
  });

  app.post("/fitness-center/customer/:code/documents/", requireAuth, upload.single("document"), (req, res) => {
    const id = clientIdFromCode(req.params.code);
    if (!req.file) return res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=documents`, "Choose a JPG, PNG, WebP or PDF file up to 5 MB.", "error"));
    db().prepare("INSERT INTO documents (client_id, name, path, uploaded_by) VALUES (?, ?, ?, ?)").run(id, req.body.name || req.file.originalname, `/static/uploads/${req.file.filename}`, req.user.id);
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=documents`, "Document uploaded."));
  });

  app.post("/fitness-center/customer/:code/documents/:docId/delete/", requireAuth, (req, res) => {
    const id = clientIdFromCode(req.params.code);
    db().prepare("DELETE FROM documents WHERE id=? AND client_id=?").run(req.params.docId, id);
    res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=documents`, "Document removed."));
  });

  const subscriptionAction = (handler) => (req, res) => {
    const id = clientIdFromCode(req.params.code);
    try {
      handler(req);
      res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=subscriptions`, "Subscription updated."));
    } catch (error) {
      res.redirect(flash(`/fitness-center/customer/Customer-${id}/?tab=subscriptions`, error.message, "error"));
    }
  };

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/freeze/",
    requireAuth,
    subscriptionAction((req) =>
      freezeSubscription(db(), {
        subscriptionId: Number(req.params.sid),
        fromDate: req.body.from_date,
        toDate: req.body.to_date,
        fee: rupeesToPaise(req.body.fee),
        reason: req.body.reason,
        createdBy: req.user.id
      })
    )
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/extend/",
    requireAuth,
    subscriptionAction((req) =>
      extendSubscription(db(), {
        subscriptionId: Number(req.params.sid),
        days: Number(req.body.days),
        amount: rupeesToPaise(req.body.amount),
        fee: rupeesToPaise(req.body.fee),
        reason: req.body.reason,
        createdBy: req.user.id
      })
    )
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/change/",
    requireAuth,
    subscriptionAction((req) =>
      changeSubscriptionPlan(db(), {
        subscriptionId: Number(req.params.sid),
        newPlanId: Number(req.body.new_plan_id),
        type: req.body.change_type === "downgrade" ? "downgrade" : "upgrade",
        amount: rupeesToPaise(req.body.amount),
        fee: rupeesToPaise(req.body.fee),
        endDate: req.body.end_date || null,
        reason: req.body.reason,
        createdBy: req.user.id
      })
    )
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/cancel/",
    requireAuth,
    subscriptionAction((req) =>
      cancelSubscription(db(), {
        subscriptionId: Number(req.params.sid),
        fromDate: req.body.from_date || todayISO(),
        refund: rupeesToPaise(req.body.refund),
        fee: rupeesToPaise(req.body.fee),
        reason: req.body.reason,
        createdBy: req.user.id
      })
    )
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/transfer/",
    requireAuth,
    subscriptionAction((req) => {
      const target = db().prepare("SELECT id FROM clients WHERE code=? AND branch_id=?").get(String(req.body.target_code || "").trim(), req.user.branch_id);
      if (!target) throw new Error("Target member code not found in this branch");
      transferSubscription(db(), {
        subscriptionId: Number(req.params.sid),
        toClientId: target.id,
        fee: rupeesToPaise(req.body.fee),
        reason: req.body.reason,
        createdBy: req.user.id
      });
    })
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/payment/",
    requireAuth,
    subscriptionAction((req) =>
      addPayment(db(), {
        subscriptionId: Number(req.params.sid),
        amount: rupeesToPaise(req.body.amount),
        mode: req.body.mode || "Cash",
        paidAt: req.body.paid_at || todayISO(),
        notes: req.body.notes,
        createdBy: req.user.id
      })
    )
  );

  app.post(
    "/fitness-center/customer/:code/subscription/:sid/renew/",
    requireAuth,
    subscriptionAction((req) => {
      const plan = db().prepare("SELECT * FROM membership_plans WHERE id=?").get(Number(req.body.plan_id));
      if (!plan) throw new Error("Choose a membership plan");
      const startDate = req.body.start_date || todayISO();
      createSubscriptionWithPayment(db(), {
        branchId: req.user.branch_id,
        clientId: clientIdFromCode(req.params.code),
        planId: plan.id,
        trainerId: Number(req.body.trainer_id) || null,
        startDate,
        basePrice: plan.price_paise,
        sellingPrice: rupeesToPaise(req.body.selling_price) || plan.discount_price_paise || plan.price_paise,
        discount: rupeesToPaise(req.body.discount),
        receivedAmount: rupeesToPaise(req.body.received_amount),
        paymentMode: req.body.payment_mode || "Cash",
        invoiceDate: startDate,
        billRepId: req.user.id,
        previousSubscriptionId: Number(req.params.sid),
        createdBy: req.user.id
      });
    })
  );

  app.get("/merchant/fitness-center/referals-client-database/", requireAuth, (req, res) => {
    const rows = db()
      .prepare(
        `SELECT c.*, r.first_name AS referrer_first, r.last_name AS referrer_last, r.code AS referrer_code
         FROM clients c LEFT JOIN clients r ON r.id=c.referral_client_id
         WHERE c.branch_id=? AND (c.referral_client_id IS NOT NULL OR c.referral_name IS NOT NULL OR c.referral_user_id IS NOT NULL)
         ORDER BY c.id DESC`
      )
      .all(req.user.branch_id);
    res.render("pages/referrals.ejs", { title: "Client Referrals", rows });
  });

  app.get("/merchant/fitness-center/customer-birthday/", requireAuth, (req, res) => {
    const month = String(req.query.month || todayISO().slice(5, 7)).padStart(2, "0");
    const rows = db()
      .prepare("SELECT * FROM clients WHERE branch_id=? AND substr(dob,6,2)=? ORDER BY substr(dob,9,2)")
      .all(req.user.branch_id, month);
    res.render("pages/birthdays.ejs", { title: "Members Birthday Listing", rows, month });
  });

  app.get("/merchant/fitness-center/birthdays/", (req, res) => res.redirect("/merchant/fitness-center/customer-birthday/"));
  app.get("/merchant/fitness-center/client-anniversaries/", requireAuth, (req, res) => {
    const month = String(todayISO().slice(5, 7));
    const rows = db()
      .prepare("SELECT * FROM clients WHERE branch_id=? AND substr(created_at,6,2)=? ORDER BY substr(created_at,9,2)")
      .all(req.user.branch_id, month);
    res.render("pages/anniversaries.ejs", { title: "Client Anniversaries", rows, month });
  });

  app.get("/merchant/fitness-centers/other-branch-member/", requireAuth, (req, res) => {
    const rows = db()
      .prepare(
        `SELECT c.*, b.name AS branch_name FROM clients c JOIN branches b ON b.id=c.branch_id
         WHERE c.branch_id != ? ORDER BY b.name, c.first_name LIMIT 200`
      )
      .all(req.user.branch_id);
    res.render("pages/other-branch.ejs", { title: "Other Branch Members", rows, branches: db().prepare("SELECT * FROM branches ORDER BY name").all() });
  });
}

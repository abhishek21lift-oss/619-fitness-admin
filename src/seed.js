import { hashPassword } from "./lib/passwords.js";
import { planEndDate } from "./lib/dates.js";

export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "admin123";

export function seedBase(db, { today = "2026-11-05" } = {}) {
  const existing = db.prepare("SELECT id FROM branches LIMIT 1").get();
  if (existing) return existingIds(db);

  const branch = db.prepare(
    `INSERT INTO branches (name, code, address1, city, state, pincode, phone, email, currency, timezone, settings_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'Asia/Kolkata', ?)`
  ).run(
    "619 Fitness Studio (Kalyanpur)",
    "619FS",
    "Kalyanpur Main Road",
    "Kanpur",
    "Uttar Pradesh",
    "208017",
    "+91 8004136135",
    "hello@619fitness.local",
    JSON.stringify({ cgst_rate: 0, sgst_rate: 0, expiring_days: 7, freeze_max_days: 30 })
  );
  const branchId = Number(branch.lastInsertRowid);

  const password = hashPassword(DEMO_PASSWORD);
  const addUser = db.prepare(
    `INSERT INTO users (branch_id, role, employee_type, name, email, password_hash, phone, dob, gender, designation, permissions_json, salary_paise, salary_period)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const ownerId = Number(addUser.run(branchId, "owner", "Owner", "Abhishek Katiyar", "admin@ydl.local", password, "8004136135", "1990-01-15", "Male", "Owner", JSON.stringify({ all: true }), 0, "month").lastInsertRowid);
  const trainerId = Number(addUser.run(branchId, "trainer", "Personal Trainer", "Narayan Chandel", "narayan@ydl.local", password, "9876500001", "1992-06-10", "Male", "Personal Trainer", JSON.stringify({ clients: "assigned", batches: true, workouts: true, diets: true, appointments: true }), 3500000, "month").lastInsertRowid);
  const trainer2Id = Number(addUser.run(branchId, "trainer", "Head Trainer / Nutritionist", "Riya Singh", "riya@ydl.local", password, "9876500002", "1994-03-22", "Female", "Head Trainer", JSON.stringify({ clients: "assigned", batches: true, workouts: true, diets: true, appointments: true }), 4200000, "month").lastInsertRowid);
  const deskId = Number(addUser.run(branchId, "front_desk", "Front Desk Executive", "Sonam Katiyar", "sonam@ydl.local", password, "9876500003", "1996-09-05", "Female", "Front Desk Executive", JSON.stringify({ clients: true, billing: true, attendance: true, appointments: true }), 2200000, "month").lastInsertRowid);

  const addService = db.prepare("INSERT INTO services (branch_id, name, category) VALUES (?, ?, ?)");
  const weightId = Number(addService.run(branchId, "Weight Training", "Fitness").lastInsertRowid);
  const ptId = Number(addService.run(branchId, "Personal Training / Nutrition", "Personal Training").lastInsertRowid);

  const addPlan = db.prepare(
    `INSERT INTO membership_plans
      (branch_id, name, description, category, categories_json, tenure_value, tenure_unit, freeze_days, weekly_class_limit, is_free_trial, price_paise, discount_price_paise, total_price_paise, sequence, terms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const planId = Number(addPlan.run(branchId, "Bronze - 1 Month", "Monthly gym membership", "Weight Training", JSON.stringify([weightId]), 1, "months", 0, 0, 0, 200000, 200000, 200000, 1, "Membership is non-transferable without approval.").lastInsertRowid);
  const goldPlanId = Number(addPlan.run(branchId, "Gold Membership", "Three month membership with classes", "Weight Training", JSON.stringify([weightId]), 3, "months", 7, 4, 0, 450000, 450000, 450000, 2, "Freeze up to 7 days.").lastInsertRowid);
  const diamondPlanId = Number(addPlan.run(branchId, "Diamond Plan", "Annual membership", "Weight Training", JSON.stringify([weightId, ptId]), 12, "months", 15, 6, 0, 1200000, 1200000, 1200000, 3, "Annual plan. Includes quarterly fitness assessment.").lastInsertRowid);
  const trialPlanId = Number(addPlan.run(branchId, "Demo - 1 Day", "One day trial", "Weight Training", JSON.stringify([weightId]), 1, "days", 0, 0, 1, 0, 0, 0, 4, "Trial valid for one day.").lastInsertRowid);

  const addSlot = db.prepare("INSERT INTO batch_slots (batch_id, weekday, start_time, end_time, gender) VALUES (?, ?, ?, ?, ?)");
  const batch = db.prepare(
    "INSERT INTO batches (branch_id, name, info, capacity, room, trainer_id, service_id, start_date, gender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unisex')"
  ).run(branchId, "Morning Strength", "Strength and conditioning batch", 20, "Main Floor", trainerId, weightId, today);
  const batchId = Number(batch.lastInsertRowid);
  for (const weekday of [1, 3, 5]) addSlot.run(batchId, weekday, "06:00", "07:00", "unisex");

  const settings = db.prepare("INSERT INTO settings (branch_id, key, value) VALUES (?, ?, ?)");
  for (const [key, value] of Object.entries({
    cgst_rate: "0",
    sgst_rate: "0",
    expiring_days: "7",
    freeze_max_days: "30",
    receipt_prefix: "RCPT",
    invoice_prefix: "INV",
    support_email: "support@yourdigitallift.local",
    support_phone: "+91 8004136135"
  })) settings.run(branchId, key, value);

  return {
    branchId,
    ownerId,
    trainerId,
    trainer2Id,
    deskId,
    planId,
    goldPlanId,
    diamondPlanId,
    trialPlanId,
    weightId,
    ptId,
    batchId,
    today
  };
}

function existingIds(db) {
  const branchId = db.prepare("SELECT id FROM branches ORDER BY id LIMIT 1").get().id;
  const getUser = (email) => db.prepare("SELECT id FROM users WHERE email=?").get(email)?.id;
  const planId = db.prepare("SELECT id FROM membership_plans ORDER BY id LIMIT 1").get()?.id;
  const goldPlanId = db.prepare("SELECT id FROM membership_plans ORDER BY id LIMIT 1 OFFSET 1").get()?.id;
  const diamondPlanId = db.prepare("SELECT id FROM membership_plans ORDER BY id LIMIT 1 OFFSET 2").get()?.id;
  const trialPlanId = db.prepare("SELECT id FROM membership_plans ORDER BY id LIMIT 1 OFFSET 3").get()?.id;
  return {
    branchId,
    ownerId: getUser("admin@ydl.local"),
    trainerId: getUser("narayan@ydl.local"),
    trainer2Id: getUser("riya@ydl.local"),
    deskId: getUser("sonam@ydl.local"),
    planId,
    goldPlanId,
    diamondPlanId,
    trialPlanId,
    weightId: db.prepare("SELECT id FROM services ORDER BY id LIMIT 1").get()?.id,
    ptId: db.prepare("SELECT id FROM services ORDER BY id LIMIT 1 OFFSET 1").get()?.id,
    batchId: db.prepare("SELECT id FROM batches ORDER BY id LIMIT 1").get()?.id
  };
}

export { planEndDate };

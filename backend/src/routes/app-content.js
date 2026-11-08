import { requireAuth } from "../auth.js";
import { mountCrud } from "./_crud.js";
import { audit } from "../lib/audit.js";
import { flash } from "./_helpers.js";
import { getSetting } from "../services/dashboard.js";

function putSetting(db, branchId, key, value) {
  db.prepare(
    "INSERT INTO settings (branch_id, key, value) VALUES (?, ?, ?) ON CONFLICT(branch_id, key) DO UPDATE SET value=excluded.value"
  ).run(branchId, key, value);
}

function jsonSetting(db, branchId, key, fallback = {}) {
  try {
    return { ...fallback, ...JSON.parse(getSetting(db, branchId, key, "{}")) };
  } catch {
    return fallback;
  }
}

const PERMISSIONS = [
  ["online_training", "Enable Online Training", 0],
  ["workout_analysis", "Enable Workout Analysis", 1],
  ["cardio_analysis", "Enable Cardio Analysis", 1],
  ["volume_graph", "Enable Volume Graph", 1],
  ["personal_training", "Enable Personal Training", 1],
  ["qr_code", "Enable QR Code", 1],
  ["diet_plan", "Enable Diet Plan", 1],
  ["workout_plan", "Enable Workout Plan", 1],
  ["parq_form", "Enable PAR-Q Form", 1],
  ["recipes", "Enable Recipes", 1],
  ["batch_info", "Enable Batch Information", 1],
  ["appointments", "Enable Appointments", 1],
  ["live_traffic", "Gym Live Traffic", 1],
  ["show_diary", "Show Diary", 1],
  ["show_diary_video", "Show Diary Video", 1],
  ["freeze_memberships", "Enable Freezing Of Memberships", 1],
  ["add_food", "Can Add Food", 1],
  ["edit_meal", "Can Edit Meal", 1],
  ["calorie_breakdown", "Show Calories Breakdown", 1],
  ["book_appointment", "Can Book Appointment", 1],
  ["trainer_call", "Can Trainer Call", 1],
  ["whatsapp_trainer", "Can WhatsApp Trainer", 1],
  ["refer_friend", "Can Refer Friend", 1],
  ["sign_up", "Can Sign Up", 1],
  ["browse_plans", "Show Browse Plan Option", 1],
  ["slot_datewise_history", "Show Slot Datewise Order History", 1],
  ["cartnote_address", "Cart Note Address Support", 1],
  ["show_subscription_price", "Show Subscription Price", 1],
  ["community", "Enable Community", 1],
  ["challenges", "Enable Challenges", 1],
  ["leaderboard", "Enable Leaderboard", 1],
  ["wallet", "Enable Wallet", 1],
  ["store", "Enable Store", 1]
];

const MEASUREMENTS = [
  ["height", "Height"], ["weight", "Weight (kg)"], ["resting_heart_rate", "Resting Heart Rate"],
  ["body_fat", "General Body Fat"], ["blood_pressure", "Blood Pressure"], ["bmi", "BMI"], ["bmr", "BMR"],
  ["visceral_fat", "Visceral Fat"], ["subcutaneous_fat", "Subcutaneous Fat"], ["metabolic_age", "Body Metabolic Age"],
  ["muscle_mass", "Muscle Mass"], ["knees", "Knees"], ["calves", "Calves"], ["upper_arm", "Upper Arm"],
  ["forearm", "Forearm"], ["neck", "Neck"], ["shoulder", "Shoulder"], ["upper_abdomen", "Upper Abdomen"],
  ["lower_abdomen", "Lower Abdomen"], ["wrist", "Wrist"], ["bust", "Bust"], ["chest", "Chest"],
  ["waist", "Waist"], ["hips", "Hips"], ["midway", "Midway"], ["thighs", "Thighs"],
  ["deviation_note", "Deviation Note"], ["image", "Image"], ["image_two", "Image Two"], ["image_three", "Image Three"]
];

const SOCIAL_DEFAULTS = {
  facebook: "", instagram: "", twitter: "", youtube: "", video: "", linkedin: "", whatsapp: ""
};

export default function appContentRoutes(app) {
  const db = () => app.locals.db;

  mountCrud(app, {
    listPath: "/fitness-center-categories/",
    createPath: "/fitness-center-categories/new/",
    editBase: "/fitness-center-categories",
    table: "services",
    title: "Services List",
    singular: "Service",
    description: "Services members can pick when joining and that plans can include.",
    searchColumns: ["name", "category"],
    columns: [
      { key: "name", label: "Service name" },
      { key: "category", label: "Category" },
      { key: "active", label: "Shown in app", type: "boolean" }
    ],
    fields: [
      { name: "name", label: "Service name", required: true },
      { name: "category", label: "Category", placeholder: "Fitness, Personal Training, Nutrition" },
      { name: "active", label: "Show in app", type: "checkbox", default: 1, hint: "Members can choose this service" }
    ]
  });

  const assetCrud = (config) =>
    mountCrud(app, {
      table: "content_assets",
      branchScoped: true,
      description: config.description,
      searchColumns: ["title", "body"],
      softDelete: false,
      ...config,
      insertDefaults: { type: config.type, ...(config.insertDefaults || {}) },
      baseWhere: `type='${config.type}'`
    });

  assetCrud({
    type: "gallery",
    listPath: "/merchant/gallery/gallery-list/",
    createPath: "/fitness-center/gallery/basic-information/",
    editBase: "/merchant/gallery/gallery-list",
    title: "Gallery List",
    singular: "Gallery image",
    description: "Images shown in the member app gallery.",
    columns: [
      { key: "title", label: "Title" },
      { key: "image", label: "Image URL" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Added", type: "date" }
    ],
    fields: [
      { name: "title", label: "Gallery title", required: true },
      { name: "image", label: "Image URL", placeholder: "/static/... or https://..." },
      { name: "body", label: "Caption", type: "textarea" },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Show in the member app" }
    ]
  });

  assetCrud({
    type: "banner",
    listPath: "/merchant/banner/banner-list/",
    createPath: "/fitness-center/banner/basic-information/",
    editBase: "/merchant/banner/banner-list",
    title: "Banner List",
    singular: "Banner",
    description: "Home-screen banners in the member app.",
    columns: [
      { key: "title", label: "Banner name" },
      { key: "body", label: "Website URL" },
      { key: "sort_order", label: "Order" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "title", label: "Banner name", required: true },
      { name: "image", label: "Image URL", placeholder: "/static/... or https://..." },
      { name: "body", label: "Website URL", placeholder: "https://..." },
      { name: "sort_order", label: "Display order", type: "number", default: 0 },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Show in the member app" }
    ]
  });

  assetCrud({
    type: "action",
    listPath: "/merchant/action-item-list/",
    createPath: "/fitness-center/action/action-item/",
    editBase: "/merchant/action-item-list",
    title: "Action List",
    singular: "Action item",
    description: "Shortcut tiles on the member app home screen.",
    columns: [
      { key: "title", label: "Item name" },
      { key: "image", label: "Icon URL" },
      { key: "body", label: "Link" },
      { key: "sort_order", label: "Order" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "title", label: "Action item name", required: true },
      { name: "image", label: "Icon URL" },
      { name: "body", label: "Link or target", placeholder: "/member/... or https://..." },
      { name: "sort_order", label: "Display order", type: "number", default: 0 },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Show on the app home screen" }
    ]
  });

  assetCrud({
    type: "quick_action",
    listPath: "/merchant/quick-action-item-list/",
    createPath: "/fitness-center/action/quick-action-item/",
    editBase: "/merchant/quick-action-item-list",
    title: "Quick Action Item List",
    singular: "Quick action",
    description: "Compact quick actions shown on the member app home screen.",
    columns: [
      { key: "title", label: "Item name" },
      { key: "body", label: "Link" },
      { key: "sort_order", label: "Order" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "title", label: "Quick action name", required: true },
      { name: "image", label: "Icon URL" },
      { name: "body", label: "Link or target" },
      { name: "sort_order", label: "Display order", type: "number", default: 0 },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Show in the quick action row" }
    ]
  });

  assetCrud({
    type: "recipe",
    listPath: "/fitness-center/workout/recipe-list/",
    createPath: "/fitness-center/workout/recipe-list/new/",
    editBase: "/fitness-center/workout/recipe-list",
    title: "Recipe Listing",
    singular: "Recipe",
    description: "Recipes available to members and trainers.",
    columns: [
      { key: "title", label: "Recipe name" },
      { key: "body", label: "Ingredients and method" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "title", label: "Recipe name", required: true },
      { name: "body", label: "Ingredients and method", type: "textarea" },
      { name: "image", label: "Image URL" },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Visible to members" }
    ]
  });

  assetCrud({
    type: "client_recipe",
    listPath: "/fitness-center/workout/client-recipe-list/",
    createPath: "/fitness-center/workout/client-recipe-list/new/",
    editBase: "/fitness-center/workout/client-recipe-list",
    title: "Verify Client Diet Recipe",
    singular: "Client recipe",
    description: "Recipes submitted by members. Edit a record to change its verified status.",
    canCreate: false,
    columns: [
      { key: "title", label: "Recipe name" },
      { key: "body", label: "Recipe" },
      { key: "active", label: "Verified", type: "boolean" },
      { key: "created_at", label: "Submitted", type: "date" }
    ],
    fields: [
      { name: "title", label: "Recipe name", required: true },
      { name: "body", label: "Recipe", type: "textarea" },
      { name: "image", label: "Image URL" },
      { name: "active", label: "Verified", type: "checkbox", hint: "Approved for the app" }
    ]
  });

  assetCrud({
    type: "diet_food",
    listPath: "/diet/master-diet-item/",
    createPath: "/diet/master-diet-item/new/",
    editBase: "/diet/master-diet-item",
    title: "Verify Diet Food Listing",
    singular: "Diet food",
    description: "Master food items. Edit a record to verify it for the diet planner.",
    canCreate: false,
    columns: [
      { key: "title", label: "Item name" },
      { key: "body", label: "Nutrition details" },
      { key: "active", label: "Verified", type: "boolean" },
      { key: "created_at", label: "Added", type: "date" }
    ],
    fields: [
      { name: "title", label: "Item name", required: true },
      { name: "body", label: "Quantity and nutrition", type: "textarea" },
      { name: "active", label: "Verified", type: "checkbox", hint: "Approved for diet plans" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-center/workout-plan/workout-plan-list/",
    createPath: "/fitness-center/workout-plan/workout-plan-list/new/",
    editBase: "/fitness-center/workout-plan/workout-plan-list",
    table: "workout_plans",
    title: "My Workout Plans",
    singular: "Workout plan",
    description: "Workout templates that trainers can assign to members.",
    searchColumns: ["name", "goal", "level"],
    columns: [
      { key: "name", label: "Plan name" },
      { key: "goal", label: "Goal" },
      { key: "level", label: "Level" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "name", label: "Plan name", required: true },
      { name: "goal", label: "Goal", placeholder: "Weight loss, strength, general fitness" },
      { name: "level", label: "Level", type: "select", options: ["Beginner", "Intermediate", "Advanced"] },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Available to trainers" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-center/workout-plan/diet-plan-list/",
    createPath: "/fitness-center/workout-plan/diet-plan-list/new/",
    editBase: "/fitness-center/workout-plan/diet-plan-list",
    table: "diet_plans",
    title: "My Diet Plans",
    singular: "Diet plan",
    description: "Diet templates that trainers can assign to members.",
    searchColumns: ["name"],
    columns: [
      { key: "name", label: "Plan name" },
      { key: "calories", label: "Calories" },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "name", label: "Plan name", required: true },
      { name: "calories", label: "Daily calories", type: "number", default: 0 },
      { name: "active", label: "Published", type: "checkbox", default: 1, hint: "Available to trainers" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-center/exercise/exercise-list/",
    createPath: "/fitness-center/exercise/exercise-list/new/",
    editBase: "/fitness-center/exercise/exercise-list",
    table: "exercises",
    title: "Exercise List",
    singular: "Exercise",
    description: "Exercise library used in workout plans.",
    searchColumns: ["name", "muscle_group", "equipment"],
    columns: [
      { key: "name", label: "Exercise name" },
      { key: "muscle_group", label: "Body part" },
      { key: "equipment", label: "Equipment" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "name", label: "Exercise name", required: true },
      { name: "muscle_group", label: "Body part" },
      { name: "equipment", label: "Equipment" },
      { name: "media_url", label: "Media URL" },
      { name: "active", label: "Included in app", type: "checkbox", default: 1, hint: "Visible to trainers" }
    ]
  });

  // ---------- On/off permissions ----------
  app.get("/fitness-center/app/permission/", requireAuth, (req, res) => {
    const saved = jsonSetting(db(), req.user.branch_id, "app_permissions", {});
    const values = Object.fromEntries(PERMISSIONS.map(([key, , fallback]) => [key, saved[key] ?? fallback]));
    res.render("pages/app-permissions.ejs", {
      title: "On/Off Permission",
      permissions: PERMISSIONS,
      values,
      foodType: saved.food_type || "All",
      trainerPrefix: saved.trainer_prefix || "Coach",
      customerPrefix: saved.customer_prefix || "Member"
    });
  });
  app.post("/fitness-center/app/permission/", requireAuth, (req, res) => {
    const next = {};
    for (const [key] of PERMISSIONS) next[key] = req.body[key] ? 1 : 0;
    next.food_type = ["All", "Vegetarian", "Non-Vegetarian"].includes(req.body.food_type) ? req.body.food_type : "All";
    next.trainer_prefix = String(req.body.trainer_prefix || "").trim();
    next.customer_prefix = String(req.body.customer_prefix || "").trim();
    putSetting(db(), req.user.branch_id, "app_permissions", JSON.stringify(next));
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "app.permissions", entity: "settings", details: {} });
    res.redirect(flash("/fitness-center/app/permission/", "App permissions saved."));
  });

  // ---------- Social links ----------
  app.get("/fitness-center/app/social-link/", requireAuth, (req, res) => {
    res.render("pages/social-links.ejs", { title: "Add Social Links & QR", settings: jsonSetting(db(), req.user.branch_id, "social_links", SOCIAL_DEFAULTS) });
  });
  app.post("/fitness-center/app/social-link/", requireAuth, (req, res) => {
    const next = {};
    for (const key of Object.keys(SOCIAL_DEFAULTS)) next[key] = String(req.body[key] || "").trim();
    putSetting(db(), req.user.branch_id, "social_links", JSON.stringify(next));
    res.redirect(flash("/fitness-center/app/social-link/", "Social links saved."));
  });

  // ---------- Measurement settings ----------
  app.get("/fitness-centers/measurement_settings/", requireAuth, (req, res) => {
    const saved = jsonSetting(db(), req.user.branch_id, "measurement_settings", {});
    const values = Object.fromEntries(MEASUREMENTS.map(([key], index) => [key, saved[key] || { enabled: 1, order: index + 1 }]));
    res.render("pages/measurements.ejs", { title: "Measurement Settings", measurements: MEASUREMENTS, values });
  });
  app.post("/fitness-centers/measurement_settings/", requireAuth, (req, res) => {
    const next = {};
    for (const [key] of MEASUREMENTS) {
      next[key] = {
        enabled: req.body[`enabled_${key}`] ? 1 : 0,
        order: Math.max(0, Number(req.body[`order_${key}`]) || 0)
      };
    }
    putSetting(db(), req.user.branch_id, "measurement_settings", JSON.stringify(next));
    res.redirect(flash("/fitness-centers/measurement_settings/", "Measurement settings saved."));
  });

  // ---------- Challenges ----------
  mountCrud(app, {
    listPath: "/app-challenge/challenge-list/",
    createPath: "/app-challenge/basic-information/",
    editBase: "/app-challenge/challenge-list",
    table: "challenges",
    title: "Challenge List",
    singular: "Challenge",
    description: "Challenges members can join from the app.",
    searchColumns: ["title", "description"],
    columns: [
      { key: "title", label: "Challenge name" },
      { key: "start_date", label: "Start date", type: "date" },
      { key: "end_date", label: "End date", type: "date" },
      { key: "status", label: "Status", type: "badge" }
    ],
    fields: [
      { name: "title", label: "Challenge name", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "start_date", label: "Start date", type: "date", required: true },
      { name: "end_date", label: "End date", type: "date", required: true },
      { name: "rules", label: "Terms and conditions", type: "textarea" },
      { name: "status", label: "Status", type: "select", options: ["draft", "active", "completed", "cancelled"] }
    ]
  });

  // ---------- Teams ----------
  mountCrud(app, {
    listPath: "/app-challenge/group/group-list/",
    createPath: "/app-challenge/group/group-basic-information/",
    editBase: "/app-challenge/group/group-list",
    table: "challenge_teams",
    title: "Team List",
    singular: "Team",
    branchScoped: false,
    description: "Teams created inside a challenge.",
    searchColumns: ["name"],
    columns: [
      { key: "name", label: "Team name" },
      { key: "challenge_id", label: "Challenge", value: (row) => db().prepare("SELECT title FROM challenges WHERE id=?").get(row.challenge_id)?.title || "—" },
      { key: "members", label: "Members", value: (row) => db().prepare("SELECT COUNT(*) AS n FROM challenge_members WHERE team_id=?").get(row.id).n }
    ],
    fields: [
      { name: "name", label: "Team name", required: true },
      {
        name: "challenge_id", label: "Challenge", type: "select", required: true,
        options: (database) => database.prepare("SELECT id AS value, title AS label FROM challenges ORDER BY id DESC").all()
      }
    ]
  });

  // ---------- Community moderation ----------
  app.get("/community/pending-home-page/", requireAuth, (req, res) => {
    const status = String(req.query.status || "pending");
    const allowed = ["pending", "approved", "declined", "all"];
    const active = allowed.includes(status) ? status : "pending";
    const where = ["p.branch_id=?"];
    const params = [req.user.branch_id];
    if (active !== "all") { where.push("p.status=?"); params.push(active); }
    const rows = db().prepare(
      `SELECT p.*, c.code AS client_code, c.first_name, c.last_name, c.phone
       FROM community_posts p LEFT JOIN clients c ON c.id=p.client_id
       WHERE ${where.join(" AND ")} ORDER BY p.id DESC LIMIT 200`
    ).all(...params);
    const counts = db().prepare(
      `SELECT status, COUNT(*) AS n FROM community_posts WHERE branch_id=? GROUP BY status`
    ).all(req.user.branch_id);
    res.render("pages/community.ejs", { title: "Community", rows, active, counts });
  });
  app.post("/community/pending-home-page/", requireAuth, (req, res) => {
    const action = String(req.body.action || "");
    if (action === "create") {
      const body = String(req.body.body || "").trim();
      if (!body) return res.redirect(flash("/community/pending-home-page/", "Write the post text.", "error"));
      db().prepare("INSERT INTO community_posts (branch_id, client_id, body, image, status, moderated_by) VALUES (?, NULL, ?, ?, 'approved', ?)").run(
        req.user.branch_id, body, String(req.body.image || "").trim() || null, req.user.id
      );
      audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "community.create", entity: "community_post", details: {} });
      return res.redirect(flash("/community/pending-home-page/?status=approved", "Post published."));
    }
    const id = Number(req.body.post_id) || 0;
    const post = db().prepare("SELECT * FROM community_posts WHERE id=? AND branch_id=?").get(id, req.user.branch_id);
    if (!post) return res.redirect(flash("/community/pending-home-page/", "Post not found.", "error"));
    if (action === "approve") {
      db().prepare("UPDATE community_posts SET status='approved', moderated_by=? WHERE id=?").run(req.user.id, post.id);
    } else if (action === "decline") {
      db().prepare("UPDATE community_posts SET status='declined', moderated_by=? WHERE id=?").run(req.user.id, post.id);
    } else if (action === "delete") {
      db().prepare("DELETE FROM community_posts WHERE id=?").run(post.id);
    }
    res.redirect(flash(`/community/pending-home-page/?status=${action === "delete" ? "all" : "pending"}`, `Post ${action === "delete" ? "deleted" : action + "d"}.`));
  });
}

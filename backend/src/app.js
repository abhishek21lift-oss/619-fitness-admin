import express from "express";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { csrfProtection, sessionMiddleware } from "./auth.js";
import { maintenanceMode } from "./maintenance.js";
import { registerHelpers } from "./format.js";
import apiRouter from "./api/index.js";
import authRoutes from "./routes/auth.js";
import dashboardRoutes from "./routes/dashboard.js";
import memberRoutes from "./routes/members.js";
import enquiryRoutes from "./routes/enquiries.js";
import billingRoutes from "./routes/billing.js";
import attendanceRoutes from "./routes/attendance.js";
import classRoutes from "./routes/classes.js";
import staffRoutes from "./routes/staff.js";
import appointmentRoutes from "./routes/appointments.js";
import reportRoutes from "./routes/reports.js";
import notificationRoutes from "./routes/notifications.js";
import settingsRoutes from "./routes/settings.js";
import appContentRoutes from "./routes/app-content.js";
import storeRoutes from "./routes/store.js";
import helpRoutes from "./routes/help.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(here, "..");
const frontendRoot = path.join(backendRoot, "..", "frontend");

export function createApp(db) {
  const app = express();
  app.locals.db = db;
  app.locals.navGroups = JSON.parse(fs.readFileSync(path.join(here, "nav.json"), "utf8"));

  app.set("view engine", "ejs");
  app.set("views", path.join(frontendRoot, "views"));
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
    next();
  });
  app.use("/static", express.static(path.join(frontendRoot, "public"), { maxAge: "1h" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(maintenanceMode());
  app.use(sessionMiddleware(db));
  app.use("/api/v1", apiRouter(db));
  app.use((req, res, next) => {
    res.locals.navGroups = app.locals.navGroups;
    res.locals.currency = "INR";
    res.locals.openFollowups = req.user
      ? db.prepare("SELECT COUNT(*) AS n FROM followups WHERE branch_id=? AND status='open' AND due_date <= date('now')").get(req.user.branch_id).n
      : 0;
    next();
  });
  app.use(csrfProtection);
  registerHelpers(app);

  authRoutes(app);
  dashboardRoutes(app);
  enquiryRoutes(app);
  billingRoutes(app);
  memberRoutes(app);
  attendanceRoutes(app);
  classRoutes(app);
  staffRoutes(app);
  appointmentRoutes(app);
  reportRoutes(app);
  notificationRoutes(app);
  settingsRoutes(app);
  appContentRoutes(app);
  storeRoutes(app);
  helpRoutes(app);

  app.use((req, res) => {
    res.status(404).render("pages/error.ejs", {
      title: "Page not found",
      message: `No screen exists at ${req.path}. Use the navigation to find the page you need.`
    });
  });

  app.use((error, req, res, next) => {
    console.error(error);
    if (res.headersSent) return next(error);
    res.status(500).render("pages/error.ejs", {
      title: "Something went wrong",
      message: "The request could not be completed. No partial changes were saved."
    });
  });

  return app;
}

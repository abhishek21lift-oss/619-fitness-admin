import express from "express";
import { attemptLogin, destroySession, loginSession, requireAuth } from "../auth.js";
import { hashPassword, verifyPassword } from "../lib/passwords.js";
import { audit } from "../lib/audit.js";

const attempts = new Map();

function throttled(key) {
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, since: now };
  if (now - entry.since > 5 * 60 * 1000) {
    entry.count = 0;
    entry.since = now;
  }
  return entry.count >= 10;
}

function recordFailure(key) {
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, since: now };
  if (now - entry.since > 5 * 60 * 1000) {
    entry.count = 0;
    entry.since = now;
  }
  entry.count += 1;
  attempts.set(key, entry);
}

export default function authRoutes(app) {
  app.get("/", (req, res) => res.redirect(req.user ? "/fitness-center/dashboard/" : "/fitness-center/login/"));

  app.get("/fitness-center/login/", (req, res) => {
    if (req.user) return res.redirect("/fitness-center/dashboard/");
    res.render("pages/login.ejs", { title: "Sign in", bodyClass: "login-body", next: String(req.query.next || "/fitness-center/dashboard/") });
  });

  app.post("/fitness-center/login/", (req, res) => {
    const email = String(req.body.email || "").trim();
    const password = String(req.body.password || "");
    const nextUrl = String(req.body.next || "/fitness-center/dashboard/");
    const safeNext = nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/fitness-center/dashboard/";
    const key = `${req.ip}:${email.toLowerCase()}`;
    if (throttled(key)) {
      return res.status(429).render("pages/login.ejs", {
        title: "Sign in",
        bodyClass: "login-body",
        next: safeNext,
        error: "Too many attempts. Wait a few minutes and try again.",
        email
      });
    }
    const user = attemptLogin(app.locals.db, email, password);
    if (!user) {
      recordFailure(key);
      audit(app.locals.db, { userId: null, action: "auth.login_failed", entity: "user", details: { email } });
      return res.status(401).render("pages/login.ejs", {
        title: "Sign in",
        bodyClass: "login-body",
        next: safeNext,
        error: "Email or password is incorrect.",
        email
      });
    }
    attempts.delete(key);
    destroySession(app.locals.db, req.sessionRaw);
    const session = loginSession(app.locals.db, res, user.id);
    audit(app.locals.db, { branchId: user.branch_id, userId: user.id, action: "auth.login", entity: "user", entityId: user.id, details: {} });
    res.redirect(safeNext || "/fitness-center/dashboard/");
  });

  app.post("/fitness-center/logout/", (req, res) => {
    const user = req.user;
    destroySession(app.locals.db, req.sessionRaw);
    res.clearCookie("ydl_session");
    if (user) audit(app.locals.db, { branchId: user.branch_id, userId: user.id, action: "auth.logout", entity: "user", entityId: user.id, details: {} });
    res.redirect("/fitness-center/login/?ok=" + encodeURIComponent("You have been signed out."));
  });

  app.get("/fitness-center/reset-password/", requireAuth, (req, res) => {
    res.render("pages/reset-password.ejs", { title: "Reset Password" });
  });

  app.post("/fitness-center/reset-password/", requireAuth, (req, res) => {
    const { current, password, confirm } = req.body;
    if (!verifyPassword(current, req.user.password_hash)) {
      return res.redirect("/fitness-center/reset-password/?error=" + encodeURIComponent("Current password is incorrect."));
    }
    if (String(password || "").length < 6) {
      return res.redirect("/fitness-center/reset-password/?error=" + encodeURIComponent("New password must be at least 6 characters."));
    }
    if (password !== confirm) {
      return res.redirect("/fitness-center/reset-password/?error=" + encodeURIComponent("New password and confirmation do not match."));
    }
    app.locals.db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(hashPassword(password), req.user.id);
    audit(app.locals.db, { branchId: req.user.branch_id, userId: req.user.id, action: "auth.password_change", entity: "user", entityId: req.user.id, details: {} });
    res.redirect("/fitness-center/dashboard/?ok=" + encodeURIComponent("Password updated."));
  });

  app.get("/merchant/fitness-centers/search/", requireAuth, async (req, res) => {
    const q = String(req.query.q || "").trim();
    let clients = [];
    if (q) {
      const like = `%${q}%`;
      clients = app.locals.db
        .prepare(
          `SELECT c.*, (SELECT end_date FROM subscriptions s WHERE s.client_id=c.id ORDER BY end_date DESC LIMIT 1) AS membership_end
           FROM clients c WHERE c.branch_id=? AND (c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.code LIKE ?)
           ORDER BY c.first_name LIMIT 40`
        )
        .all(req.user.branch_id, like, like, like, like, like);
    }
    res.render("pages/search.ejs", { title: "Search Results", q, clients });
  });
}

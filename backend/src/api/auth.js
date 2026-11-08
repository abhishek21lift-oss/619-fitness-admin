import { attemptLogin, destroySession, loginSession } from "../auth.js";
import { audit } from "../lib/audit.js";
import { clearFailures, isThrottled, recordFailure } from "../lib/login-throttle.js";
import { apiCsrf, apiRoute, jsonError, publicUser, requireApiAuth } from "./_helpers.js";

function currentBranch(db, user) {
  if (user) return db.prepare("SELECT * FROM branches WHERE id=?").get(user.branch_id);
  return db.prepare("SELECT * FROM branches ORDER BY id LIMIT 1").get();
}

export default function authApi(router, db) {
  router.get(
    "/auth/me",
    apiRoute((req, res) => {
      res.json({
        user: req.user ? publicUser(req.user) : null,
        branch: currentBranch(db, req.user),
        csrfToken: req.session.csrf_token
      });
    })
  );

  router.post(
    "/auth/login",
    apiCsrf,
    apiRoute((req, res) => {
      const email = String(req.body?.email || "").trim();
      const password = String(req.body?.password || "");
      const key = `${req.ip}:${email.toLowerCase()}`;

      if (isThrottled(key)) {
        return jsonError(res, 429, "TOO_MANY_ATTEMPTS", "Too many attempts. Wait a few minutes and try again.");
      }

      const user = attemptLogin(db, email, password);
      if (!user) {
        recordFailure(key);
        audit(db, { userId: null, action: "auth.login_failed", entity: "user", details: { email } });
        return jsonError(res, 401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
      }

      clearFailures(key);
      destroySession(db, req.sessionRaw);
      const session = loginSession(db, res, user.id);
      audit(db, { branchId: user.branch_id, userId: user.id, action: "auth.login", entity: "user", entityId: user.id, details: {} });
      res.json({ user: publicUser(user), csrfToken: session.csrf });
    })
  );

  router.post(
    "/auth/logout",
    requireApiAuth,
    apiCsrf,
    apiRoute((req, res) => {
      const user = req.user;
      destroySession(db, req.sessionRaw);
      res.clearCookie("ydl_session");
      audit(db, { branchId: user.branch_id, userId: user.id, action: "auth.logout", entity: "user", entityId: user.id, details: {} });
      res.status(204).end();
    })
  );
}

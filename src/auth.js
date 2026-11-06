import { randomToken, sha256, verifyPassword } from "./lib/passwords.js";

export const SESSION_COOKIE = "ydl_session";
const SESSION_DAYS = 7;

export function parseCookies(header = "") {
  const out = {};
  for (const part of String(header).split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

export function createSession(db, userId = null, { days = SESSION_DAYS } = {}) {
  const raw = randomToken(32);
  const csrf = randomToken(24);
  const expires = new Date(Date.now() + days * 86400000).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)").run(
    sha256(raw),
    userId,
    csrf,
    expires
  );
  return { raw, csrf, expires };
}

export function getSession(db, rawToken) {
  if (!rawToken) return null;
  const session = db
    .prepare(
      `SELECT s.*, u.name AS user_name, u.email AS user_email, u.role AS user_role, u.branch_id AS user_branch_id
       FROM sessions s LEFT JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`
    )
    .get(sha256(rawToken));
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id=?").run(session.id);
    return null;
  }
  return session;
}

export function destroySession(db, rawToken) {
  if (rawToken) db.prepare("DELETE FROM sessions WHERE token_hash=?").run(sha256(rawToken));
}

export function sessionMiddleware(db) {
  return (req, res, next) => {
    let raw = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    let session = getSession(db, raw);
    let created = false;
    if (!session) {
      const newSession = createSession(db, null, { days: 1 });
      raw = newSession.raw;
      session = getSession(db, raw);
      created = true;
    }
    req.session = session;
    req.sessionRaw = raw;
    req.user = session.user_id
      ? db.prepare("SELECT * FROM users WHERE id=? AND is_active=1").get(session.user_id)
      : null;
    if (created) {
      res.cookie(SESSION_COOKIE, raw, {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 86400000,
        secure: false
      });
    }
    res.locals.currentUser = req.user;
    res.locals.csrfToken = session.csrf_token;
    res.locals.currentPath = req.path;
    res.locals.branch = req.user
      ? db.prepare("SELECT * FROM branches WHERE id=?").get(req.user.branch_id)
      : db.prepare("SELECT * FROM branches ORDER BY id LIMIT 1").get();
    res.locals.flash = {
      ok: typeof req.query.ok === "string" ? req.query.ok : "",
      error: typeof req.query.error === "string" ? req.query.error : ""
    };
    next();
  };
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    const next = encodeURIComponent(req.originalUrl || "/fitness-center/dashboard/");
    return res.redirect(`/fitness-center/login/?next=${next}`);
  }
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect("/fitness-center/login/");
    if (roles.includes(req.user.role) || req.user.role === "owner" || req.user.role === "admin") return next();
    return res.status(403).render("pages/error.ejs", {
      title: "Access denied",
      message: "You do not have permission to view this page."
    });
  };
}

export function verifyCsrf(req) {
  const token = req.body?._csrf || req.get("x-csrf-token");
  return Boolean(token && req.session?.csrf_token && token === req.session.csrf_token);
}

export function csrfProtection(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (verifyCsrf(req)) return next();
  return res.status(403).render("pages/error.ejs", {
    title: "Session expired",
    message: "The form expired or the security token was invalid. Go back, reload the page, and try again."
  });
}

export function attemptLogin(db, email, password) {
  const user = db.prepare("SELECT * FROM users WHERE email=? COLLATE NOCASE AND is_active=1").get(String(email || "").trim());
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  return user;
}

export function loginSession(db, res, userId) {
  const session = createSession(db, userId, { days: SESSION_DAYS });
  res.cookie(SESSION_COOKIE, session.raw, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: SESSION_DAYS * 86400000,
    secure: false
  });
  return session;
}

export function permissionsFor(user) {
  try {
    return JSON.parse(user?.permissions_json || "{}");
  } catch {
    return {};
  }
}

export function can(user, key) {
  if (!user) return false;
  if (["owner", "admin"].includes(user.role)) return true;
  const permissions = permissionsFor(user);
  return Boolean(permissions.all || permissions[key]);
}

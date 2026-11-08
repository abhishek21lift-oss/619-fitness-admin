import { verifyCsrf } from "../auth.js";

export function jsonError(res, status, code, message, fields) {
  return res.status(status).json({ error: { code, message, ...(fields ? { fields } : {}) } });
}

export function requireApiAuth(req, res, next) {
  if (!req.user) return jsonError(res, 401, "UNAUTHORIZED", "Sign in required.");
  next();
}

export function apiCsrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (verifyCsrf(req)) return next();
  return jsonError(res, 403, "CSRF_INVALID", "Security token missing or expired.");
}

export function apiRoute(fn) {
  return (req, res, next) => {
    try {
      return fn(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      if (error.code === "DUPLICATE_PHONE") {
        return jsonError(res, 409, "DUPLICATE_PHONE", error.message, { existingId: error.client?.id });
      }
      if (error.statusCode === 400) {
        return jsonError(res, 400, "VALIDATION_FAILED", error.message);
      }
      console.error(error);
      return jsonError(res, 500, "INTERNAL_ERROR", "The request could not be completed.");
    }
  };
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    branch_id: user.branch_id
  };
}

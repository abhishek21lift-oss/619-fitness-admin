import express from "express";
import authApi from "./auth.js";
import dashboardApi from "./dashboard.js";
import membersApi from "./members.js";
import { jsonError } from "./_helpers.js";

export default function apiRouter(db) {
  const router = express.Router();

  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  authApi(router, db);
  dashboardApi(router, db);
  membersApi(router, db);

  router.use((req, res) => jsonError(res, 404, "NOT_FOUND", `No API route for ${req.method} ${req.originalUrl}`));
  return router;
}

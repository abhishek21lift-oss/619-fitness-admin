import { getDashboardPage } from "../services/dashboard.js";
import { apiRoute, requireApiAuth } from "./_helpers.js";

export default function dashboardApi(router, db) {
  router.get(
    "/dashboard",
    requireApiAuth,
    apiRoute((req, res) => {
      res.json(
        getDashboardPage(db, req.user.branch_id, {
          preset: String(req.query.range || "today"),
          from: req.query.from,
          to: req.query.to
        })
      );
    })
  );
}

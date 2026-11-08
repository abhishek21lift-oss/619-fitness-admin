import { requireAuth } from "../auth.js";
import { getDashboardPage } from "../services/dashboard.js";

export default function dashboardRoutes(app) {
  const db = () => app.locals.db;

  app.get("/fitness-center/dashboard/", requireAuth, (req, res) => {
    const data = getDashboardPage(db(), req.user.branch_id, {
      preset: String(req.query.range || "today"),
      from: req.query.from,
      to: req.query.to
    });
    res.render("pages/dashboard.ejs", {
      title: "Dashboard",
      ...data,
      openFollowups: data.stats.openFollowups
    });
  });
}

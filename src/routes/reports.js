import { requireAuth } from "../auth.js";
import { addDays, todayISO } from "../lib/dates.js";
import { csvResponse } from "./_helpers.js";
import { REGISTERS } from "../reports/registers.js";
import { ANALYSIS } from "../reports/analysis.js";

function rangeFor(def, query, today) {
  const from = String(query.from || "");
  const to = String(query.to || "");
  if (def.range === "future") {
    const end = def.span || 30;
    return {
      from: from || today,
      to: to || addDays(today, end)
    };
  }
  if (def.range === "all") {
    return {
      from: from || addDays(today, -730),
      to: to || addDays(today, 180)
    };
  }
  return {
    from: from || addDays(today, -29),
    to: to || today
  };
}

function csvColumns(def) {
  return def.columns.map((column) => {
    if (column.type === "client") {
      return { value: (row) => [row.first_name, row.last_name].filter(Boolean).join(" "), label: column.label };
    }
    return {
      ...column,
      key: column.key,
      value: column.value || ((row) => (column.type === "percent" ? `${row[column.key] ?? 0}%` : row[column.key]))
    };
  });
}

export default function reportRoutes(app) {
  const db = () => app.locals.db;

  const mount = (def, kind) => {
    app.get(def.path, requireAuth, (req, res) => {
      const today = todayISO();
      const { from, to } = rangeFor(def, req.query, today);
      const search = String(req.query.q || "").trim();
      const like = search ? `%${search}%` : "";
      const { sql, params } = def.build({ branchId: req.user.branch_id, from, to, like });
      const rows = db().prepare(sql).all(...params);
      const summary = def.summary ? def.summary(rows) : [];
      if (String(req.query.format || "") === "csv") {
        return csvResponse(res, def.title, csvColumns(def), rows);
      }
      res.render("pages/report.ejs", { title: def.title, report: def, rows, summary, from, to, search, kind });
    });
  };

  REGISTERS.forEach((def) => mount(def, "Register"));
  ANALYSIS.forEach((def) => mount(def, "Analysis"));
}

import { formatDate, todayISO } from "../lib/dates.js";
import { paiseToRupees } from "../lib/money.js";
import { csvEscape } from "../format.js";

export function pageParams(req, defaultLimit = 25) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(5, Number(req.query.limit) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function flash(path, message, key = "ok") {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(message)}`;
}

export function csvResponse(res, filename, columns, rows) {
  const header = columns.map((c) => csvEscape(c.label)).join(",");
  const body = rows
    .map((row) =>
      columns
        .map((c) => {
          const raw = typeof c.value === "function" ? c.value(row) : row[c.key];
          let value = raw ?? "";
          if (c.type === "money") value = paiseToRupees(value).toFixed(2);
          if (c.type === "date") value = formatDate(value);
          if (c.type === "datetime") value = value || "";
          return csvEscape(value);
        })
        .join(",")
    )
    .join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename.replace(/[^\w.-]+/g, "-")}.csv"`);
  res.send(`\ufeff${header}\r\n${body}\r\n`);
}

export function today() {
  return todayISO();
}

export function validate(body, fields) {
  const errors = [];
  for (const field of fields) {
    if (field.type === "hidden") continue;
    const value = body[field.name];
    if (field.required && (value === undefined || String(value).trim() === "")) {
      errors.push(`${field.label} is required`);
    }
  }
  return errors;
}

export function parseList(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === "") return [];
  return [value];
}

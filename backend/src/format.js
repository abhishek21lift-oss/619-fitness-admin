import { formatDate, formatDateTime, formatTime12 } from "./lib/dates.js";
import { inrMoney, money, paiseInput } from "./lib/money.js";

const STATUS_TONE = {
  active: "green",
  paid: "green",
  done: "green",
  completed: "green",
  converted: "green",
  approved: "green",
  present: "green",
  sent: "green",
  frozen: "blue",
  booked: "blue",
  scheduled: "blue",
  open: "blue",
  queued: "blue",
  pending: "orange",
  partial: "orange",
  due: "orange",
  expiring: "orange",
  waiting: "orange",
  rescheduled: "orange",
  enquiry: "gray",
  inactive: "gray",
  draft: "gray",
  cancelled: "red",
  expired: "red",
  lost: "red",
  failed: "red",
  rejected: "red",
  no_show: "red",
  deleted: "red",
  trial: "purple",
  transferred: "purple",
  upgraded: "purple",
  downgraded: "purple",
  simulated: "purple"
};

export function statusBadge(value) {
  const label = String(value || "unknown").replace(/_/g, " ");
  const tone = STATUS_TONE[String(value || "").toLowerCase()] || "gray";
  return `<span class="badge badge-${tone}">${escapeHtml(label)}</span>`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function csvEscape(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function registerHelpers(app) {
  app.locals.money = inrMoney;
  app.locals.numberMoney = money;
  app.locals.paiseInput = paiseInput;
  app.locals.date = formatDate;
  app.locals.dateShort = (iso) => formatDate(iso, { short: true });
  app.locals.dateTime = formatDateTime;
  app.locals.time12 = formatTime12;
  app.locals.statusBadge = statusBadge;
  app.locals.escapeHtml = escapeHtml;
  app.locals.initials = (name) =>
    String(name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "?";
  app.locals.percent = (part, total) => (Number(total) ? Math.round((Number(part) / Number(total)) * 100) : 0);
  app.locals.json = (value) => JSON.stringify(value ?? null);
  app.locals.when = (iso) => formatDateTime(iso);
}

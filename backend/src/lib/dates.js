const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

export function nowISO(now = new Date()) {
  return now.toISOString();
}

export function parseISO(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function toISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const date = parseISO(iso);
  date.setUTCDate(date.getUTCDate() + Number(days));
  return toISO(date);
}

export function addMonths(iso, months) {
  const date = parseISO(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + Number(months));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return toISO(date);
}

export function addYears(iso, years) {
  return addMonths(iso, Number(years) * 12);
}

export function planEndDate(startDate, value, unit) {
  const v = Number(value) || 0;
  let end;
  if (unit === "days") end = addDays(startDate, v);
  else if (unit === "years") end = addYears(startDate, v);
  else end = addMonths(startDate, v);
  return addDays(end, -1);
}

export function daysBetween(fromISO, toISOValue) {
  const a = parseISO(fromISO).getTime();
  const b = parseISO(toISOValue).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatDate(iso, { short = false } = {}) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  if (!y || !m || !d) return "";
  return short ? `${d}-${m}-${y.slice(2)}` : `${d}-${m}-${y}`;
}

export function formatDateTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")} ${get("dayPeriod").toLowerCase()}`;
}

export function formatTime12(time) {
  if (!time) return "";
  const [h, m] = String(time).split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 || 12;
  return `${hour}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

export function monthLabel(iso) {
  if (!iso) return "";
  const [y, m] = String(iso).split("-");
  return `${MONTHS[Number(m) - 1] || ""} ${y}`;
}

export function weekdayName(n) {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][Number(n)] || "";
}

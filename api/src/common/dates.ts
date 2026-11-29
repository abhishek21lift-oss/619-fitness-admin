const KOLKATA = "Asia/Kolkata";

export function todayISO(now = new Date(), timeZone = KOLKATA): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

export function parseISO(iso: string): Date {
  const [year, month, day] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

export function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function dateOnly(iso: string): Date {
  return parseISO(iso);
}

export function addDays(iso: string, days: number): string {
  const date = parseISO(iso);
  date.setUTCDate(date.getUTCDate() + Number(days));
  return isoDate(date);
}

export function addMonths(iso: string, months: number): string {
  const date = parseISO(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + Number(months));
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return isoDate(date);
}

export function addYears(iso: string, years: number): string {
  return addMonths(iso, Number(years) * 12);
}

export function planEndDate(startDate: string, value: number, unit: string): string {
  const amount = Number(value) || 0;
  let end: string;
  if (unit === "days") end = addDays(startDate, amount);
  else if (unit === "years") end = addYears(startDate, amount);
  else end = addMonths(startDate, amount);
  return addDays(end, -1);
}

export function daysBetween(from: string, to: string): number {
  const start = parseISO(from).getTime();
  const end = parseISO(to).getTime();
  return Math.round((end - start) / 86400000);
}

export function kolkataDayStart(iso: string): Date {
  return new Date(parseISO(iso).getTime() - 5.5 * 3600000);
}

export function kolkataDayEnd(iso: string): Date {
  return new Date(kolkataDayStart(iso).getTime() + 86400000 - 1);
}

export function kolkataDateTime(iso: string, time: string): Date {
  const [hour, minute] = String(time).slice(0, 5).split(":").map(Number);
  return new Date(kolkataDayStart(iso).getTime() + (hour || 0) * 3600000 + (minute || 0) * 60000);
}

export function monthRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = String(month).slice(0, 7).split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const prefix = `${year}-${String(monthNumber).padStart(2, "0")}`;
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}

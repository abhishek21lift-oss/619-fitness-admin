import { AppointmentsCalendar } from "@/components/appointments/appointments-calendar";
import { apiGetServer } from "@/lib/api-server";
import type { AppointmentLookups, AppointmentsResponse } from "@/lib/types";

function kolkataToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function monthEnd(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, "0")}`;
}

export default async function AppointmentsPage({
  searchParams
}: {
  searchParams: Promise<{ month?: string; date?: string }>;
}) {
  const query = await searchParams;
  const today = kolkataToday();
  const month =
    query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month)
      ? query.month
      : today.slice(0, 7);
  const requested = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : null;
  const date =
    requested && requested.slice(0, 7) === month
      ? requested
      : month === today.slice(0, 7)
        ? today
        : `${month}-01`;

  const [initialMonthData, initialDayData, lookups] = await Promise.all([
    apiGetServer<AppointmentsResponse>(
      `/appointments?from=${month}-01&to=${monthEnd(month)}`
    ),
    apiGetServer<AppointmentsResponse>(`/appointments?from=${date}&to=${date}`),
    apiGetServer<AppointmentLookups>("/appointments/lookups")
  ]);

  return (
    <AppointmentsCalendar
      month={month}
      date={date}
      initialMonthData={initialMonthData}
      initialDayData={initialDayData}
      lookups={lookups}
    />
  );
}

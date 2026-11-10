import { SessionBookings } from "@/components/classes/session-bookings";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type { ClassSessionsResponse } from "@/lib/types";

export default async function ClassBookingsPage({
  searchParams
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const query = await searchParams;
  const initialSessionId =
    query.session && /^\d+$/.test(query.session) ? Number(query.session) : undefined;
  const to = todayISO();
  const from = addDaysISO(to, -7);
  const initialSessions = await apiGetServer<ClassSessionsResponse>(
    `/class-sessions?from=${from}&to=${to}`
  );

  return (
    <SessionBookings
      initialSessions={initialSessions}
      initialSessionId={initialSessionId}
    />
  );
}

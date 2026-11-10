import { ClassRegisters } from "@/components/classes/class-registers";
import { apiGetServer } from "@/lib/api-server";
import { addDaysISO, todayISO } from "@/lib/format";
import type { ClassSessionsResponse } from "@/lib/types";

export default async function ClassRegistersPage() {
  const to = todayISO();
  const from = addDaysISO(to, -7);
  const initialData = await apiGetServer<ClassSessionsResponse>(
    `/class-sessions?from=${from}&to=${to}`
  );
  return <ClassRegisters initialData={initialData} />;
}

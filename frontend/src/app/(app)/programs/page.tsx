import { ProgramsTable } from "@/components/programs/programs-table";
import { apiGetServer } from "@/lib/api-server";
import type { ProgramsResponse } from "@/lib/types";

export default async function ProgramsPage() {
  const initialData = await apiGetServer<ProgramsResponse>("/programs");
  return <ProgramsTable initialData={initialData} />;
}

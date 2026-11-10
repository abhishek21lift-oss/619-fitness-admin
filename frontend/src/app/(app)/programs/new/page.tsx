import { ProgramForm } from "@/components/programs/program-form";
import { apiGetServer } from "@/lib/api-server";
import type { LookupsResponse } from "@/lib/types";

export default async function NewProgramPage() {
  const lookups = await apiGetServer<LookupsResponse>("/lookups");
  return <ProgramForm trainers={lookups.trainers} />;
}

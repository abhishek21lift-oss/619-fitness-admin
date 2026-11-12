import { BranchesTable } from "@/components/branches/branches-table";
import { apiGetServer } from "@/lib/api-server";
import type { BranchListResponse } from "@/lib/types";

export default async function BranchesPage() {
  const data = await apiGetServer<BranchListResponse>("/branches");
  return <BranchesTable initialData={data} />;
}

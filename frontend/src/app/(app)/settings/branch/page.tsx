import { BranchProfileForm } from "@/components/settings/branch-profile-form";
import { apiGetServer } from "@/lib/api-server";
import type { BranchProfileJson } from "@/lib/types";

export default async function BranchSettingsPage() {
  const branch = await apiGetServer<BranchProfileJson>("/settings/branch");
  return <BranchProfileForm initialBranch={branch} />;
}

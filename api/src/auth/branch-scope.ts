import { ApiError } from "../common/api-error.js";
import type { SessionUser } from "./auth.types.js";

export function resolveBranchId(user: SessionUser, requestedBranchId?: number): number {
  const branchId = requestedBranchId ?? user.branchId;
  if (branchId == null) {
    throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
  }
  if (user.role === "owner" || user.role === "admin") return branchId;
  if (!user.branchIds.includes(branchId)) {
    throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
  }
  return branchId;
}

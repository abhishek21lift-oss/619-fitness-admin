import { ApiError } from "../common/api-error.js";
import type { SessionUser } from "./auth.types.js";

export function accessibleBranchIds(user: SessionUser): number[] {
  return [...new Set([...(user.branchId != null ? [user.branchId] : []), ...user.branchIds])];
}

export function canAccessBranch(user: SessionUser, branchId: number): boolean {
  if (user.role === "owner" || user.role === "admin") return true;
  return accessibleBranchIds(user).includes(branchId);
}

export function resolveBranchId(user: SessionUser, requestedBranchId?: number): number {
  const branchId = requestedBranchId ?? user.activeBranchId ?? user.branchId;
  if (branchId == null) {
    throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
  }
  if (user.role === "owner" || user.role === "admin") return branchId;
  if (branchId === user.branchId || user.branchIds.includes(branchId)) return branchId;
  throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
}

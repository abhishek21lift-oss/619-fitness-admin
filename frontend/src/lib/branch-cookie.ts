export const BRANCH_COOKIE = "ydl_branch";

export function readBranchCookie(): number | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)ydl_branch=(\d+)/);
  return match ? Number(match[1]) : null;
}

export function writeBranchCookie(branchId: number) {
  document.cookie = `${BRANCH_COOKIE}=${branchId}; path=/; max-age=31536000; samesite=lax`;
}

export function clearBranchCookie() {
  document.cookie = `${BRANCH_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

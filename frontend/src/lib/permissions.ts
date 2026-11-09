import type { User } from "./types";

function matches(granted: string, permission: string): boolean {
  if (granted === "*" || granted === permission) return true;
  return granted.endsWith(":*") && permission.startsWith(granted.slice(0, -1));
}

export function can(user: User | null, permission: string): boolean {
  if (!user) return false;
  return (user.permissions ?? []).some((granted) => matches(granted, permission));
}

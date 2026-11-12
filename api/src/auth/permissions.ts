import type { SessionUser } from "./auth.types.js";

const DEFAULTS: Record<string, string[]> = {
  owner: ["*"],
  manager: [
    "members:*",
    "enquiries:*",
    "billing:*",
    "attendance:*",
    "classes:*",
    "appointments:*",
    "staff:read",
    "staff:write",
    "branches:read",
    "reports:read",
    "settings:read",
    "settings:write",
    "payments:discount",
    "payments:refund",
    "payments:write-off",
    "tasks:*",
    "notifications:*",
    "trainer-content:*",
    "facility:*",
    "expenses:*",
    "vendors:*",
    "payroll:*",
    "app-content:*",
    "community:*",
    "wallet:*",
    "store:*",
    "biometrics:read",
    "biometrics:write",
    "sms:*",
    "reports:*",
    "feedback:*"
  ],
  front_desk: [
    "members:*",
    "enquiries:*",
    "billing:*",
    "attendance:*",
    "appointments:*",
    "tasks:*",
    "notifications:*"
  ],
  trainer: [
    "members:read",
    "members:assigned",
    "classes:*",
    "trainer-content:*",
    "measurements:*",
    "appointments:*",
    "feedback:*"
  ],
  member: ["self:*"]
};

export function rolePermissions(role: string): string[] {
  return DEFAULTS[role] ?? [];
}

function matches(granted: string, permission: string): boolean {
  if (granted === "*" || granted === permission) return true;
  return granted.endsWith(":*") && permission.startsWith(granted.slice(0, -1));
}

export function effectivePermissions(user: SessionUser): string[] {
  const granted = [...rolePermissions(user.role)];
  const overrides = user.permissionsJson;
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== true) continue;
      granted.push(key === "all" ? "*" : key);
    }
  }
  return granted;
}

export function can(user: SessionUser | null, permission: string): boolean {
  if (!user) return false;
  return effectivePermissions(user).some((entry) => matches(entry, permission));
}

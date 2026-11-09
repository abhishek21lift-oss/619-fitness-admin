export function normalizePhone(value: string | null | undefined): string {
  return String(value ?? "").replace(/[^\d]/g, "").slice(-15);
}

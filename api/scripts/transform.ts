export function toBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1";
}

export function toJson(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(`${String(value).trim().slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toTimestamp(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value).trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
    ? `${text.replace(" ", "T")}Z`
    : text;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function emptyToNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value);
  return text.trim() === "" ? null : text;
}

export function storageKey(table: string, id: number, originalPath: string): string {
  const normalized = String(originalPath).replaceAll("\\", "/");
  if (normalized.split("/").includes("..")) {
    throw new Error(`Unsafe upload path: ${originalPath}`);
  }
  const name = normalized.slice(normalized.lastIndexOf("/") + 1);
  if (!name) throw new Error(`Upload path has no file name: ${originalPath}`);
  return `${table}/${id}/${name}`;
}

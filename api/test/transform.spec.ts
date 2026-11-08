import { describe, expect, it } from "vitest";
import { emptyToNull, storageKey, toBool, toDate, toTimestamp } from "../scripts/transform.js";

describe("migration transforms", () => {
  it("converts SQLite booleans", () => {
    expect(toBool(1)).toBe(true);
    expect(toBool("0")).toBe(false);
    expect(toBool(null)).toBe(false);
  });

  it("converts date-only and timestamp strings", () => {
    expect(toDate("2026-11-05")?.toISOString()).toBe("2026-11-05T00:00:00.000Z");
    expect(toDate("")).toBeNull();
    expect(toTimestamp("2026-11-05 10:00:00")?.toISOString()).toBe("2026-11-05T10:00:00.000Z");
    expect(toTimestamp("2026-11-05T10:00:00+05:30")?.toISOString()).toBe("2026-11-05T04:30:00.000Z");
  });

  it("normalizes empty strings and upload paths", () => {
    expect(emptyToNull("")).toBeNull();
    expect(emptyToNull("x")).toBe("x");
    expect(storageKey("documents", 5, "/static/uploads/a.pdf")).toBe("documents/5/a.pdf");
    expect(() => storageKey("documents", 5, "/static/uploads/../../etc/passwd")).toThrow();
  });
});

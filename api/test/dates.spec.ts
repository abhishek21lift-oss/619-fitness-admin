import { describe, expect, it } from "vitest";
import {
  kolkataDateTime,
  kolkataDayEnd,
  kolkataDayStart,
  monthRange,
  planEndDate,
  todayISO
} from "../src/common/dates.js";

describe("dates", () => {
  it("uses the Asia/Kolkata calendar day", () => {
    expect(todayISO(new Date("2026-11-08T19:00:00.000Z"))).toBe("2026-11-09");
  });
  it("formats the calendar day in a branch timezone", () => {
    const instant = new Date("2026-11-29T20:00:00.000Z");
    expect(todayISO(instant, "Asia/Kolkata")).toBe("2026-11-30");
    expect(todayISO(instant, "America/New_York")).toBe("2026-11-29");
  });
  it("clamps month-end tenure before subtracting a day", () => {
    expect(planEndDate("2026-11-05", 1, "months")).toBe("2026-12-04");
    expect(planEndDate("2026-01-31", 1, "months")).toBe("2026-02-27");
    expect(planEndDate("2026-02-28", 1, "months")).toBe("2026-03-27");
  });
  it("supports day and year tenure", () => {
    expect(planEndDate("2026-11-05", 1, "days")).toBe("2026-11-05");
    expect(planEndDate("2026-11-05", 1, "years")).toBe("2027-11-04");
  });
  it("uses Kolkata day boundaries", () => {
    expect(kolkataDayStart("2026-11-09").toISOString()).toBe("2026-11-08T18:30:00.000Z");
    expect(kolkataDayEnd("2026-11-09").toISOString()).toBe("2026-11-09T18:29:59.999Z");
    expect(kolkataDateTime("2026-11-09", "09:00").toISOString()).toBe(
      "2026-11-09T03:30:00.000Z"
    );
  });
  it("returns a month range including leap days", () => {
    expect(monthRange("2026-11-09")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
  });
});

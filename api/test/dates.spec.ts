import { describe, expect, it } from "vitest";
import { planEndDate, todayISO } from "../src/common/dates.js";

describe("dates", () => {
  it("uses the Asia/Kolkata calendar day", () => {
    expect(todayISO(new Date("2026-11-08T19:00:00.000Z"))).toBe("2026-11-09");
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
});

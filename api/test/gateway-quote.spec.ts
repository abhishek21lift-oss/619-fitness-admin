import { expect, it } from "vitest";
import {
  gatewayPeriod, mandateStartAt, mandateTotalCount, taxInclusiveTotal
} from "../src/payments/gateway-quote.js";

it("maps tenure to a razorpay period and enforces the 7-day daily minimum", () => {
  expect(gatewayPeriod(7, "days")).toEqual({ period: "daily", interval: 7 });
  expect(() => gatewayPeriod(6, "days")).toThrow(
    expect.objectContaining({ code: "GATEWAY_TENURE_UNSUPPORTED" })
  );
  expect(gatewayPeriod(3, "months")).toEqual({ period: "monthly", interval: 3 });
  expect(gatewayPeriod(1, "years")).toEqual({ period: "yearly", interval: 1 });
});

it("covers ten years of cycles", () => {
  expect(mandateTotalCount(1, "months")).toBe(121);
  expect(mandateTotalCount(1, "years")).toBe(10);
  expect(mandateTotalCount(7, "days")).toBe(521);
});

it("rounds tax the same way as createSale", () => {
  expect(taxInclusiveTotal(200000, 9, 9)).toEqual({
    cgstPaise: 18000, sgstPaise: 18000, totalPaise: 236000
  });
});

it("omits start_at for today and returns IST midnight for a future date", () => {
  const now = new Date("2026-11-29T18:40:00.000Z"); // 2026-11-30 00:10 IST
  expect(mandateStartAt("2026-11-30", now)).toBeUndefined();
  expect(mandateStartAt("2026-12-01", now)).toBe(1796063400);
});

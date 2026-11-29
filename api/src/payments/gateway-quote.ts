import { ApiError } from "../common/api-error.js";
import { kolkataDateTime, todayISO } from "../common/dates.js";

function unsupportedTenure(): never {
  throw new ApiError(400, "GATEWAY_TENURE_UNSUPPORTED", "This plan tenure cannot be set up for autopay.");
}

export function gatewayPeriod(tenureValue: number, tenureUnit: string) {
  if (tenureUnit === "days") {
    if (tenureValue < 7) {
      throw new ApiError(400, "GATEWAY_TENURE_UNSUPPORTED", "Autopay needs a plan of at least 7 days.");
    }
    return { period: "daily" as const, interval: tenureValue };
  }
  if (tenureUnit === "months") return { period: "monthly" as const, interval: tenureValue };
  if (tenureUnit === "years") return { period: "yearly" as const, interval: tenureValue };
  return unsupportedTenure();
}

export function cycleDays(tenureValue: number, tenureUnit: string): number {
  if (tenureUnit === "days") return tenureValue;
  if (tenureUnit === "months") return tenureValue * 30;
  if (tenureUnit === "years") return tenureValue * 365;
  return unsupportedTenure();
}

export function mandateTotalCount(tenureValue: number, tenureUnit: string): number {
  return Math.max(1, Math.floor(3650 / cycleDays(tenureValue, tenureUnit)));
}

export function taxInclusiveTotal(
  sellingPricePaise: number,
  cgstRate: number,
  sgstRate: number
): { cgstPaise: number; sgstPaise: number; totalPaise: number } {
  const cgstPaise = Math.round((sellingPricePaise * cgstRate) / 100);
  const sgstPaise = Math.round((sellingPricePaise * sgstRate) / 100);
  return { cgstPaise, sgstPaise, totalPaise: sellingPricePaise + cgstPaise + sgstPaise };
}

export function mandateStartAt(startDate: string, now = new Date()): number | undefined {
  if (startDate <= todayISO(now)) return undefined;
  return Math.floor(kolkataDateTime(startDate, "00:00").getTime() / 1000);
}

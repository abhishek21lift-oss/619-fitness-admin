import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { gatewayEventId, verifyGatewaySignature } from "../src/payments/gateway-signature.js";

const body = Buffer.from('{"event":"payment.captured"}');
const secret = "mock_webhook_secret";
const good = createHmac("sha256", secret).update(body).digest("hex");

it("accepts a matching signature and rejects a bad or missing one", () => {
  expect(verifyGatewaySignature(body, good, secret)).toBe(true);
  expect(verifyGatewaySignature(body, "0".repeat(64), secret)).toBe(false);
  expect(verifyGatewaySignature(body, undefined, secret)).toBe(false);
});

it("uses the header event id and falls back to the body hash", () => {
  expect(gatewayEventId(body, "evt_123")).toBe("evt_123");
  expect(gatewayEventId(body)).toMatch(/^body_[0-9a-f]{64}$/);
});

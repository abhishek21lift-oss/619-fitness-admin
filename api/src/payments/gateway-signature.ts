import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function verifyGatewaySignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const provided = Buffer.from(signature, "hex");
  return provided.length === expected.length && timingSafeEqual(expected, provided);
}

export function gatewayEventId(rawBody: Buffer, headerEventId?: string): string {
  const trimmed = headerEventId?.trim();
  if (trimmed) return trimmed;
  return `body_${createHash("sha256").update(rawBody).digest("hex")}`;
}

import { loadEnv } from "../config/env.js";

export type DeliveryMessage = {
  id: number;
  channel: string;
  recipient: string | null;
  subject: string | null;
  body: string | null;
};

export function deliveryProvider(): "outbox" | "http" {
  return loadEnv().MESSAGING_PROVIDER;
}

export function providerName(): "local-outbox" | "http" {
  return deliveryProvider() === "http" ? "http" : "local-outbox";
}

export function deliveryMode(): { provider: "outbox" | "http"; webhook_configured: boolean } {
  const env = loadEnv();
  return {
    provider: env.MESSAGING_PROVIDER,
    webhook_configured: Boolean(env.MESSAGING_WEBHOOK_URL)
  };
}

export async function deliver(
  message: DeliveryMessage
): Promise<"sent" | "failed" | "skipped"> {
  const env = loadEnv();
  if (env.MESSAGING_PROVIDER !== "http") return "skipped";
  if (!message.recipient) return "failed";
  try {
    const response = await fetch(env.MESSAGING_WEBHOOK_URL!, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(env.MESSAGING_WEBHOOK_TOKEN
          ? { authorization: `Bearer ${env.MESSAGING_WEBHOOK_TOKEN}` }
          : {})
      },
      body: JSON.stringify({
        id: message.id,
        channel: message.channel,
        recipient: message.recipient,
        subject: message.subject,
        body: message.body
      }),
      signal: AbortSignal.timeout(10_000)
    });
    return response.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

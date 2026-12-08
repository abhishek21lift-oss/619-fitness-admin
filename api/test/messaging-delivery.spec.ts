import { afterEach, describe, expect, it, vi } from "vitest";
import { deliver, deliveryMode, providerName } from "../src/messaging/delivery.js";

const message = {
  id: 7,
  channel: "sms",
  recipient: "9999999999",
  subject: "Test",
  body: "Hello"
};

const original = {
  MESSAGING_PROVIDER: process.env.MESSAGING_PROVIDER,
  MESSAGING_WEBHOOK_URL: process.env.MESSAGING_WEBHOOK_URL,
  MESSAGING_WEBHOOK_TOKEN: process.env.MESSAGING_WEBHOOK_TOKEN
};

afterEach(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.unstubAllGlobals();
});

describe("message delivery", () => {
  it("skips delivery in outbox mode", async () => {
    process.env.MESSAGING_PROVIDER = "outbox";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(deliver(message)).resolves.toBe("skipped");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(providerName()).toBe("local-outbox");
  });

  it("posts to the webhook and reports sent on 2xx", async () => {
    process.env.MESSAGING_PROVIDER = "http";
    process.env.MESSAGING_WEBHOOK_URL = "https://hooks.example.test/messages";
    process.env.MESSAGING_WEBHOOK_TOKEN = "secret";
    const fetchSpy = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    await expect(deliver(message)).resolves.toBe("sent");

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://hooks.example.test/messages");
    expect(init.headers).toMatchObject({ authorization: "Bearer secret" });
    expect(JSON.parse(String(init.body))).toEqual({
      id: 7,
      channel: "sms",
      recipient: "9999999999",
      subject: "Test",
      body: "Hello"
    });
    expect(deliveryMode()).toEqual({ provider: "http", webhook_configured: true });
  });

  it("reports failed on a non-2xx response", async () => {
    process.env.MESSAGING_PROVIDER = "http";
    process.env.MESSAGING_WEBHOOK_URL = "https://hooks.example.test/messages";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 500 })));

    await expect(deliver(message)).resolves.toBe("failed");
  });

  it("reports failed when the webhook is unreachable", async () => {
    process.env.MESSAGING_PROVIDER = "http";
    process.env.MESSAGING_WEBHOOK_URL = "https://hooks.example.test/messages";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));

    await expect(deliver(message)).resolves.toBe("failed");
  });
});

import { afterEach, expect, it, vi } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { createGatewayProvider } from "../src/payments/gateway.provider.js";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllGlobals();
});

it("requires all three credentials when the provider is razorpay", () => {
  process.env.RAZORPAY_PROVIDER = "razorpay";
  for (const key of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]) {
    process.env.RAZORPAY_KEY_ID = "rzp_test_key";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
    delete process.env[key];
    expect(() => loadEnv()).toThrow();
  }
});

it("returns deterministic mock ids and a mock short url", async () => {
  process.env.RAZORPAY_PROVIDER = "mock";
  const provider = createGatewayProvider(loadEnv());
  await expect(provider.createOrder({ amountPaise: 100, receipt: "PO-1", notes: {} }))
    .resolves.toMatchObject({ id: expect.stringMatching(/^order_mock_/) });
  await expect(provider.createPlan({ name: "Gold", amountPaise: 100, period: "monthly", interval: 1, notes: {} }))
    .resolves.toMatchObject({ id: expect.stringMatching(/^plan_mock_/) });
  await expect(provider.createSubscription({ planId: "plan_mock_1", totalCount: 12, expireBy: 1, notes: {} }))
    .resolves.toMatchObject({
      id: expect.stringMatching(/^sub_mock_/),
      shortUrl: expect.stringMatching(/^https:\/\/rzp\.io\/mock\//),
      status: "created"
    });
});

it("posts an order with basic auth and no partial payments", async () => {
  process.env.RAZORPAY_PROVIDER = "razorpay";
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ id: "order_real_1" }), { status: 200 })
  );
  vi.stubGlobal("fetch", fetchMock);

  const provider = createGatewayProvider(loadEnv());
  await expect(provider.createOrder({ amountPaise: 500, receipt: "PO-1", notes: { branch_id: "1" } }))
    .resolves.toEqual({ id: "order_real_1" });

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe("https://api.razorpay.com/v1/orders");
  const headers = new Headers(init.headers);
  expect(headers.get("authorization")).toBe(
    `Basic ${Buffer.from("rzp_test_key:secret").toString("base64")}`
  );
  expect(headers.get("content-type")).toBe("application/json");
  expect(JSON.parse(init.body)).toMatchObject({
    amount: 500,
    currency: "INR",
    receipt: "PO-1",
    partial_payment: false
  });
});

it("maps a non-2xx provider response to GATEWAY_UNAVAILABLE", async () => {
  process.env.RAZORPAY_PROVIDER = "razorpay";
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ error: { description: "bad plan" } }), { status: 400 })
  ));

  await expect(
    createGatewayProvider(loadEnv()).createPlan({
      name: "Gold", amountPaise: 500, period: "monthly", interval: 1, notes: {}
    })
  ).rejects.toMatchObject({ status: 502, code: "GATEWAY_UNAVAILABLE" });
});

import { randomUUID } from "node:crypto";
import { ApiError } from "../common/api-error.js";
import { loadEnv, type Env } from "../config/env.js";

export type GatewayMode = "mock" | "razorpay";
export type GatewayOrderInput = { amountPaise: number; receipt: string; notes: Record<string, string> };
export type GatewayPlanInput = {
  name: string; amountPaise: number; period: "daily" | "monthly" | "yearly";
  interval: number; notes: Record<string, string>;
};
export type GatewaySubscriptionInput = {
  planId: string; totalCount: number; startAt?: number; expireBy: number;
  notes: Record<string, string>;
};
export type GatewayProvider = {
  mode: GatewayMode;
  keyId: string | null;
  createOrder(input: GatewayOrderInput): Promise<{ id: string }>;
  createPlan(input: GatewayPlanInput): Promise<{ id: string }>;
  createSubscription(input: GatewaySubscriptionInput): Promise<{
    id: string; shortUrl: string | null; status: string;
  }>;
};

function unavailable() {
  return new ApiError(502, "GATEWAY_UNAVAILABLE", "Online payments are unavailable right now.");
}

function mockProvider(): GatewayProvider {
  return {
    mode: "mock",
    keyId: null,
    async createOrder() {
      return { id: `order_mock_${randomUUID()}` };
    },
    async createPlan() {
      return { id: `plan_mock_${randomUUID()}` };
    },
    async createSubscription() {
      const id = `sub_mock_${randomUUID()}`;
      return { id, shortUrl: `https://rzp.io/mock/${id}`, status: "created" };
    }
  };
}

function razorpayProvider(env: Env): GatewayProvider {
  const keyId = env.RAZORPAY_KEY_ID!;
  const authorization = `Basic ${Buffer.from(`${keyId}:${env.RAZORPAY_KEY_SECRET}`).toString("base64")}`;

  async function post<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`${env.RAZORPAY_BASE_URL}${path}`, {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000)
      });
    } catch {
      throw unavailable();
    }
    if (!response.ok) throw unavailable();
    return (await response.json()) as T;
  }

  return {
    mode: "razorpay",
    keyId,
    async createOrder(input) {
      const order = await post<{ id: string }>("/orders", {
        amount: input.amountPaise,
        currency: "INR",
        receipt: input.receipt,
        partial_payment: false,
        notes: input.notes
      });
      return { id: order.id };
    },
    async createPlan(input) {
      const plan = await post<{ id: string }>("/plans", {
        period: input.period,
        interval: input.interval,
        item: { name: input.name, amount: input.amountPaise, currency: "INR" },
        notes: input.notes
      });
      return { id: plan.id };
    },
    async createSubscription(input) {
      const body: Record<string, unknown> = {
        plan_id: input.planId,
        quantity: 1,
        total_count: input.totalCount,
        customer_notify: true,
        expire_by: input.expireBy,
        notes: input.notes
      };
      if (input.startAt !== undefined) body.start_at = input.startAt;
      const subscription = await post<{ id: string; short_url?: string | null; status?: string }>(
        "/subscriptions",
        body
      );
      return {
        id: subscription.id,
        shortUrl: subscription.short_url ?? null,
        status: subscription.status ?? "created"
      };
    }
  };
}

export function createGatewayProvider(env: Env = loadEnv()): GatewayProvider {
  return env.RAZORPAY_PROVIDER === "razorpay" ? razorpayProvider(env) : mockProvider();
}

# Phase 4b — Razorpay Gateway Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the front desk collect a Razorpay payment or set up a UPI Autopay mandate, with signed webhooks as the only proof of money and the existing billing ledger as the only place money is recorded.

**Architecture:** A new Nest `payments` module wraps a `GatewayProvider` (`mock` by default, `razorpay` over `fetch`). Staff create a `PaymentOrder` quote or a `GatewaySubscription` mandate; Razorpay Checkout runs on the desk screen. A public webhook controller verifies the raw-body HMAC, claims the event in `webhook_events`, then processes it in one transaction through extracted `BillingService` ledger helpers. Failures and mismatches create deduped `staff_tasks`. The frontend adds two dialogs to the member Billing panel and one settings field.

**Tech Stack:** NestJS 12, Prisma 7/Postgres, Zod 4, Next 16/React 19, TanStack Query, existing UI primitives, native `fetch`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-28-phase-4b-gateway-payments-design.md`

## Global Constraints

- No new runtime dependency. Call Razorpay with `fetch`; never add the Razorpay SDK.
- `RAZORPAY_PROVIDER` defaults to `mock`. No real key is required to build or test; no test may hit the network.
- INR only. Money is integer paise. One-time orders reject amounts below 100 paise; mandates reject tax-inclusive amounts above ₹1,00,000.
- The existing `payments` ledger, receipt/invoice numbering, balance checks, client status, and audit remain the only money path. `Payment.gatewayPaymentId` is unique.
- The webhook is the only proof of payment. Never trust the browser callback, a client-supplied amount, or `order.paid`.
- Verify `x-razorpay-signature` as HMAC-SHA256 over the raw request body before dedupe. Return 2xx for handled, ignored, duplicate, and needs-review events; 5xx only for unexpected processing failures.
- Staff endpoints use existing permissions: `billing:sell` for create/mock-pay/mandate, `billing:read` for reads. Trainer has neither. Webhook has no session or CSRF guard.
- Branch scope is resolved from the session for staff endpoints and from the stored order/mandate for webhooks. Never trust a branch from the webhook body.
- Dates are `YYYY-MM-DD` in Kolkata via `api/src/common/dates.js`. Gateway timestamps are Unix seconds; convert at the edge.
- No member login, public checkout route, BullMQ/queue, refund automation, fee posting, or gateway key UI.
- Dunning is staff tasks only. No outbound message in 4b.
- Additive migration only. Run `prisma migrate deploy` before the API; the test global setup already deploys.
- Commit after every task. Do not touch `inspection/COMPARISON-MYGYMAGENT.md`.
- Existing suites must stay green. Run the full API suite once in Task 16.

## Review Focus

1. **Concurrent duplicate webhooks:** two deliveries for the same payment must produce one ledger row and both return 200. Test in Task 6.
2. **Manual payment between quote and capture:** the capture now exceeds the balance; it must become `needs_review` with a task, not a 500 or an over-credit. Test in Task 6.
3. **Missing `x-razorpay-event-id`:** the body-hash fallback dedupes identical retries; different bodies for the same logical event must still not double-credit because of the unique payment id. Test in Task 6.
4. **Mandate boundaries:** a 6-day plan, a ₹1,00,000+ tax-inclusive mandate, and a non-INR branch must be rejected before any provider call. Test in Task 9.
5. **Abandoned or failed Checkout:** closing Checkout or a script-load failure must never show success; the dialog waits for the webhook and offers a refresh. Test manually in Task 16 and by state inspection in Task 14.

**Before Task 1:** commit the spec and this plan:

```bash
git add docs/superpowers/specs/2026-11-28-phase-4b-gateway-payments-design.md \
  docs/superpowers/plans/2026-11-29-phase-4b-gateway-payments.md
git commit -m "docs(payments): add the phase 4b design and plan"
```

---

### Task 1: Razorpay env and provider adapter

**Files:**
- Modify: `api/src/config/env.ts`
- Modify: `api/.env.example`
- Create: `api/src/payments/gateway.provider.ts`
- Test: `api/test/gateway-provider.spec.ts`

**Interfaces:**
- Produces: `createGatewayProvider(env?: Env): GatewayProvider`.
- Produces: `GatewayProvider`, `GatewayOrderInput`, `GatewayPlanInput`, `GatewaySubscriptionInput`.
- Env keys: `RAZORPAY_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_BASE_URL`.

- [ ] **Step 1: Write the failing provider tests**

```ts
// api/test/gateway-provider.spec.ts
import { afterEach, describe, expect, it, vi } from "vitest";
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd api && npx vitest run test/gateway-provider.spec.ts`
Expected: FAIL because `gateway.provider.js` does not exist.

- [ ] **Step 3: Add the env keys and implement the provider**

In `api/src/config/env.ts`, add:

```ts
RAZORPAY_PROVIDER: z.enum(["mock", "razorpay"]).default("mock"),
RAZORPAY_KEY_ID: z.string().optional(),
RAZORPAY_KEY_SECRET: z.string().optional(),
RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
RAZORPAY_BASE_URL: z.string().url().default("https://api.razorpay.com/v1")
```

Add a `.superRefine` on the object: when `RAZORPAY_PROVIDER === "razorpay"`, require `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`, each with a custom issue on its own path. In mock mode the webhook secret may be absent; verification falls back to `"mock_webhook_secret"`.

In `api/.env.example`, add `RAZORPAY_PROVIDER=mock` plus commented placeholders for the three credentials and `RAZORPAY_BASE_URL`.

In `api/src/payments/gateway.provider.ts`, export:

```ts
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
export function createGatewayProvider(env: Env = loadEnv()): GatewayProvider;
```

The real adapter uses `fetch` with `Authorization: Basic <base64(key_id:key_secret)>`, `content-type: application/json`, and `AbortSignal.timeout(10_000)`. It posts to `${baseUrl}/orders` with `{ amount, currency: "INR", receipt, partial_payment: false, notes }`, to `/plans` with `{ period, interval, item: { name, amount, currency: "INR" }, notes }`, and to `/subscriptions` with `{ plan_id, quantity: 1, total_count, customer_notify: true, expire_by, notes }` plus `start_at` only when defined. On a non-2xx response, throw `new ApiError(502, "GATEWAY_UNAVAILABLE", "Online payments are unavailable right now.")`; do not include the provider body in the error.

The mock adapter returns `order_mock_<uuid>`, `plan_mock_<uuid>`, `sub_mock_<uuid>`, `status: "created"`, and `shortUrl: https://rzp.io/mock/<id>`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd api && npx vitest run test/gateway-provider.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/src/config/env.ts api/.env.example api/src/payments/gateway.provider.ts \
  api/test/gateway-provider.spec.ts
git commit -m "feat(payments): add the razorpay provider adapter"
```

---

### Task 2: Webhook signature and quote helpers

**Files:**
- Create: `api/src/payments/gateway-signature.ts`
- Create: `api/src/payments/gateway-quote.ts`
- Test: `api/test/gateway-signature.spec.ts`
- Test: `api/test/gateway-quote.spec.ts`

**Interfaces:**
- Produces: `verifyGatewaySignature(rawBody: Buffer, signature: string | undefined, secret: string): boolean`.
- Produces: `gatewayEventId(rawBody: Buffer, headerEventId?: string): string`.
- Produces: `gatewayPeriod`, `cycleDays`, `mandateTotalCount`, `taxInclusiveTotal`, `mandateStartAt`.

- [ ] **Step 1: Write the failing signature and quote tests**

```ts
// api/test/gateway-signature.spec.ts
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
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
```

```ts
// api/test/gateway-quote.spec.ts
import { describe, expect, it } from "vitest";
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/gateway-signature.spec.ts test/gateway-quote.spec.ts`
Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement the helpers**

`gateway-signature.ts`: `createHmac("sha256", secret).update(rawBody).digest()`, compare with `Buffer.from(signature, "hex")` only when the signature is 64 hex characters, using `timingSafeEqual`. `gatewayEventId` returns the trimmed header when non-empty, else `body_${sha256(rawBody).toString("hex")}`.

`gateway-quote.ts`:

```ts
export function gatewayPeriod(tenureValue: number, tenureUnit: string) {
  if (tenureUnit === "days") {
    if (tenureValue < 7) throw new ApiError(400, "GATEWAY_TENURE_UNSUPPORTED",
      "Autopay needs a plan of at least 7 days.");
    return { period: "daily" as const, interval: tenureValue };
  }
  if (tenureUnit === "months") return { period: "monthly" as const, interval: tenureValue };
  if (tenureUnit === "years") return { period: "yearly" as const, interval: tenureValue };
  throw new ApiError(400, "GATEWAY_TENURE_UNSUPPORTED", "This plan tenure cannot be set up for autopay.");
}
export function cycleDays(tenureValue: number, tenureUnit: string): number;
export function mandateTotalCount(tenureValue: number, tenureUnit: string): number;
export function taxInclusiveTotal(sellingPricePaise: number, cgstRate: number, sgstRate: number): {
  cgstPaise: number; sgstPaise: number; totalPaise: number;
};
export function mandateStartAt(startDate: string, now?: Date): number | undefined;
```

`cycleDays` uses the tenure value for days, `value * 30` for months, `value * 365` for years. `mandateTotalCount` is `Math.max(1, Math.floor(3650 / cycleDays(...)))`. `taxInclusiveTotal` rounds each tax with `Math.round`. `mandateStartAt` returns `undefined` when `startDate <= todayISO(now)`, else `Math.floor(kolkataDateTime(startDate, "00:00").getTime() / 1000)`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/gateway-signature.spec.ts test/gateway-quote.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments/gateway-signature.ts api/src/payments/gateway-quote.ts \
  api/test/gateway-signature.spec.ts api/test/gateway-quote.spec.ts
git commit -m "feat(payments): add webhook signature and quote helpers"
```

---

### Task 3: Schema and migration

**Files:**
- Modify: `api/prisma/schema.prisma`
- Create: `api/prisma/migrations/<timestamp>_phase_4b_gateway_payments/migration.sql`
- Test: `api/test/gateway-schema.e2e-spec.ts`

**Interfaces:**
- Produces: `PaymentOrder` model with the columns in the spec, plus `Payment.gatewayPaymentId @unique`.
- Produces: `GatewaySubscription` columns `branch_id`, `amount_paise`, `selling_price_paise`, `cgst_paise`, `sgst_paise`, `short_url`, `total_count`, `paid_count`, `created_by`.
- Later tasks use the Prisma names: `prisma.paymentOrder`, `prisma.gatewaySubscription`, `prisma.webhookEvent`.

- [ ] **Step 1: Write the failing schema test**

```ts
// api/test/gateway-schema.e2e-spec.ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("gateway schema", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.close(); });
  beforeEach(async () => { await resetDb(ctx.prisma); });

  it("stores a payment order and rejects a duplicate gateway payment id", async () => {
    const branch = await ctx.prisma.branch.create({ data: { name: "A", code: "A" } });
    const client = await ctx.prisma.client.create({
      data: { branchId: branch.id, code: "C1", firstName: "A", phone: "9000000001" }
    });
    const order = await ctx.prisma.paymentOrder.create({
      data: {
        branchId: branch.id, clientId: client.id, purpose: "dues",
        receipt: "PO-1", amountPaise: 100
      }
    });
    expect(order.status).toBe("creating");

    const payment = {
      branchId: branch.id, receiptNo: "RCPT-000001", clientId: client.id,
      amountPaise: 100, paidAt: new Date("2026-11-29"), gatewayPaymentId: "pay_1"
    };
    await ctx.prisma.payment.create({ data: payment });
    await expect(ctx.prisma.payment.create({
      data: { ...payment, receiptNo: "RCPT-000002" }
    })).rejects.toMatchObject({ code: "P2002" });
  });

  it("stores the mandate snapshot columns", async () => {
    const row = await ctx.prisma.gatewaySubscription.create({
      data: {
        branchId: 1, gatewaySubscriptionId: "sub_1", clientId: 1, planId: 1,
        amountPaise: 236000, sellingPricePaise: 200000, cgstPaise: 18000, sgstPaise: 18000,
        status: "created", currentStart: new Date("2026-11-29"),
        currentEnd: new Date("2026-12-28"), totalCount: 121
      }
    });
    expect(row.paidCount).toBe(0);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd api && npx vitest run test/gateway-schema.e2e-spec.ts`
Expected: FAIL because `prisma.paymentOrder` is undefined.

- [ ] **Step 3: Update the schema and create the migration**

Add `PaymentOrder`:

```prisma
model PaymentOrder {
  id                Int       @id @default(autoincrement())
  branchId          Int       @map("branch_id")
  clientId          Int       @map("client_id")
  subscriptionId    Int?      @map("subscription_id")
  planId            Int?      @map("plan_id")
  purpose           String
  receipt           String    @unique
  amountPaise       Int       @map("amount_paise")
  sellingPricePaise Int       @default(0) @map("selling_price_paise")
  discountPaise     Int       @default(0) @map("discount_paise")
  cgstPaise         Int       @default(0) @map("cgst_paise")
  sgstPaise         Int       @default(0) @map("sgst_paise")
  trainerId         Int?      @map("trainer_id")
  startDate         DateTime? @map("start_date") @db.Date
  endDate           DateTime? @map("end_date") @db.Date
  gatewayOrderId    String?   @unique @map("gateway_order_id")
  gatewayPaymentId  String?   @map("gateway_payment_id")
  status            String    @default("creating")
  failureReason     String?   @map("failure_reason")
  createdBy         Int?      @map("created_by")
  createdAt         DateTime  @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt         DateTime  @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  @@index([branchId, status])
  @@index([clientId, createdAt])
  @@map("payment_orders")
}
```

No relations, matching the existing `GatewaySubscription` style.

Change `Payment.gatewayPaymentId` to `String? @unique @map("gateway_payment_id")`.

Extend `GatewaySubscription` with:

```prisma
  branchId          Int      @map("branch_id")
  amountPaise       Int      @map("amount_paise")
  sellingPricePaise Int      @map("selling_price_paise")
  cgstPaise         Int      @map("cgst_paise")
  sgstPaise         Int      @map("sgst_paise")
  shortUrl          String?  @map("short_url")
  totalCount        Int      @map("total_count")
  paidCount         Int      @default(0) @map("paid_count")
  createdBy         Int?     @map("created_by")

  @@index([branchId])
  @@index([clientId])
```

Generate the migration with:

```bash
cd api && npx prisma migrate dev --name phase_4b_gateway_payments
```

`gateway_subscriptions` is empty today, so the required columns can be added directly. Before applying, run:

```sql
SELECT count(*) FROM gateway_subscriptions;
SELECT gateway_payment_id, count(*) FROM payments
WHERE gateway_payment_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1;
```

The first must be zero and the second must return no rows. If either check fails, stop and plan a backfill/dedupe rather than letting `SET NOT NULL` or the unique index fail. Do not hand-write backfill SQL that no test can exercise.

Run `npm run db:generate`.

- [ ] **Step 4: Run the test and the schema check**

Run: `cd api && npx vitest run test/gateway-schema.e2e-spec.ts`
Expected: PASS.
Run: `cd api && npm run check:schema`
Expected: the legacy table count prints and the command exits 0.

- [ ] **Step 5: Commit**

```bash
git add api/prisma/schema.prisma api/prisma/migrations api/test/gateway-schema.e2e-spec.ts
git commit -m "feat(payments): add payment orders and gateway subscription columns"
```

---

### Task 4: Extract shared ledger helpers

**Files:**
- Modify: `api/src/billing/billing.service.ts`
- Test: `api/test/billing.e2e-spec.ts` (existing)

**Interfaces:**
- Produces: `export type Tx = Prisma.TransactionClient`.
- Produces: `export type LedgerContext = { branchId: number; actorUserId: number | null; canDiscount: boolean }`.
- Produces: `export type GatewayPaymentMeta = { gatewayPaymentId: string; gatewayOrderId?: string | null; gatewaySubscriptionId?: string | null; gatewayStatus: string; gatewayFeePaise?: number | null }`.
- Produces: `BillingService.addPaymentInTx(tx, ctx, subscriptionId, input, gateway?)`.
- Produces: `BillingService.createSaleInTx(tx, ctx, input, gateway?)`.
- Produces: `BillingService.balanceInTx(tx, subscriptionId, total): Promise<number>`.
- Behavior is unchanged for manual calls.

- [ ] **Step 1: Run the existing billing suite as the baseline**

Run: `cd api && npx vitest run test/billing.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 2: Refactor without changing behavior**

Rename the private `createSale` to public `createSaleInTx(tx, ctx, input, gateway?)` and remove the `user`/`branchId` parameters. Replace `branchId` with `ctx.branchId`, `user.id` with `ctx.actorUserId`, and the permission check with `!ctx.canDiscount` (the context is required, so an omitted value cannot silently grant discounts).

Rename the private `balance` to public `balanceInTx` and update `addPaymentInTx`.

Extract the body of `addPayment` into public `addPaymentInTx(tx, ctx, subscriptionId, input, gateway?)`. `addPayment` becomes a one-line transaction wrapper passing `{ branchId, actorUserId: user.id, canDiscount: false }`. `sell` and `renew` call `createSaleInTx` with `{ branchId, actorUserId: user.id, canDiscount: can(user, "payments:discount") }`.

When `gateway` is present, spread these fields into the `tx.payment.create` data in both helpers:

```ts
gatewayPaymentId: gateway.gatewayPaymentId,
gatewayOrderId: gateway.gatewayOrderId ?? null,
gatewaySubscriptionId: gateway.gatewaySubscriptionId ?? null,
gatewayStatus: gateway.gatewayStatus,
gatewayFeePaise: gateway.gatewayFeePaise ?? null
```

Do not change numbering, balance, status, audit, coupon, enquiry, batch, or response logic.

- [ ] **Step 3: Run the existing billing suite**

Run: `cd api && npx vitest run test/billing.e2e-spec.ts`
Expected: PASS with the same assertions, including receipt/invoice numbering and partial payments.

- [ ] **Step 4: Commit**

```bash
git add api/src/billing/billing.service.ts
git commit -m "refactor(billing): extract shared ledger transaction helpers"
```

---

### Task 5: Payment order quote, create, and read

**Files:**
- Create: `api/src/payments/payments.schemas.ts`
- Create: `api/src/payments/payment-orders.service.ts`
- Create: `api/src/payments/payments.controller.ts`
- Create: `api/src/payments/payments.module.ts`
- Modify: `api/src/app.module.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /api/v1/payments/orders` → `{ order, checkout }`.
- Produces: `GET /api/v1/payments/orders/:id` → `{ order, payment_id, receipt_no }`.
- Produces: `PaymentOrdersService.create(user, input)`, `.get(user, id)`.
- `OrderCheckoutResponse` and `OrderStatusResponse` exactly as in the spec.

- [ ] **Step 1: Write the failing order tests**

Create `api/test/payments.e2e-spec.ts` with the `billing.e2e-spec.ts` scaffolding: reset DB, two branches, owner/manager/front-desk/trainer users in branch A, a front-desk user in branch B, login agents (`owner`, `desk`, `manager`, `trainer`, `otherDesk`), `createClient`, `createPlan`, and `sell`. Declare `let app: INestApplication` and assign `app = ctx.app`; type `defaultClient` as the full client row (not `{ id: number }`) so `defaultClient.phone` compiles. Import `request` from `supertest` and `addDays`, `planEndDate`, `todayISO` from `../src/common/dates.js`. In `beforeAll`, set `process.env.RAZORPAY_PROVIDER = "mock"` before `createTestApp()` so a developer's `.env` cannot switch the suite to live mode. Set `cgst_rate`/`sgst_rate` to `"9"` in the tax test only.

```ts
it("quotes dues from the outstanding balance and returns mock checkout data", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  expect(res.body.order.amount_paise).toBe(100000);
  expect(res.body.order.gateway_order_id).toMatch(/^order_mock_/);
  expect(res.body.checkout).toMatchObject({ provider: "mock", mock: true, key_id: null });
  expect(res.body.checkout.prefill.contact).toBe(defaultClient.phone);
});

it("quotes a renewal with tax and the next start date", async () => {
  await ctx.prisma.setting.createMany({ data: [
    { branchId, key: "cgst_rate", value: "9" },
    { branchId, key: "sgst_rate", value: "9" }
  ] });
  const sale = await sell({ startDate: addDays(todayISO(), -5) }).expect(201);
  const expectedStart = addDays(sale.body.subscription.end_date, 1);
  const expectedEnd = planEndDate(expectedStart, 1, "months");
  const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
    .expect(201);
  expect(res.body.order.amount_paise).toBe(236000);
  const order = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id: res.body.order.id } });
  expect(order.startDate?.toISOString().slice(0, 10)).toBe(expectedStart);
  expect(order.endDate?.toISOString().slice(0, 10)).toBe(expectedEnd);
});

it("rejects a zero balance, a trainer, and another branch", async () => {
  const paid = await sell({ receivedAmountPaise: 200000 }).expect(201);
  await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
    .expect(400);
  await trainer.post("/api/v1/payments/orders").set("x-csrf-token", trainerCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
    .expect(403);
  await otherDesk.post("/api/v1/payments/orders").set("x-csrf-token", otherDeskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: paid.body.subscription.id })
    .expect(404);
});

it("rejects a balance under the 100 paise gateway minimum", async () => {
  const sale = await sell({ receivedAmountPaise: 199950 }).expect(201);
  const res = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(400);
  expect(res.body.error.code).toBe("PAYMENT_AMOUNT_INVALID");
});

it("rejects a non-INR branch for an order", async () => {
  await ctx.prisma.branch.update({ where: { id: branchId }, data: { currency: "USD" } });
  await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
    .expect(400);
});

it("hides an order from another branch", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  await otherDesk.get(`/api/v1/payments/orders/${created.body.order.id}`).expect(404);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: FAIL with 404 on `/payments/orders`.

- [ ] **Step 3: Implement the schemas, service, controller, and module**

`payments.schemas.ts` exports `createOrderSchema`, `mockPaySchema`, `createMandateSchema`, `listMandatesQuerySchema`, and their inferred types. `createOrderSchema` is strict and refines: `dues` requires `subscriptionId`; `renewal` requires `planId`.

`PaymentOrdersService.create`:

1. `const branchId = resolveBranchId(user)`.
2. Load the client in the branch, or 404 `NOT_FOUND`. Load the branch and require `currency === "INR"`, else 400 `GATEWAY_CURRENCY_UNSUPPORTED`.
3. Quote in a transaction:
   - **Dues:** subscription must match `id`, `branchId`, `clientId`, and not be cancelled. `amount = await billing.balanceInTx(tx, id, totalAmountPaise)`. `<= 0` → `PAYMENT_NOT_DUE`; `< 100` → `PAYMENT_AMOUNT_INVALID`. Selling/tax snapshots are zero.
   - **Renewal:** plan must match `id`, `branchId`, `active`, and not be a free trial; inactive → `PLAN_INACTIVE`, missing → `PLAN_NOT_FOUND`. Selling = `discountPricePaise || pricePaise`. Read the `cgst_rate`/`sgst_rate` setting rows in the transaction (as `createSale` does), call `taxInclusiveTotal`. Reject `< 100` with `PAYMENT_AMOUNT_INVALID`. The latest non-cancelled subscription by `endDate desc` supplies the default trainer. Start = `input.startDate ?? max(today, day after that subscription's end)`. If `trainerId` is supplied, require an active trainer in the branch and use it instead. End = `planEndDate(start, tenureValue, tenureUnit)`.
4. Reuse a `created` order with the same branch/client/purpose/subscription/plan/amount created in the last 10 minutes; return it without a provider call.
5. Insert the row with `receipt` set to `PO-${randomUUID()}`, status `creating`, the money snapshots, `trainerId`/`startDate`/`endDate` for renewal, and `createdBy: user.id`. Write audit `payment.order.create` with the order id and amount.
6. Call `provider.createOrder({ amountPaise, receipt, notes: { branch_id, client_id, order_id } })`; update `gatewayOrderId` and status `created`. On failure update status `failed` with a short reason and throw 502 `GATEWAY_UNAVAILABLE`.
7. Return the spec response, using `branch.name` and `client.firstName/lastName/email/phone`. Serialize explicitly to snake_case: `gateway_order_id`, `amount_paise`, `currency`, `purpose`, `status`; dates as `isoDate` strings. Write `startDate`/`endDate` to Prisma with `dateOnly(...)`.

`get` is branch-scoped, returns 404 `ORDER_NOT_FOUND`, and includes `payment_id`/`receipt_no`: when `order.gatewayPaymentId` is non-null, look up `payment.findUnique({ where: { gatewayPaymentId: order.gatewayPaymentId } })`; otherwise return null for both. Serialize `failure_reason` and the order fields explicitly.

Controller routes: `POST /payments/orders` (`billing:sell`, CSRF), `GET /payments/orders/:id` (`billing:read`). Name the controller class `GatewayPaymentsController` so it does not collide with the existing billing `PaymentsController` at `api/src/billing/payments.controller.ts`. `PaymentsModule` imports `AuthModule` (guards) and `BillingModule` (ledger and settings services), provides `PaymentOrdersService`, and is added to `app.module.ts`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for the order tests; later tests are not written yet.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments api/src/app.module.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): add staff payment order quotes"
```

---

### Task 6: Webhook endpoint, dues capture, and mock pay

**Files:**
- Create: `api/src/payments/staff-tasks.ts`
- Create: `api/src/payments/gateway-webhooks.service.ts`
- Create: `api/src/payments/gateway-webhooks.controller.ts`
- Modify: `api/src/payments/payment-orders.service.ts`
- Modify: `api/src/payments/payments.controller.ts`
- Modify: `api/src/payments/payments.module.ts`
- Modify: `api/src/main.ts`
- Modify: `api/test/helpers/test-app.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `GatewayWebhooksService.receive({ rawBody, signature, eventId })`.
- Produces: `GatewayWebhooksService.processMock(orderId, outcome, actorUserId)`.
- Produces: `POST /api/v1/payments/orders/:id/mock-pay` → `{ ok: true }`.
- Produces: `POST /api/v1/webhooks/razorpay` → `{ ok: true }`.
- Produces: `upsertStaffTask` and `closeStaffTasks` in `staff-tasks.ts`.

- [ ] **Step 1: Write the failing capture, duplicate, and signature tests**

Add a helper to the e2e spec:

```ts
import { createHmac, randomUUID } from "node:crypto";

const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "mock_webhook_secret";

function signed(event: unknown, eventId: string | null = randomUUID(), secret = webhookSecret) {
  const body = JSON.stringify(event);
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  const req = request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
    .set("content-type", "application/json").set("x-razorpay-signature", signature);
  if (eventId) req.set("x-razorpay-event-id", eventId);
  return req.send(body);
}

function capturedEvent(orderId: string, paymentId: string, amount: number) {
  return { event: "payment.captured", payload: { payment: { entity: {
    id: paymentId, order_id: orderId, amount, currency: "INR", fee: 100, tax: 18, status: "captured"
  } } } };
}
```

Tests:

```ts
it("captures a dues order exactly once through the ledger", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
    .set("x-csrf-token", deskCsrf).send({ outcome: "captured" }).expect(201);

  const status = await desk.get(`/api/v1/payments/orders/${created.body.order.id}`).expect(200);
  expect(status.body.order.status).toBe("paid");
  expect(status.body.receipt_no).toMatch(/^RCPT-\d{6}$/);
  const payment = await ctx.prisma.payment.findUniqueOrThrow({ where: { id: status.body.payment_id } });
  expect(payment).toMatchObject({ amountPaise: 100000, mode: "Razorpay", gatewayStatus: "captured" });
  expect(payment.invoiceNo).toMatch(/^INV-\d{6}$/);
  expect(payment.gatewayFeePaise).toBe(118);
  const sub = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: sale.body.subscription.id } });
  expect(sub.paymentStatus).toBe("paid");
  expect(await ctx.prisma.auditLog.count({ where: { action: "payment.gateway.capture" } })).toBe(1);
});

it("ignores the same event id and a second event with the same payment id", async () => {
  // create + capture as above, read payment.gatewayPaymentId and order.gatewayOrderId
  const event = capturedEvent(order.gatewayOrderId!, payment.gatewayPaymentId!, 100000);
  await signed(event, "evt_same").expect(200);
  await signed(event, "evt_same").expect(200);
  await signed(event, "evt_other").expect(200);
  expect(await ctx.prisma.payment.count({ where: { clientId: defaultClient.id } })).toBe(2);
});

it("returns 400 and stores nothing for a bad or tampered signature", async () => {
  const body = JSON.stringify(capturedEvent("order_x", "pay_x", 100));
  const signature = createHmac("sha256", webhookSecret).update(body).digest("hex");
  await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
    .set("content-type", "application/json").set("x-razorpay-signature", "0".repeat(64))
    .send(body).expect(400);
  await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
    .set("content-type", "application/json").send(body).expect(400);
  await request(app.getHttpServer()).post("/api/v1/webhooks/razorpay")
    .set("content-type", "application/json").set("x-razorpay-signature", signature)
    .send(JSON.stringify(capturedEvent("order_x", "pay_x", 200))).expect(400);
  expect(await ctx.prisma.webhookEvent.count()).toBe(0);
});

it("dedupes concurrent deliveries of the same payment", async () => {
  // create order, then:
  const event = capturedEvent(order.gatewayOrderId!, "pay_concurrent", order.amountPaise);
  const [a, b] = await Promise.all([signed(event, "evt_a"), signed(event, "evt_b")]);
  expect([a.status, b.status]).toEqual([200, 200]);
  expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_concurrent" } })).toBe(1);
});

it("moves an over-balance capture to review after a manual payment", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const order = await ctx.prisma.paymentOrder.create({
    data: {
      branchId, clientId: defaultClient.id, purpose: "dues",
      subscriptionId: sale.body.subscription.id, receipt: "PO-late",
      amountPaise: 100000, status: "created", gatewayOrderId: "order_late"
    }
  });
  await desk.post(`/api/v1/subscriptions/${sale.body.subscription.id}/payments`)
    .set("x-csrf-token", deskCsrf)
    .send({ amountPaise: 100000, mode: "Cash", paidAt: todayISO() }).expect(201);
  const res = await signed(capturedEvent(order.gatewayOrderId!, "pay_late", 100000), "evt_late");
  expect(res.status).toBe(200);
  expect((await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { eventId: "evt_late" } })).status)
    .toBe("needs_review");
  expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review" } })).toBe(1);
  expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_late" } })).toBe(0);
});
```

Also add: missing event id falls back to the body hash (send the same body twice without the header → one event row); a different body with the same `payment.id` (for example a different amount) → 200 and still one payment; and a non-JSON body → 400. The unknown-event test arrives in Task 11.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: FAIL with 404 on `/webhooks/razorpay` and `/mock-pay`.

- [ ] **Step 3: Enable raw bodies and implement the webhook service**

In `api/src/main.ts`, create the app with `NestFactory.create(AppModule, { rawBody: true })`. In `api/test/helpers/test-app.ts`, use `moduleRef.createNestApplication({ rawBody: true })`.

`staff-tasks.ts` exports:

```ts
export async function upsertStaffTask(tx: Prisma.TransactionClient, input: {
  branchId: number; clientId?: number | null; kind: string; title: string;
  body?: string | null; dueDate: string; metadata: Prisma.InputJsonValue;
  dedupePath: string[]; dedupeValue: string | number;
}): Promise<void>;
export async function closeStaffTasks(
  tx: Prisma.TransactionClient, branchId: number, kind: string,
  dedupePath: string[], dedupeValue: string | number
): Promise<void>;
```

`upsertStaffTask` finds an open task with `{ branchId, kind, status: "open", metadata: { path: dedupePath, equals: dedupeValue } }`; updates its title/body/dueDate/metadata when found, otherwise creates it. Write `dueDate` with `dateOnly(dueDate)`. `closeStaffTasks` uses `updateMany` with the same filter and `{ status: "done" }`.

`GatewayWebhooksService.receive`:

1. Parse JSON; require a string `event` and an object `payload`, else 400 `WEBHOOK_BAD_PAYLOAD`.
2. `secret = env.RAZORPAY_WEBHOOK_SECRET ?? "mock_webhook_secret"`; verify the signature over `rawBody`, else 400 `INVALID_SIGNATURE` without storing.
3. `eventId = gatewayEventId(rawBody, header)`.
4. Insert a `WebhookEvent` row with gateway `"razorpay"`, `eventType: event`, `payload: parsed`, status `received`; on a unique conflict continue.
5. Claim with `updateMany` where `eventId` and status in `received`/`failed`, or status `processing` with `createdAt < now - 60s`; set status `processing`. If no row is claimed, return `{ ok: true }`.
6. Run `dispatch` in one transaction. On success set status `processed` and `processedAt`. On `ignored` set status `ignored` and `processedAt`. On a domain review set `needs_review` and `processedAt`. On an unexpected exception set `failed` and throw 500.
7. Return `{ ok: true }`.

`processMock(orderId, outcome, actorUserId)` loads the order branch-scoped (404 `ORDER_NOT_FOUND`), builds a synthetic `payment.captured` or `payment.failed` event with a `pay_mock_<uuid>` id, `order_id: order.gatewayOrderId`, fee `100`, tax `18`, and the order amount, inserts a `WebhookEvent` with gateway `"mock"`, event id `mock_<uuid>`, `eventType` and `payload`, and runs the same dispatch. `mock-pay` rejects when the provider is not `mock` with 403 `MOCK_ONLY`, and when the order is already `paid` with 400 `ORDER_NOT_PAYABLE`. Reject a missing `rawBody` in `receive` with 400 `WEBHOOK_BAD_PAYLOAD`.

The `payment.captured` handler:

1. Read `payload.payment.entity`; require `id`, `order_id`, `amount`, `currency`.
2. Load the order by `gatewayOrderId`. If the payment has a `subscription_id` and no order matches, return `ignored` — `subscription.charged` owns mandate charges. If there is no order and no `subscription_id`, return `needs_review`; attach a task and write `payment.gateway.review` only when `payment.notes.branch_id` resolves to a branch.
3. If the order is `paid` or a payment with that `gatewayPaymentId` exists, return `processed`.
4. Require `currency === "INR"` and `amount <= order.amountPaise`; a higher amount is `needs_review` with a `gateway_review` task.
5. Lock the order row with `SELECT id FROM payment_orders WHERE id = ${id} FOR UPDATE`; re-read and repeat the paid check.
6. Dues: re-check the balance in the transaction; if `amount > balance`, create a `gateway_review` task, write `payment.gateway.review`, and return `needs_review`. Otherwise call `billing.addPaymentInTx` with context `{ branchId: order.branchId, actorUserId: order.createdBy, canDiscount: false }`, mode `Razorpay`, `paidAt: todayISO()`, and gateway meta including `gatewayFeePaise: (payment.fee ?? 0) + (payment.tax ?? 0)`. Catch `PAYMENT_EXCEEDS_BALANCE` from the helper and convert it to the same `needs_review` path, so a concurrent manual payment never returns 500 or over-credits.
7. Renewal: call `billing.createSaleInTx` with context `{ branchId: order.branchId, actorUserId: order.createdBy, canDiscount: false }`, the order snapshots (including `trainerId`, `startDate`, `endDate`, selling, CGST, SGST), `receivedAmountPaise: amount`, `paymentMode: "Razorpay"`, `invoiceDate: todayISO()`, and `previousSubscriptionId` = the member's latest non-cancelled subscription.
8. Update the order to `paid` with `gatewayPaymentId`; close `payment_failed` and `partial_payment` tasks for the order.
9. Write `payment.gateway.capture` audit with `userId: order.createdBy`.
10. Return `processed`.

Catch Prisma `P2002` on `payments_gateway_payment_id_key` outside the transaction, mark the event `processed`, and return 200; never return 500 for a duplicate payment.

Controller `POST /webhooks/razorpay` takes `RawBodyRequest<Request>` and the two headers, calls `receive`, and has no guards.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for capture, duplicates, signature, concurrency, and over-balance review.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments api/src/main.ts api/test/helpers/test-app.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): process razorpay webhooks and mock captures"
```

---

### Task 7: Renewal capture, partial capture, and review tasks

**Files:**
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Consumes: `createSaleInTx`, `upsertStaffTask` from earlier tasks.
- Produces: `payment.captured` renewal allocation, partial capture, and overpayment review.

- [ ] **Step 1: Write the failing renewal and partial tests**

```ts
it("captures a renewal order into a linked subscription", async () => {
  const sale = await sell({ startDate: addDays(todayISO(), -5) }).expect(201);
  const expectedStart = addDays(sale.body.subscription.end_date, 1);
  const expectedEnd = planEndDate(expectedStart, 1, "months");
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "renewal", planId: defaultPlan.id })
    .expect(201);
  await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
    .set("x-csrf-token", deskCsrf).send({ outcome: "captured" }).expect(201);

  const rows = await ctx.prisma.subscription.findMany({
    where: { clientId: defaultClient.id }, orderBy: { id: "asc" }
  });
  expect(rows).toHaveLength(2);
  expect(rows[1]).toMatchObject({
    previousSubscriptionId: sale.body.subscription.id,
    totalAmountPaise: 200000,
    paymentStatus: "paid"
  });
  expect(rows[1].startDate.toISOString().slice(0, 10)).toBe(expectedStart);
  expect(rows[1].endDate.toISOString().slice(0, 10)).toBe(expectedEnd);
});

it("records a partial capture and opens one partial task", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  await signed(capturedEvent(created.body.order.gateway_order_id, "pay_partial", 40000), "evt_partial")
    .expect(200);

  const sub = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: sale.body.subscription.id } });
  expect(sub.paymentStatus).toBe("partial");
  const payment = await ctx.prisma.payment.findUniqueOrThrow({ where: { gatewayPaymentId: "pay_partial" } });
  expect(payment.amountPaise).toBe(40000);
  expect(await ctx.prisma.staffTask.count({ where: { kind: "partial_payment", status: "open" } })).toBe(1);
});

it("reviews an overpayment without allocating it", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  await signed(capturedEvent(created.body.order.gateway_order_id, "pay_over", 100001), "evt_over")
    .expect(200);
  expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_over" } })).toBe(0);
  expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review" } })).toBe(1);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "renewal|partial|overpayment"`
Expected: FAIL on the renewal/partial assertions.

- [ ] **Step 3: Implement the renewal and review branches**

Extend the `payment.captured` handler with the renewal branch described in Task 6 step 3. For a renewal, the invoice total must be the quote total, never the captured amount; `createSaleInTx` already computes `total` from the snapshots and sets `paymentStatus` to `pending` when `received < total`.

For an overpayment or an amount that no longer fits the balance, call `upsertStaffTask` with kind `gateway_review`, title `Online payment needs review`, body containing the reason, due today, and metadata `{ orderId, gatewayOrderId, gatewayPaymentId, amountPaise, reason }`; dedupe by `["orderId"]`. Write audit `payment.gateway.review` with the order's `createdBy`.

For a partial capture, after the ledger write call `upsertStaffTask` with kind `partial_payment`, due today, metadata `{ orderId, gatewayPaymentId, amountPaise, expectedPaise }`, dedupe by `["orderId"]`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for renewal, partial, and overpayment.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments/gateway-webhooks.service.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): allocate renewals and flag partial or excess captures"
```

---

### Task 8: Failed payments, dunning setting, and task closure

**Files:**
- Modify: `api/src/billing/billing.schemas.ts`
- Modify: `api/src/billing/billing-settings.service.ts`
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `dunning_retry_days` in `GET/PATCH /billing/settings`, default `2`, integer 1–30.
- Produces: `payment.failed` handling with a deduped `payment_failed` task.
- Produces: task closure on a later capture.

- [ ] **Step 1: Write the failing failure and settings tests**

```ts
it("opens one dunning task on failure and closes it on capture", async () => {
  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  const id = created.body.order.id;
  await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
    .send({ outcome: "failed" }).expect(201);
  await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
    .send({ outcome: "failed" }).expect(201);

  const tasks = await ctx.prisma.staffTask.findMany({ where: { kind: "payment_failed" } });
  expect(tasks).toHaveLength(1);
  expect(tasks[0].status).toBe("open");
  expect(tasks[0].dueDate?.toISOString().slice(0, 10)).toBe(addDays(todayISO(), 2));
  expect((await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { id } })).status).toBe("failed");
  expect(await ctx.prisma.payment.count({ where: { subscriptionId: sale.body.subscription.id } })).toBe(1);

  await desk.post(`/api/v1/payments/orders/${id}/mock-pay`).set("x-csrf-token", deskCsrf)
    .send({ outcome: "captured" }).expect(201);
  expect((await ctx.prisma.staffTask.findUniqueOrThrow({ where: { id: tasks[0].id } })).status).toBe("done");
});

it("round-trips dunning_retry_days and uses it for the due date", async () => {
  const updated = await owner.patch("/api/v1/billing/settings").set("x-csrf-token", ownerCsrf)
    .send({ cgstRate: 0, sgstRate: 0, expiringDays: 7, freezeMaxDays: 30,
      receiptPrefix: "RCPT", invoicePrefix: "INV", dunningRetryDays: 5 })
    .expect(200);
  expect(updated.body.dunning_retry_days).toBe(5);

  const sale = await sell({ receivedAmountPaise: 100000 }).expect(201);
  const created = await desk.post("/api/v1/payments/orders").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, purpose: "dues", subscriptionId: sale.body.subscription.id })
    .expect(201);
  await desk.post(`/api/v1/payments/orders/${created.body.order.id}/mock-pay`)
    .set("x-csrf-token", deskCsrf).send({ outcome: "failed" }).expect(201);
  const task = await ctx.prisma.staffTask.findFirstOrThrow({ where: { kind: "payment_failed" } });
  expect(task.dueDate?.toISOString().slice(0, 10)).toBe(addDays(todayISO(), 5));
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "dunning|failure"`
Expected: FAIL because `dunning_retry_days` is rejected and no task is created.

- [ ] **Step 3: Implement the setting and failure handler**

Add `dunningRetryDays: z.number().int().min(1).max(30).optional()` to `billingSettingsSchema` so existing PATCH callers that omit it keep working. Default `2` in `DEFAULTS` (which also feeds `KEYS`), add the field to `BillingSettingsJson` and `read()`, and keep the JSON field name `dunning_retry_days`.

In `update`, add `dunning_retry_days` to `values` only when `input.dunningRetryDays !== undefined`, and change the write loop to iterate `Object.entries(values)` instead of `KEYS` so an omitted field preserves the stored value rather than resetting it to the default. The other settings stay required, so this only affects the new field.

Add a public `dunningRetryDays(tx, branchId)` to the same service for the webhook: read the `dunning_retry_days` setting row through `tx`, fall back to `2`, and clamp the parsed number to 1–30.

`payment.failed` handler:

1. Read `payload.payment.entity`; require `id` and optionally `order_id`, `subscription_id`, `error_description`.
2. Resolve the order by `gatewayOrderId` when present; if found, lock its row with `SELECT id FROM payment_orders WHERE id = ${id} FOR UPDATE`, then update it to `failed` with a short `failureReason` using `updateMany({ where: { id, status: { not: "paid" } } })` so a concurrent capture cannot be overwritten.
3. Resolve the mandate by `gatewaySubscriptionId` when `subscription_id` is present; lock its row the same way, but do not change its status here.
4. Resolve `branchId`/`clientId` from the order or mandate. If neither resolves, return `needs_review` without a task.
5. Read `dunning_retry_days` for the branch (default 2, clamp 1–30).
6. `upsertStaffTask` with kind `payment_failed`, title `Payment failed for <member name>`, body the gateway reason, due `today + days`, metadata `{ orderId?, mandateId?, gatewayOrderId?, gatewayPaymentId, amountPaise, reason }`, dedupe by `["orderId"]` or `["mandateId"]`.
7. Audit `payment.gateway.failed` with the order/mandate `createdBy`; return `processed`.

On a later capture, `closeStaffTasks` already runs for `payment_failed` and `partial_payment` with the order id.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for dunning and failure.

- [ ] **Step 5: Commit**

```bash
git add api/src/billing/billing.schemas.ts api/src/billing/billing-settings.service.ts \
  api/src/payments/gateway-webhooks.service.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): add failed-payment dunning tasks"
```

---

### Task 9: Mandates — plan creation, subscription setup, and listing

**Files:**
- Create: `api/src/payments/mandates.service.ts`
- Modify: `api/src/payments/payments.controller.ts`
- Modify: `api/src/payments/payments.module.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `POST /api/v1/payments/mandates` → `{ mandate, provider, mock }`.
- Produces: `GET /api/v1/payments/mandates?clientId=` → `{ rows }`.
- Produces: `MandatesService.create(user, input)`, `.list(user, clientId)`.

- [ ] **Step 1: Write the failing mandate tests**

```ts
it("creates a mandate, caches the gateway plan, and reuses an open mandate", async () => {
  const first = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  expect(first.body.mandate.gateway_subscription_id).toMatch(/^sub_mock_/);
  expect(first.body.mandate.short_url).toMatch(/^https:\/\/rzp\.io\/mock\//);
  expect(first.body.mandate.amount_paise).toBe(200000);
  const plan = await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } });
  expect(plan.gatewayPlanId).toMatch(/^plan_mock_/);

  const second = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  expect(second.body.mandate.id).toBe(first.body.mandate.id);
  expect(await ctx.prisma.gatewaySubscription.count()).toBe(1);

  const list = await desk.get(`/api/v1/payments/mandates?clientId=${defaultClient.id}`).expect(200);
  expect(list.body.rows).toHaveLength(1);
});

it("rejects a 6-day plan and an amount above the UPI cap before calling the provider", async () => {
  const short = await createPlan({ tenureValue: 6, tenureUnit: "days" });
  await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: short.id }).expect(400);
  expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: short.id } })).gatewayPlanId)
    .toBeNull();

  const expensive = await createPlan({ pricePaise: 10000001, discountPricePaise: 10000001 });
  await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: expensive.id }).expect(400);
  expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: expensive.id } })).gatewayPlanId)
    .toBeNull();
});

it("rejects a non-INR branch", async () => {
  await ctx.prisma.branch.update({ where: { id: branchId }, data: { currency: "USD" } });
  await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(400);
});

it("rejects a front desk user from another branch", async () => {
  await otherDesk.post("/api/v1/payments/mandates").set("x-csrf-token", otherDeskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(404);
  await otherDesk.get(`/api/v1/payments/mandates?clientId=${defaultClient.id}`).expect(404);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "mandate"`
Expected: FAIL with 404.

- [ ] **Step 3: Implement the mandate service**

`create`:

1. Branch-scope the client and plan; read the `cgst_rate`/`sgst_rate` setting rows in the transaction; reject a non-INR branch with `GATEWAY_CURRENCY_UNSUPPORTED`, a free trial, a non-positive price, `< 100` paise with `PAYMENT_AMOUNT_INVALID`, and a tax-inclusive total above `10000000` paise with `GATEWAY_AMOUNT_UNSUPPORTED`.
2. Reuse a `GatewaySubscription` for the same client and plan, with the same quoted amount, and status in `created`, `authenticated`, `active`, `pending`; return it. A price change therefore creates a fresh mandate rather than returning a stale amount.
3. Ensure `gatewayPlanId`: if null, map the period with `gatewayPeriod` (a tenure error throws before any provider call, leaving `gatewayPlanId` null), then call `provider.createPlan` with the tax-inclusive amount, the mapped period/interval, name `<plan name> — <branch code>`, and notes `{ branch_id, plan_id }`. Persist with `updateMany({ where: { id, gatewayPlanId: null }, data: { gatewayPlanId } })`; if another request won, re-read and use its id.
4. Compute the start date: the day after the member's latest subscription `endDate` when that is in the future, otherwise today. `mandateStartAt(startDate)` gives the optional `start_at`. `expireBy` = now + 7 days in Unix seconds.
5. Call `provider.createSubscription` with `planId`, `totalCount: mandateTotalCount(plan.tenureValue, plan.tenureUnit)`, `startAt`, `expireBy`, and notes `{ branch_id, client_id, plan_id }`.
6. Insert `GatewaySubscription` with branch/client/plan, `amountPaise`, the selling/CGST/SGST snapshots, provider id, status, short URL, total count, paid count 0, `currentStart = dateOnly(startDate)`, `currentEnd = dateOnly(planEndDate(startDate, tenureValue, tenureUnit))`, `createdBy`.
7. Audit `mandate.create`; return the spec response.

`list` is branch-scoped by client (404 `NOT_FOUND` when the client is not in the branch), newest first, and returns `{ rows }` with the same mandate fields. Serialize explicitly: `gateway_subscription_id`, `short_url`, `status`, `amount_paise`, `plan_id`, and `current_start`/`current_end` as `isoDate` strings.

Controller routes: `POST /payments/mandates` (`billing:sell`, CSRF), `GET /payments/mandates` (`billing:read`). Register `MandatesService` in the module.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for mandate create, reuse, list, and boundaries.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments api/test/payments.e2e-spec.ts
git commit -m "feat(payments): set up upi autopay mandates"
```

---

### Task 10: Subscription webhooks — charges, halts, and status

**Files:**
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.expired`, `subscription.paused`, `subscription.resumed`.
- Produces: `mandate.charge`, `mandate.halted`, `mandate.cancel`, `mandate.review` audits.

- [ ] **Step 1: Write the failing subscription tests**

```ts
function subscriptionEvent(event: string, subId: string, overrides: Record<string, unknown> = {}) {
  return { event, payload: { subscription: { entity: {
    id: subId, status: event.split(".")[1], current_start: 1796085000,
    current_end: 1798677000, paid_count: 1, total_count: 121, ...overrides
  } } } };
}

it("charges a mandate into one renewal and payment", async () => {
  const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  const subId = mandate.body.mandate.gateway_subscription_id;
  const event = { event: "subscription.charged", payload: {
    subscription: { entity: { id: subId, status: "active", current_start: 1796085000,
      current_end: 1798677000, paid_count: 1, total_count: 121 } },
    payment: { entity: { id: "pay_charge_1", subscription_id: subId, amount: 200000,
      currency: "INR", fee: 236, tax: 36, status: "captured" } }
  } };
  await signed(event, "evt_charge").expect(200);
  await signed(event, "evt_charge").expect(200);
  await signed({ ...event, payload: { ...event.payload,
    payment: { entity: { ...event.payload.payment.entity, id: "pay_charge_1" } } } }, "evt_charge_2")
    .expect(200);

  expect(await ctx.prisma.payment.count({ where: { gatewayPaymentId: "pay_charge_1" } })).toBe(1);
  expect(await ctx.prisma.subscription.count({ where: { clientId: defaultClient.id } })).toBe(1);
  const row = await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } });
  expect(row).toMatchObject({ status: "active", paidCount: 1 });
});

it("halts a mandate with one task and cancels without another", async () => {
  const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  const subId = mandate.body.mandate.gateway_subscription_id;
  await signed(subscriptionEvent("subscription.halted", subId), "evt_halt").expect(200);
  await signed(subscriptionEvent("subscription.halted", subId), "evt_halt_2").expect(200);
  expect(await ctx.prisma.staffTask.count({ where: { kind: "autopay_halted", status: "open" } })).toBe(1);
  expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
    .toBe("halted");

  await signed(subscriptionEvent("subscription.cancelled", subId), "evt_cancel").expect(200);
  expect((await ctx.prisma.gatewaySubscription.findUniqueOrThrow({ where: { gatewaySubscriptionId: subId } })).status)
    .toBe("cancelled");
});
```

Add: `subscription.authenticated` updates status/dates without a payment; `subscription.resumed` closes the halted task; `subscription.pending` creates the same deduped task; and a `payment.failed` event with a `subscription_id` and no order creates one `payment_failed` task, leaves the mandate status unchanged, and writes no payment row.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "subscription"`
Expected: FAIL because the events are ignored.

- [ ] **Step 3: Implement the subscription handlers**

For `subscription.authenticated`/`activated`/`cancelled`/`completed`/`expired`/`paused`: load the mandate by `subscription.id`, lock its row with `SELECT id FROM gateway_subscriptions WHERE id = ${mandate.id} FOR UPDATE`, update `status`, `currentStart`/`currentEnd` when the entity provides timestamps (convert them the same way as step 6 below), and audit. Use `mandate.cancel` for `cancelled` and `mandate.review` when the mandate is missing but a branch resolves from notes. `resumed` also closes the open `autopay_halted` task for the mandate.

For `subscription.charged`:

1. Load the mandate by `subscription.id`; missing → `needs_review` (task and `mandate.review` audit when notes resolve a branch).
2. Require `payload.payment.entity`; missing → `needs_review`.
3. Require INR and `payment.amount === mandate.amountPaise`; otherwise `needs_review` with a `gateway_review` task and `payment.gateway.review` audit.
4. If a payment with that gateway id exists, refresh the mandate dates/paid count and return `processed`.
5. Lock the mandate row, re-read, and repeat the payment check.
6. Start = `current_start` when present, else `max(today, day after mandate.currentEnd)`. End = `current_end` when present, else `planEndDate(start, plan.tenureValue, plan.tenureUnit)`. Convert epoch seconds with `todayISO(new Date(seconds * 1000))`, which formats in IST; never use `isoDate(new Date(...))`, which would shift an IST-midnight timestamp to the previous UTC day.
7. Call `createSaleInTx` with context `{ branchId: mandate.branchId, actorUserId: mandate.createdBy, canDiscount: false }`, the mandate's selling/CGST/SGST snapshots, `receivedAmountPaise: payment.amount`, `paymentMode: "Razorpay"`, `invoiceDate: todayISO()`, `previousSubscriptionId` = the member's latest non-cancelled subscription, and `trainerId` from that subscription. Pass gateway meta with the mandate id and `gatewayFeePaise: (payment.fee ?? 0) + (payment.tax ?? 0)`.
8. Update the mandate to `active`, `paidCount` from the entity, and the cycle dates. Close `autopay_halted` for the mandate.
9. Audit `mandate.charge`; return `processed`.

For `subscription.pending`/`halted`: load and lock the mandate row the same way, update status, upsert `autopay_halted` due today + `dunning_retry_days`, metadata `{ mandateId, gatewaySubscriptionId, planId, amountPaise, reason, gatewayPaymentId? }` using the event's payment id when present, dedupe by `["mandateId"]`, audit `mandate.halted`, return `processed`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for all subscription events.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments/gateway-webhooks.service.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): process autopay charges and halts"
```

---

### Task 11: Refund, dispute, and unknown events

**Files:**
- Modify: `api/src/payments/gateway-webhooks.service.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `refund.created` and `payment.dispute.created` → `gateway_review` task, no ledger change.
- Produces: unknown event type → stored, `ignored`, 200.

- [ ] **Step 1: Write the failing review tests**

```ts
it("stores a refund and opens one review task without touching the ledger", async () => {
  const sale = await sell({ receivedAmountPaise: 200000 }).expect(201);
  const payment = await ctx.prisma.payment.findFirstOrThrow({ where: { subscriptionId: sale.body.subscription.id } });
  const event = { event: "refund.created", payload: { refund: { entity: {
    id: "rfnd_1", payment_id: payment.gatewayPaymentId ?? "pay_manual", amount: 5000,
    status: "processed", notes: { branch_id: String(branchId) }
  } } } };
  await signed(event, "evt_refund").expect(200);
  await signed(event, "evt_refund").expect(200);
  expect(await ctx.prisma.staffTask.count({ where: { kind: "gateway_review", status: "open" } })).toBe(1);
  expect(await ctx.prisma.payment.count()).toBe(1);
});

it("stores an unknown event as ignored", async () => {
  await signed({ event: "payment.authorized", payload: {} }, "evt_unknown").expect(200);
  expect((await ctx.prisma.webhookEvent.findUniqueOrThrow({ where: { eventId: "evt_unknown" } })).status)
    .toBe("ignored");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "refund|unknown"`
Expected: FAIL because no task is created.

- [ ] **Step 3: Implement the review and ignore branches**

For `refund.created` read `payload.refund.entity`; for `payment.dispute.created` read `payload.dispute.entity`. Resolve the branch/client from the payment id when the payment exists locally; otherwise from `notes.branch_id`. Create a `gateway_review` task with the event id, entity id, amount, and reason, deduped by `["eventId"]`. Write `payment.gateway.review` audit when a branch resolves. Return `processed` when a branch resolves; return `needs_review` without a task when it does not, so the stored event is visible.

For every other event, return `ignored` and store the payload. Do not create a task.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for refund and unknown.

- [ ] **Step 5: Commit**

```bash
git add api/src/payments/gateway-webhooks.service.ts api/test/payments.e2e-spec.ts
git commit -m "feat(payments): review refunds and ignore unknown events"
```

---

### Task 12: Clear cached gateway plans on price or tax changes

**Files:**
- Modify: `api/src/billing/catalog.service.ts`
- Modify: `api/src/billing/billing-settings.service.ts`
- Test: `api/test/payments.e2e-spec.ts`

**Interfaces:**
- Produces: `MembershipPlan.gatewayPlanId = null` when price, discount price, tenure value, or tenure unit changes.
- Produces: `MembershipPlan.gatewayPlanId = null` for all branch plans when `cgst_rate` or `sgst_rate` changes.

- [ ] **Step 1: Write the failing invalidation tests**

```ts
it("clears the cached gateway plan when the price or tenure changes", async () => {
  const mandate = await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  expect(mandate.body.mandate.id).toBeTypeOf("number");

  await owner.patch(`/api/v1/plans/${defaultPlan.id}`).set("x-csrf-token", ownerCsrf)
    .send({ name: "Gold", pricePaise: 250000, discountPricePaise: 250000,
      tenureValue: 2, tenureUnit: "months" }).expect(200);
  expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } })).gatewayPlanId)
    .toBeNull();
});

it("clears branch gateway plans when a tax rate changes", async () => {
  await desk.post("/api/v1/payments/mandates").set("x-csrf-token", deskCsrf)
    .send({ clientId: defaultClient.id, planId: defaultPlan.id }).expect(201);
  await owner.patch("/api/v1/billing/settings").set("x-csrf-token", ownerCsrf)
    .send({ cgstRate: 9, sgstRate: 9, expiringDays: 7, freezeMaxDays: 30,
      receiptPrefix: "RCPT", invoicePrefix: "INV", dunningRetryDays: 2 }).expect(200);
  expect((await ctx.prisma.membershipPlan.findUniqueOrThrow({ where: { id: defaultPlan.id } })).gatewayPlanId)
    .toBeNull();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts -t "gateway plan"`
Expected: FAIL because `gatewayPlanId` stays set.

- [ ] **Step 3: Implement the invalidation**

In `CatalogService.updatePlan`, build `const data = this.planData(input)` once and compute `pricingChanged` by comparing `data.pricePaise`, `data.discountPricePaise`, `data.tenureValue`, and `data.tenureUnit` with the existing row (this reflects what will actually be written, including defaults for omitted fields). Merge `{ gatewayPlanId: null }` into `data` only when it changed, and pass `data` to `tx.membershipPlan.update`.

In `BillingSettingsService.update`, read the existing `cgst_rate`/`sgst_rate` rows inside the transaction before the upserts. If either parsed value differs from `input.cgstRate`/`input.sgstRate`, run:

```ts
await tx.membershipPlan.updateMany({
  where: { branchId, gatewayPlanId: { not: null } },
  data: { gatewayPlanId: null }
});
```

Leave other branches untouched.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && npx vitest run test/payments.e2e-spec.ts`
Expected: PASS for both invalidation tests.

- [ ] **Step 5: Commit**

```bash
git add api/src/billing/catalog.service.ts api/src/billing/billing-settings.service.ts \
  api/test/payments.e2e-spec.ts
git commit -m "fix(billing): clear cached gateway plans when pricing changes"
```

---

### Task 13: Frontend types and the dunning setting field

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/components/billing/billing-settings-form.tsx`
- Verify: `frontend` typecheck and lint

**Interfaces:**
- Produces: `BillingSettings.dunning_retry_days: number`.
- Produces: `PaymentOrderCheckout`, `PaymentOrderStatus`, `GatewayMandate`, `MandatesResponse` types for Tasks 14–15.

- [ ] **Step 1: Add the types and the field**

Add to `BillingSettings`:

```ts
dunning_retry_days: number;
```

Add the response types exactly as returned by the API:

```ts
export interface PaymentOrderCheckout {
  order: { id: number; gateway_order_id: string; amount_paise: number;
    currency: string; purpose: "dues" | "renewal"; status: string };
  checkout: { provider: "mock" | "razorpay"; key_id: string | null; name: string;
    prefill: { name: string; email: string | null; contact: string }; mock: boolean };
}
export interface PaymentOrderStatus {
  order: { id: number; gateway_order_id: string | null; amount_paise: number;
    currency: string; purpose: string; status: string; failure_reason: string | null };
  payment_id: number | null;
  receipt_no: string | null;
}
export interface GatewayMandate {
  id: number; gateway_subscription_id: string; short_url: string | null;
  status: string; amount_paise: number; plan_id: number;
  current_start: string; current_end: string;
}
export interface MandatesResponse { rows: GatewayMandate[]; }
```

In `billing-settings-form.tsx`, add `dunningRetryDays` to `SettingsForm`, map it in `toForm`, send it in the PATCH body, and add an input:

```tsx
<div className="space-y-2">
  <Label htmlFor="settings-dunning">Dunning retry days</Label>
  <Input id="settings-dunning" type="number" min="1" max="30" required
    disabled={!canWrite} value={form.dunningRetryDays}
    onChange={(event) => update({ dunningRetryDays: event.target.value })} />
</div>
```

Place it beside the freeze field; the existing grid handles the layout.

- [ ] **Step 2: Verify**

Run: `cd frontend && npm run typecheck`
Expected: PASS.
Run: `cd frontend && npm run lint`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/components/billing/billing-settings-form.tsx
git commit -m "feat(billing): add the dunning retry setting"
```

---

### Task 14: Collect online dialog

**Files:**
- Create: `frontend/src/components/billing/online-payment-dialogs.tsx`
- Modify: `frontend/src/components/billing/billing-action-dialog.tsx`
- Verify: `frontend` typecheck and lint

**Interfaces:**
- Produces: `CollectOnlineDialog` with props `{ open, onOpenChange, member, subscriptions, plans, settings }`, where `subscriptions` is `Subscription[]`, `plans` is `LookupPlan[]`, and `settings` is `BillingSettings` from `@/lib/types`.
- Consumes: `POST /payments/orders`, `POST /payments/orders/:id/mock-pay`, `GET /payments/orders/:id`.

- [ ] **Step 1: Implement the collect dialog**

Create `online-payment-dialogs.tsx` with `"use client"`. Use `useSession`, `useQueryClient`, `apiSend`, `apiGet`, `toast`, and the existing `Dialog`/`Button`/`Input`/`Label` primitives.

State: `purpose` (default `dues` when a payable subscription exists, else `renewal`), `planId`, `startDate`, `orderId`, `checkout`, `phase: "quote" | "checkout" | "waiting" | "failed" | "done"`.

Quote step: purpose toggle, subscription picker for dues, plan picker and start date for renewal, an amount preview computed from `settings.cgst_rate`/`sgst_rate` (display only), and an "Open checkout" button. Disable dues when no subscription has a positive balance, and renewal when there is no plan.

On submit:

```ts
const created = await apiSend<PaymentOrderCheckout>("/payments/orders", {
  csrfToken,
  body: {
    clientId: member.id, purpose,
    ...(purpose === "dues" ? { subscriptionId: Number(subscriptionId) } : {
      planId: Number(planId), startDate: startDate || undefined
    })
  }
});
setCheckout(created);
setOrderId(created.order.id);
setPhase("checkout");
```

Mock checkout: show "Test mode", the amount, and two buttons. "Simulate successful payment" calls `mock-pay` with `{ outcome: "captured" }`; "Simulate failure" calls it with `{ outcome: "failed" }`; then set `phase` to `waiting`.

Real checkout: load `https://checkout.razorpay.com/v1/checkout.js` with a script tag and a 10-second timeout. On load, open Checkout with `key`, `amount`, `currency: "INR"`, `order_id`, `name`, `prefill`, `handler: () => setPhase("waiting")`, and `modal: { ondismiss: () => setPhase("waiting") }`. If the script fails, show an error and do not mark success.

Poll while waiting:

```ts
const statusQuery = useQuery({
  queryKey: ["payment-order", orderId],
  queryFn: () => apiGet<PaymentOrderStatus>(`/payments/orders/${orderId}`),
  enabled: phase === "waiting" && orderId != null,
  refetchInterval: (query) => {
    const status = query.state.data?.order.status;
    return status === "paid" || status === "failed" ? false : 2000;
  }
});
```

A `useEffect` on `statusQuery.data` invalidates `member`, `members`, `dashboard`, `subscriptions`, and `payments`; on `paid` toasts success and closes; on `failed` sets `phase` to `failed` and shows `failure_reason`. Show a "Refresh status" button that calls `refetch()`.

The dialog never treats the Checkout callback as proof; only `status === "paid"` closes with success.

- [ ] **Step 2: Wire the button into the Billing panel**

Import `CollectOnlineDialog` and add `const [online, setOnline] = useState<"collect" | "autopay" | null>(null)`. Add a button after the mapped actions:

```tsx
<Button variant="outline" size="sm" disabled={!canPay && !canRenew}
  onClick={() => setOnline("collect")}>
  <CreditCard />
  Collect online
</Button>
```

Render the dialog at the end of the panel with explicit props:

```tsx
<CollectOnlineDialog
  open={online === "collect"}
  onOpenChange={(next) => setOnline(next ? "collect" : null)}
  member={member}
  subscriptions={subscriptions}
  plans={lookups.plans}
  settings={settings}
/>
```

`settings` is already narrowed to non-null after the panel's early return.

- [ ] **Step 3: Verify**

Run: `cd frontend && npm run typecheck`
Expected: PASS.
Run: `cd frontend && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/billing/online-payment-dialogs.tsx \
  frontend/src/components/billing/billing-action-dialog.tsx
git commit -m "feat(billing): add the collect-online checkout dialog"
```

---

### Task 15: Autopay dialog and mandate list

**Files:**
- Modify: `frontend/src/components/billing/online-payment-dialogs.tsx`
- Modify: `frontend/src/components/billing/billing-action-dialog.tsx`
- Verify: `frontend` typecheck and lint

**Interfaces:**
- Produces: `AutopayDialog` with props `{ open, onOpenChange, member, plans, settings }`, where `plans` is `LookupPlan[]` and `settings` is `BillingSettings`.
- Consumes: `POST /payments/mandates`, `GET /payments/mandates?clientId=`.

- [ ] **Step 1: Implement the autopay dialog**

Add `AutopayDialog` to the same file. Plan picker defaults to the first plan in `plans`. Show the tax-inclusive preview and a line explaining that the first debit happens after the current plan ends. On submit:

```ts
const created = await apiSend<{ mandate: GatewayMandate; provider: string; mock: boolean }>(
  "/payments/mandates",
  { csrfToken, body: { clientId: member.id, planId: Number(planId) } }
);
```

Show the result panel with the amount, status, and the authorization link. Add a copy button that calls `navigator.clipboard.writeText(short_url)` when `short_url` is present, and a short line: "Share this link with the member to authorize UPI Autopay."

Load existing mandates with:

```ts
const mandatesQuery = useQuery({
  queryKey: ["mandates", member.id],
  queryFn: () => apiGet<MandatesResponse>(`/payments/mandates?clientId=${member.id}`),
  enabled: open
});
```

Render them as a small table with plan id, amount, status, and a copy-link action. Invalidate `mandates` after a successful setup; `plans` is a server prop, so there is nothing to refetch there.

- [ ] **Step 2: Wire the button into the Billing panel**

Add a second button:

```tsx
<Button variant="outline" size="sm" disabled={!canRenew}
  onClick={() => setOnline("autopay")}>
  <Repeat />
  Set up autopay
</Button>
```

Import `Repeat` from `lucide-react`. Render `AutopayDialog` with explicit props:

```tsx
<AutopayDialog
  open={online === "autopay"}
  onOpenChange={(next) => setOnline(next ? "autopay" : null)}
  member={member}
  plans={lookups.plans}
  settings={settings}
/>
```

- [ ] **Step 3: Verify**

Run: `cd frontend && npm run typecheck`
Expected: PASS.
Run: `cd frontend && npm run lint`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/billing/online-payment-dialogs.tsx \
  frontend/src/components/billing/billing-action-dialog.tsx
git commit -m "feat(billing): add the upi autopay setup dialog"
```

---

### Task 16: OpenAPI, full verification, and evidence

**Files:**
- Regenerate: `frontend/src/lib/generated/api.ts` (if changed)
- Create: `docs/superpowers/plans/2026-11-29-phase-4b-evidence.md`

**Interfaces:**
- No new code. This task proves the whole branch.

- [ ] **Step 1: Regenerate OpenAPI types**

Run: `cd api && npm run openapi:generate`
Expected: exits 0. Commit `api/openapi.json` and `frontend/src/lib/generated/api.ts` if they changed.

- [ ] **Step 2: Run the full API suite**

Run: `cd api && npm test`
Expected: all suites pass, including `billing.e2e-spec.ts`, `payments.e2e-spec.ts`, and `gateway-*.spec.ts`. No test hits the network.

- [ ] **Step 3: Run the API and frontend builds**

Run: `cd api && npm run build`
Expected: PASS.
Run: `cd api && npm run lint`
Expected: PASS.
Run: `cd frontend && npm run typecheck && npm run lint && npm run build`
Expected: PASS.

- [ ] **Step 4: Manual mock verification**

Start the API and frontend with the mock provider. On a member with a balance:

1. Open "Collect online", create a dues order, click "Simulate successful payment", confirm the receipt number, reduced balance, and `Razorpay` payment mode.
2. Create another order, simulate failure, open the AI Today card, confirm the `payment_failed` staff task appears with the retry date.
3. Open "Set up autopay", create a mandate, copy the mock authorization link, and confirm the mandate row appears with status `created`.
4. Open Billing settings, change dunning retry days to 5, save, and confirm the next failure task uses today + 5.

- [ ] **Step 5: Write the evidence file**

Record the commands, pass counts, manual steps, and any deviation in `docs/superpowers/plans/2026-11-29-phase-4b-evidence.md`.

- [ ] **Step 6: Commit**

```bash
git add api/openapi.json frontend/src/lib/generated/api.ts \
  docs/superpowers/plans/2026-11-29-phase-4b-evidence.md
git commit -m "docs(evidence): record phase 4b verification"
```

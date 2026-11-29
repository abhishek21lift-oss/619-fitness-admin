# Phase 4b — Razorpay gateway payments design

## Intent

Phase 3c closed the last parity modules. Phase 4 is the new-stack work the legacy app never had. We split it into three projects — 4a AI, 4b payments, 4c realtime/queues. 4a is merged. 4b makes online money real for the front desk.

Today every payment is entered by staff against a subscription. There is no gateway, no member login, and no Razorpay key. The schema already carries `Payment.gateway*`, `WebhookEvent`, `GatewaySubscription`, and `MembershipPlan.gatewayPlanId`, but nothing writes them.

4b adds two staff-initiated flows:

- **Collect payment.** The desk creates a Razorpay order for dues or a renewal and opens hosted Checkout on the desk screen.
- **Set up autopay.** The desk creates a Razorpay plan and subscription for UPI Autopay, then shares the authorization link with the member.

The gateway is a payment rail, not a new member portal. The existing billing ledger remains the only place money is recorded, and the webhook is the only proof that money arrived.

## Goals

- Create a Razorpay order for dues or renewal with a server-computed, fixed amount, then open hosted Checkout on the staff screen.
- Record a captured payment exactly once, through the existing receipt/invoice numbering, balance checks, subscription status updates, and audit trail.
- Set up a UPI Autopay mandate (Razorpay plan + subscription) and share the authorization link; process charges, failures, and halts into renewals, payments, and staff tasks.
- Verify every webhook signature against the raw body, deduplicate by `x-razorpay-event-id`, and make reprocessing idempotent.
- Handle partial, over, and unmatched payments without silent allocation: record, flag `needs_review`, and create a staff task.
- Create a dunning staff task on a failed one-time payment or a halted mandate, with a configurable retry due date; the existing AI Today card already surfaces open staff tasks.
- Keep the provider swappable: `RAZORPAY_PROVIDER=mock` for development and tests, `razorpay` for live. No key is required to build or test.

## Non-goals

- No member login, member portal, public checkout page, or self-service payment link.
- No BullMQ, worker container, or queue. Webhook processing is inline in 4b; 4c may move it to a queue without changing the ledger code.
- No automated refund or chargeback ledger. Refund and dispute webhooks are stored and create a staff task; money movement stays manual.
- No automatic gateway-fee expense posting. The fee and tax are stored on the payment for reconciliation; posting is later.
- No Razorpay Payment Links API. Orders plus hosted Checkout only.
- No admin screen for gateway keys. Keys are environment, like the AI provider.
- No YDL-owned retry debit schedule. Razorpay owns auto-debit retries; YDL reacts to webhooks and creates staff work.
- No multi-currency. Razorpay is INR-only in this build; a non-INR branch is rejected.
- No cancellation endpoint for mandates. Staff cancel in the Razorpay dashboard; the webhook updates local state.

## Anti-goals

- Trusting the browser callback, `razorpay_payment_id`, or a client-supplied amount as proof of payment.
- Letting card data touch YDL servers or logs. Checkout is hosted.
- Double-crediting on duplicate deliveries, replays, or `order.paid` plus `payment.captured` for the same payment.
- Auto-allocating an overpayment, an unmatched payment, or a payment whose amount does not match the quote.
- Revoking gym access early because an auto-debit failed before `end_date`.
- Sending member notes, addresses, ID numbers, or message bodies to Razorpay. Prefill is name, email, and phone only.
- Logging the key secret, webhook secret, raw payloads, or full gateway responses.

## Constraints

- Reuse the existing stack: NestJS, Prisma, Postgres, Redis (not needed here), Zod, Next 16, TanStack Query, and existing UI primitives.
- No new runtime dependency. Call Razorpay REST with `fetch`, as the AI provider does.
- Keep the existing billing ledger as the source of truth. Do not create a second payment table.
- Money is integer paise. Dates are `YYYY-MM-DD` in the existing Kolkata helpers. Razorpay timestamps are Unix seconds; convert at the edge.
- Razorpay requires a 2xx webhook response within 5 seconds. Processing is DB-only and fast; a processing exception returns 5xx so Razorpay retries.
- The API already generates OpenAPI types. New endpoints and response fields must flow through `openapi:generate` and the frontend generated client.
- Existing API and frontend builds must stay green; the full test suite must not require a real key or network call.

## Approaches considered

1. **Staff-side checkout + inline webhooks (chosen).** A `payments` module wraps a provider adapter. The member Billing panel creates an order, opens Razorpay Checkout on the desk screen, and the webhook records the payment through the existing ledger. Mandates return a `short_url` the desk shares. Webhooks verify, dedupe, and process in one DB transaction. A small `payment_orders` table holds the quote so the webhook has typed local truth. Dunning is staff tasks plus a setting. This matches the design endpoints, keeps the front-desk workflow, and proves the exit gate without pulling 4c forward.
2. **Link-first.** Create Razorpay Payment Links for dues and subscription links for autopay; staff copy and send them. Less UI, but link webhooks are a second event family, remote payment still needs the same ledger core, and the design spec's `POST /payments/orders` checkout payload is not what gets built. Better only if members must pay remotely on day one.
3. **Queue-first.** Bring BullMQ and the worker forward from 4c, acknowledge webhooks immediately, and process asynchronously. Safest ack latency, but duplicates 4c, adds a worker container and job semantics, and Razorpay's 24-hour retries already cover this volume. The ledger handler stays idempotent so 4c can queue it later.

Approach 1 was chosen. It is the smallest build that satisfies the roadmap and the exit gate, and it leaves queue work where it belongs.

## Decisions

### Roles and permissions

Role strings are exact: `owner`, `manager`, `front_desk`, `trainer`. Use existing permission strings; do not add new ones.

| Endpoint | Permission | owner | manager | front_desk | trainer |
|---|---|---|---|---|---|
| `POST /api/v1/payments/orders` | `billing:sell` | yes | yes | yes | no |
| `GET /api/v1/payments/orders/:id` | `billing:read` | yes | yes | yes | no |
| `POST /api/v1/payments/orders/:id/mock-pay` | `billing:sell`, mock provider only | yes | yes | yes | no |
| `POST /api/v1/payments/mandates` | `billing:sell` | yes | yes | yes | no |
| `GET /api/v1/payments/mandates` | `billing:read` | yes | yes | yes | no |
| `POST /api/v1/webhooks/razorpay` | none; signature only | — | — | — | — |
| `PATCH /api/v1/billing/settings` | `settings:write` | yes | yes | no | no |

Staff endpoints are branch-scoped with `resolveBranchId`. The webhook never trusts a branch from the request; it resolves the branch from the stored order or mandate.

### Provider configuration

Add to the env schema:

| Variable | Default | Notes |
|---|---|---|
| `RAZORPAY_PROVIDER` | `mock` | `mock` or `razorpay` |
| `RAZORPAY_KEY_ID` | — | required when provider is `razorpay`; public, returned to the checkout dialog |
| `RAZORPAY_KEY_SECRET` | — | required when provider is `razorpay`; never returned or logged |
| `RAZORPAY_WEBHOOK_SECRET` | `mock_webhook_secret` | required when provider is `razorpay`; used for HMAC |
| `RAZORPAY_BASE_URL` | `https://api.razorpay.com/v1` | override for tests or a proxy |

`loadEnv()` uses a Zod refinement: `razorpay` requires all three credentials. `mock` needs no key and signs webhooks with the mock secret.

The provider is a small interface, created per call from env (no Nest provider binding needed):

```ts
type GatewayProvider = {
  mode: "mock" | "razorpay";
  createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<{ id: string }>;
  createPlan(input: { name: string; amountPaise: number; period: string; interval: number; notes: Record<string, string> }): Promise<{ id: string }>;
  createSubscription(input: { planId: string; totalCount: number; startAt?: number; expireBy: number; notes: Record<string, string> }): Promise<{ id: string; shortUrl: string | null; status: string }>;
};
```

The real provider uses `fetch` with Basic auth, a 10-second timeout, and maps non-2xx responses to `ApiError(502, "GATEWAY_UNAVAILABLE", ...)`. The mock returns deterministic prefixed ids (`order_mock_...`, `plan_mock_...`, `sub_mock_...`), `status: "created"`, and `https://rzp.io/mock/<id>`.

The webhook signature is verified locally with `crypto.createHmac("sha256", secret)` over the raw body and `timingSafeEqual`; it does not call the provider.

### Schema changes

Additive migration only. No existing data is rewritten.

1. **`PaymentOrder` (new).** One row per checkout attempt.

   | Column | Type | Notes |
   |---|---|---|
   | `id` | serial | |
   | `branch_id` | int | indexed |
   | `client_id` | int | indexed |
   | `subscription_id` | int? | set for `dues` |
   | `plan_id` | int? | set for `renewal` |
   | `purpose` | string | `dues` or `renewal` |
   | `receipt` | string unique | `PO-<uuid>` sent to Razorpay as `receipt` |
   | `amount_paise` | int | quote total |
   | `selling_price_paise` | int | snapshot |
   | `discount_paise` | int | snapshot; zero in 4b |
   | `cgst_paise` | int | snapshot |
   | `sgst_paise` | int | snapshot |
   | `trainer_id` | int? | snapshot for renewal |
   | `start_date` | date? | renewal |
   | `end_date` | date? | renewal |
   | `gateway_order_id` | string? unique | filled after provider call |
   | `gateway_payment_id` | string? | filled on capture |
   | `status` | string | `creating`, `created`, `paid`, `failed` |
   | `failure_reason` | string? | last gateway reason |
   | `created_by` | int? | staff actor |
   | `created_at` / `updated_at` | timestamptz | |

   Index `(branch_id, status)` and `(client_id, created_at)`. `status` defaults to `creating`; the four money snapshot columns (`selling_price_paise`, `discount_paise`, `cgst_paise`, `sgst_paise`) default to 0, since a dues quote has no price breakdown.

2. **`Payment.gatewayPaymentId` becomes `@unique`.** Postgres allows multiple nulls. This is the backstop against double-crediting the same gateway payment. Keep the existing non-unique indexes on the other gateway columns.

3. **`GatewaySubscription` gains** `branch_id` (int, indexed), `amount_paise` (int), `selling_price_paise` (int), `cgst_paise` (int), `sgst_paise` (int), `short_url` (string?), `total_count` (int), `paid_count` (int, default 0), `created_by` (int?). The price and tax columns snapshot the mandate quote so each charge can produce an invoice breakdown that sums to `amount_paise`, even after the plan price changes. The table is currently unused and empty, so required columns can be added directly. If a deployment somehow has rows, backfill `branch_id` from `Client.branchId`, `amount_paise` from the local plan, and the tax split from the branch's current rates before making them required.

4. **No new settings table.** `dunning_retry_days` lives in the existing `Setting` key/value store per branch.

Why a new order table instead of pending `Payment` rows: a pending payment would count toward the balance in `balance()` and every report that filters `status !== "cancelled"`. Issuing receipt numbers for abandoned checkouts also burns the numbering sequence. `PaymentOrder` keeps quotes separate from the ledger.

### Quote rules

All quotes are computed on the server; the client never sends an amount.

- **Dues.** `subscriptionId` is required, belongs to the branch and client, is not cancelled, and has a positive balance (`totalAmountPaise - non-cancelled payments - write-offs`). Amount = balance. If the balance is zero, reject `PAYMENT_NOT_DUE`.
- **Renewal.** `planId` is required and active in the branch. Selling price = `discountPricePaise || pricePaise`. CGST/SGST come from the branch billing settings at quote time. Total = selling + CGST + SGST. No coupon and no manual discount in the online flow; staff use the existing Sell plan dialog for special pricing. Start date = the supplied `startDate`, else `max(today, day after the current subscription end)`; end date = `planEndDate(start, tenureValue, tenureUnit)`. Trainer = supplied `trainerId`, else the current subscription's trainer.
- Reject amount `< 100` paise (Razorpay's INR minimum), plan free trials, and a branch currency other than INR with `GATEWAY_CURRENCY_UNSUPPORTED`.
- For a mandate, reject a tax-inclusive amount above ₹1,00,000 (Razorpay's UPI per-debit cap) with `GATEWAY_AMOUNT_UNSUPPORTED`. One-time orders may exceed it because other payment methods are available.
- Snapshot every quote field on `PaymentOrder` so the webhook never recomputes a price after the fact.

### Order flow

`POST /api/v1/payments/orders` body:

```ts
{
  clientId: number;
  purpose: "dues" | "renewal";
  subscriptionId?: number; // dues
  planId?: number;         // renewal
  startDate?: string;      // renewal, YYYY-MM-DD
  trainerId?: number;      // renewal, optional
}
```

1. Validate and quote as above.
2. Reuse a `created` order for the same client, purpose, subscription/plan, and amount created in the last 10 minutes. Otherwise create a `PaymentOrder` with status `creating` and a generated `receipt`.
3. Call `provider.createOrder` with `amountPaise`, `receipt`, and notes `{ branch_id, client_id, order_id }`. Update the row with `gateway_order_id` and status `created`. On provider failure, mark `failed` with the reason and return `GATEWAY_UNAVAILABLE`.
4. Return:

```ts
{
  order: {
    id: number;
    gateway_order_id: string;
    amount_paise: number;
    currency: "INR";
    purpose: "dues" | "renewal";
    status: "created";
  };
  checkout: {
    provider: "mock" | "razorpay";
    key_id: string | null;       // real mode only
    name: string;                // branch name
    prefill: { name: string; email: string | null; contact: string };
    mock: boolean;
  };
}
```

The frontend loads `https://checkout.razorpay.com/v1/checkout.js` only for `provider === "razorpay"` and opens Checkout with `key`, `amount`, `currency`, `order_id`, `name`, `prefill`, and a `handler` that starts polling. In mock mode the dialog shows a "Simulate payment" button instead.

`GET /api/v1/payments/orders/:id` returns the order plus `payment_id` and `receipt_no` when paid. It is branch-scoped and safe for polling.

`POST /api/v1/payments/orders/:id/mock-pay` accepts `{ outcome: "captured" | "failed" }`, is available only when `RAZORPAY_PROVIDER=mock`, and runs the same webhook processor with a synthetic event id (`mock_<uuid>`) and `gateway: "mock"`. It exists so the team can demo and manually verify the full ledger and dunning paths without keys. It never exists in live mode.

The browser callback is not trusted. Even after `handler` fires, the UI polls until the order is `paid` or `failed`, because the webhook is the source of truth. If the webhook is delayed, the dialog keeps a "Waiting for confirmation" state with a refresh action.

### Mandate flow

`POST /api/v1/payments/mandates` body `{ clientId, planId }`.

- Validate the member, plan, branch, INR, and positive quote. A mandate is for a recurring plan; free trials are rejected.
- If an existing `GatewaySubscription` for the same client and plan is `created`, `authenticated`, `active`, or `pending`, return it instead of creating a duplicate.
- Ensure `MembershipPlan.gatewayPlanId`: if null, call `provider.createPlan` with:
  - `amountPaise` = tax-inclusive total (selling + CGST + SGST),
  - `period`/`interval` mapped from tenure: `days` → `daily` with the day count (Razorpay daily minimum is 7; reject a tenure under 7 days with `GATEWAY_TENURE_UNSUPPORTED`), `months` → `monthly`, `years` → `yearly`,
  - `name` = plan name plus branch code,
  - `notes` = `{ branch_id, plan_id }`.
  Store the returned id on the plan.
- Create a provider subscription with `plan_id`, `quantity: 1`, `customer_notify: true`, `expire_by` = now + 7 days, and `notes` = `{ branch_id, client_id, plan_id }`. Pass `start_at` = 00:00 IST on the start date only when that instant is still in the future; when the start date is today, omit it so the mandate starts after authorization (Razorpay rejects a past `start_at`). The start date is the day after the current subscription's end date when it is still in the future, otherwise today. This makes setup for an active member authorize now and first charge at renewal, while an expired member authorizes and pays at setup.
- `total_count` covers ten years of billing cycles: `max(1, floor(3650 / cycleDays))`, where `cycleDays` is the tenure in days. Razorpay supports up to 100 years of duration.
- Insert `GatewaySubscription` with `branchId`, `clientId`, `planId`, `amountPaise`, `gatewaySubscriptionId`, `status`, `shortUrl`, `totalCount`, `paidCount: 0`, `currentStart`/`currentEnd` set to the expected first cycle (refined by webhook), and `createdBy`.
- Return `{ mandate: { id, gateway_subscription_id, short_url, status, amount_paise, plan_id, current_start, current_end }, provider: "mock" | "razorpay", mock }`.

`GET /api/v1/payments/mandates?clientId=` lists mandates for one member, branch-scoped, newest first. The UI uses it to show status and re-copy the link.

When a plan's price, tenure, or tax-inclusive total changes, clear `gatewayPlanId` so the next mandate creates a fresh gateway plan. In `CatalogService.updatePlan`, set `gatewayPlanId: null` when `pricePaise`, `discountPricePaise`, `tenureValue`, or `tenureUnit` changes. In `BillingSettingsService.update`, clear it for the branch's plans in the same transaction when `cgst_rate` or `sgst_rate` changes. Razorpay plans cannot be updated or deleted. Existing mandates keep charging their original amount; the member must re-authorize to pick up new pricing.

### Webhook endpoint

`POST /api/v1/webhooks/razorpay`, public, no session or CSRF guard.

1. Read the raw body (`NestFactory.create(AppModule, { rawBody: true })`; the test app factory must pass the same option).
2. Verify `x-razorpay-signature` with HMAC-SHA256 over the raw bytes and the webhook secret, timing-safe. Missing or bad signature → `400 INVALID_SIGNATURE`; do not store the event.
3. Event id = `x-razorpay-event-id` when present, else `sha256(rawBody)` prefixed `body_`. Event type = `event` from the body.
4. Insert `WebhookEvent` with `gateway: "razorpay"`, unique `eventId`, type, payload, status `received`. If the insert conflicts:
   - existing status `processed` or `ignored` → return `200 { ok: true }`;
   - existing status `failed` → continue processing the existing row;
   - existing status `needs_review` → return `200` (a human owns it).
5. Claim the event in its own short transaction: insert it as `received`, or load the existing `failed` row. Do not process inside the insert transaction; a unique conflict there would abort the whole transaction.
6. Process the claimed event in a second transaction, then mark it `processed` and set `processedAt`. On an unexpected exception, roll back the ledger work, mark the event `failed` in a separate update, and return 500 so Razorpay retries. A domain decision such as an amount mismatch marks `needs_review` and returns 200.
7. Return `200 { ok: true }` for handled, ignored, duplicate, and needs-review events.

Events and handling:

| Event | Handling |
|---|---|
| `payment.captured` | One-time order capture. Resolve `PaymentOrder` by `order_id`; validate amount and currency; allocate dues or renewal; mark order `paid`; store fee+tax on the payment. Ignore if the order was already paid or the gateway payment id exists. |
| `payment.failed` | Resolve an order by `order_id` when present; mark it `failed` with the gateway reason on the first failure. If there is no order (a mandate charge attempt), keep the mandate status unchanged here. Create one `payment_failed` staff task due in `dunning_retry_days`; repeated failures for the same order or mandate do not create duplicates. A failed attempt does not touch the ledger or access. |
| `order.paid` | Ignored on purpose. `payment.captured` is the single one-time allocation event; handling both would double-allocate without the unique payment backstop. Store and mark `ignored`. |
| `subscription.authenticated` / `activated` | Update mandate status and cycle dates from the subscription entity. No ledger entry. |
| `subscription.charged` | Resolve the mandate by `subscription.id`; require a payment entity; validate amount = mandate `amount_paise`; create the renewal and payment; bump `paid_count`, `current_start`, `current_end`. Duplicate gateway payment id is a no-op that still refreshes dates. |
| `subscription.pending` / `halted` | Update mandate status; create an `autopay_halted` staff task due in `dunning_retry_days`, with the reason and last payment id. Do not revoke access. |
| `subscription.cancelled` / `completed` / `expired` / `paused` / `resumed` | Update mandate status. No staff task. |
| `refund.created` / `payment.dispute.created` | Store the event and create a `gateway_review` staff task. No ledger change. |
| anything else | Store, mark `ignored`, return 200. |

Signature verification happens before dedupe. The event row is the idempotency lock; processing also locks the order or mandate row with `SELECT ... FOR UPDATE` so duplicate or out-of-order deliveries serialize. Lock order is event → order/mandate → subscription, matching the existing `addPayment` lock order.

Concurrent deliveries can still race past the "payment exists" check. The unique index on `payments.gateway_payment_id` is the backstop: if an insert loses that race, roll back, re-read the existing payment, mark the event `processed`, and return 200. Never return 500 for a duplicate payment.

Amount validation:

- One-time: `payment.order_id === order.gatewayOrderId`, `currency === "INR"`, and `payment.amount <= order.amountPaise`. A lower amount is the partial-capture path below; a higher amount is `needs_review`.
- Mandate: `payment.amount === mandate.amountPaise` and the currency is INR. If the amount is higher, lower, or the order/mandate is missing, mark the event `needs_review`, create a staff task with the gateway payment id and amount, and do not allocate.
- A partial one-time capture (`payment.amount < order.amountPaise`) is still recorded as money received against the quote, but also creates a `partial_payment` staff task. Since orders are created with `partial_payment: false`, this should be rare.
- Never auto-credit an overpayment or an unmatched payment. Leave the event and task for the desk.

### Ledger allocation

Reuse the existing billing rules; do not duplicate them.

- **Dues.** Inside the webhook transaction, lock the subscription and call the same allocation helper used by `BillingService.addPayment`: validate the amount against the current balance, create the `Payment` with the next receipt/invoice numbers, set `paymentStatus` to `paid` or `partial`, recalculate client status, and write audit. Add the gateway ids, `gatewayStatus: "captured"`, and `gatewayFeePaise` on the created payment. If the captured amount exceeds the current balance, do not allocate; `needs_review`.
- **Renewal.** Create the local `Subscription` from the `PaymentOrder` snapshot (plan, trainer, start/end, selling, discount, CGST, SGST, total), set `previousSubscriptionId` to the member's current subscription when present, then create the `Payment` with the same numbering and status rules. This is the same shape as `createSale`; extract a shared transaction helper rather than copying it. If the payment is partial, create the subscription with `paymentStatus: "pending"` and a staff task. The invoice total is the quote total, never the captured amount.
- **Mandate charge.** Same as renewal, using the mandate's plan and amount; start date = `max(today, day after currentEnd)`; end date from the plan tenure; trainer copied from the member's latest subscription. Set `gatewaySubscriptionId` on the payment.
- **Manual payments remain untouched.** Cash/UPI entries still go through the existing dialogs and controllers.

Audit actions: `payment.order.create`, `payment.gateway.capture`, `payment.gateway.failed`, `payment.gateway.review`, `mandate.create`, `mandate.charge`, `mandate.halted`, `mandate.cancel`, `mandate.review`. For webhook actions use the order/mandate `createdBy` as `userId`; use `null` only when the record has no actor.

### Dunning and staff tasks

- Add `dunning_retry_days` to billing settings, default `2`, integer 1–30, editable on the existing billing settings page. `GET /billing/settings` returns it; `PATCH` persists it.
- A failed one-time payment creates `StaffTask { kind: "payment_failed", title: "Payment failed for <member>", body: <reason>, dueDate: today + dunningRetryDays, metadata: { orderId, gatewayOrderId, gatewayPaymentId, amountPaise } }`.
- A partial capture creates `StaffTask { kind: "partial_payment", ... }` due today.
- A needs-review event creates `StaffTask { kind: "gateway_review", ... }` with the event id, payment id, amount, and reason.
- A halted or pending mandate creates `StaffTask { kind: "autopay_halted", ... }` with the mandate id, plan, amount, and reason.
- Create at most one open task per kind per order or mandate. Before inserting, look for an existing open task with the same kind and metadata id; update its body/reason instead of adding another. Retries and repeated failures must not flood the dashboard.
- Close the relevant open task when the money later succeeds: a captured payment closes `payment_failed` and `partial_payment` for that order; a successful mandate charge or a `resumed` event closes `autopay_halted` for that mandate. Use task status `done`.
- No outbound message is created in 4b. The messaging module has no delivery channel yet; 4c owns reminders. The staff task is the reminder, and it already appears in the AI Today card (which reads open `staff_tasks` for the branch).

### Shared billing helpers

The existing `BillingService.addPayment` and `createSale` are the only ledger implementations. Extract their internals into `addPaymentInTx(tx, ctx, ...)` and `createSaleInTx(tx, ctx, ...)` with an optional `gateway` object:

```ts
type GatewayMeta = {
  gatewayPaymentId: string;
  gatewayOrderId?: string | null;
  gatewaySubscriptionId?: string | null;
  gatewayStatus: string;
  gatewayFeePaise?: number | null;
};
```

The public manual methods and the webhook handler both call these helpers. This keeps balance checks, numbering, client status, and audit in one place. It also lets the webhook reuse `resolveBranchId`-independent context: `{ branchId, actorUserId }`.

### Frontend

- **Member Billing panel.** Add "Collect online" and "Set up autopay" actions beside the existing billing actions, visible to owner/manager/front desk only when the panel already renders.
- **Collect online dialog.** Purpose toggle (Dues disabled when the balance is zero; Renewal disabled without a plan/current subscription), plan for renewal, start date for renewal, amount preview, then "Open checkout". In mock mode the checkout step shows "Test mode" and a "Simulate payment" button. On success, poll the order and refresh the member, payments, dashboard, and subscriptions queries.
- **Set up autopay dialog.** Plan picker, amount preview, start date explanation ("first debit after the current plan ends"), then a result panel with the authorization link, a copy button, and the mandate status. Existing mandates for the member are listed with status and a copy-link action.
- **Billing settings page.** Add the dunning retry days field with a short explanation.
- **Payments register.** Optionally show the gateway payment id on the existing row; not required for the exit gate.
- Do not add a public route. Every new screen is behind the existing app session and branch scope.

### Errors

Use `ApiError` with stable codes:

`ORDER_NOT_FOUND`, `ORDER_NOT_PAYABLE`, `PAYMENT_NOT_DUE`, `PAYMENT_AMOUNT_INVALID`, `PLAN_NOT_FOUND`, `PLAN_INACTIVE`, `GATEWAY_CURRENCY_UNSUPPORTED`, `GATEWAY_TENURE_UNSUPPORTED`, `GATEWAY_AMOUNT_UNSUPPORTED`, `GATEWAY_UNAVAILABLE`, `INVALID_SIGNATURE`, `WEBHOOK_BAD_PAYLOAD`, `MANDATE_NOT_FOUND`, `MANDATE_EXISTS`, `MOCK_ONLY`.

Frontend copy stays plain: "Online payments are unavailable right now. Record the payment manually or try again."

### Tests

- **Unit.** Quote math (dues/renewal, taxes, start/end), tenure→Razorpay period mapping including the 7-day daily minimum, the 100-paise minimum and ₹1,00,000 mandate cap, HMAC signature good/bad, event-id fallback.
- **E2E with the mock provider (`RAZORPAY_PROVIDER=mock`).**
  - Create a dues order; mock-pay captured; exactly one `Payment`, correct receipt/invoice, balance reduced, subscription status updated, audit written.
  - Create a renewal order; captured; new subscription linked by `previousSubscriptionId`, correct dates and totals.
  - Duplicate webhook (same `x-razorpay-event-id`) and a second `payment.captured` with a different event id but the same payment id: no second payment.
  - Failed payment: order `failed`, one `payment_failed` staff task with the retry due date, no payment row; a second failure does not add a task, and a later capture closes it.
  - Failed mandate attempt without an order: task created, no ledger row, mandate status unchanged by `payment.failed` alone.
  - Overpayment / amount mismatch: `needs_review`, `gateway_review` task, no allocation.
  - Partial capture: payment recorded, subscription partial, `partial_payment` task.
  - Create mandate: mocked plan/subscription ids stored, `short_url` returned, duplicate setup reuses the existing mandate.
  - `subscription.charged`: renewal + payment once; duplicate event is a no-op; `subscription.halted` updates status and creates a task; `subscription.cancelled` updates status.
  - Signature missing/bad → 400 and no event row; unknown event type → 200, stored, ignored.
  - Branch isolation: a front desk user in branch A cannot read or act on branch B orders/mandates; trainer gets 403.
  - Settings: `dunning_retry_days` round-trips and drives the task due date; changing tax rates clears `gateway_plan_id`.
- **Raw body.** The test app must be created with `rawBody: true`; a test asserts a signed payload succeeds and a tampered body fails.
- **No live calls.** The real provider is unit-tested with a stubbed `fetch`; no test hits Razorpay.
- **Manual verification.** With the mock provider, create a dues order, simulate capture, confirm the receipt and balance; simulate failure, confirm the AI Today card shows the staff task.

### Rollout

- Default provider is `mock`, so local and test environments need no key.
- Set `RAZORPAY_PROVIDER=razorpay` plus the three credentials only when the owner supplies keys. The checkout dialog then uses real Checkout.
- Register the webhook URL in the Razorpay dashboard as `https://<host>/api/v1/webhooks/razorpay` with the same secret, and subscribe to `payment.captured`, `payment.failed`, `subscription.authenticated`, `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, `subscription.completed`, `subscription.expired`, `subscription.paused`, `subscription.resumed`, `refund.created`, and `payment.dispute.created`. `order.paid` is optional and intentionally ignored.
- The migration is additive. Run `prisma migrate deploy` before starting the API. The test global setup already deploys migrations.
- No data backfill is needed for payments; the existing manual ledger stays valid.

## What is left to the builder

- Exact module/file layout and serializer shapes, following the existing `billing` module.
- Whether the shared ledger helpers live in `BillingService` or a new `PaymentLedgerService`; keep one implementation.
- UI copy, dialog layout, and whether the payment register shows gateway ids.
- The precise lock statements and Prisma transaction boundaries.
- Test fixture names and the amount/date values used in e2e tests.

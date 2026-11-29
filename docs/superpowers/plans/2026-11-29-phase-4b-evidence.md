# Phase 4b verification evidence

- Date: 2026-11-29
- Branch: `phase-4b-gateway-payments`
- Task 16 base: `4a097e3`
- Head when the manual run finished: `dd1524f`
- Provider: `mock` (`RAZORPAY_PROVIDER` unset; no live keys configured)

## Automated checks

| Command | Result |
| --- | --- |
| `cd api && npm run openapi:generate` | exit 0; updated `api/openapi.json` and `frontend/src/lib/generated/api.ts` |
| `cd api && npm test` | 51 files, 416 tests passed; no network calls |
| `cd api && npm run build` | pass |
| `cd api && npm run lint` | pass |
| `cd frontend && npm run typecheck && npm run lint && npm run build` | pass |

The suite includes `billing.e2e-spec.ts`, `payments.e2e-spec.ts`, and the
`gateway-*.spec.ts` files.

## Manual mock verification

Local stack: Postgres on `localhost:55432`, Redis on `localhost:56379`,
API on `localhost:3002` with the mock provider, frontend on
`localhost:3003`. Logged in as `admin@ydl.local`.

1. **Dues order succeeds.** Sold a second Monthly plan to member 1
   ("Walkthrough") with ₹1,000 received, creating a ₹1,000 balance on
   subscription 3 (receipt `RCPT-000004`, cash, pending). Opened
   "Collect online", chose the ₹1,000 dues, and clicked "Simulate
   successful payment". The receipt page showed `RCPT-000003` /
   `INV-000003`, status `paid`, mode `Razorpay`, ₹1,000, and the
   subscription balance dropped to ₹0. The database stored
   `gateway_payment_id = pay_mock_fbbd7ee5-392e-47e6-a336-9823eb7630f5`
   on payment order 1 and payment 3.

2. **Failed order creates a task.** Created a second ₹1,000 dues order
   and clicked "Simulate failure". Payment order 2 moved to `failed` with
   reason "The gateway reported a failed payment." The dashboard Tasks
   card showed "Payment failed for Walkthrough" with `payment_failed`,
   due 01 Dec 2026 — today + the default 2 days.

3. **Mandate creation.** Opened "Set up autopay", kept Monthly ₹2,000,
   and created the mandate. The result panel showed status `created` and
   the mock authorization link
   `https://rzp.io/mock/sub_mock_fe3813a9-e88d-4821-bdf2-13de68e38e79`.
   The existing-mandates list showed the same ₹2,000 `created` row with
   a "Copy link" action, matching `gateway_subscriptions` row 1.

4. **Dunning setting changes the retry date.** In Billing settings,
   changed "Dunning retry days" from 2 to 5, saved ("Billing settings
   saved"), then created and failed another ₹1,000 dues order. The new
   `payment_failed` task is due 04 Dec 2026 — today + 5. The earlier
   task still shows 01 Dec 2026, so the change applies to new failures
   only.

## Deviations

- The frontend dev server ran on port 3003 because port 3001 was already
  occupied by an unrelated local app. This is local tooling only.
- Manual verification found the server-rendered member page kept stale
  receipts and balance after a successful online payment. Added
  `router.refresh()` after the success toast (commit `dd1524f`), then
  re-ran typecheck and lint.
- The manual run mutated the development seed data (extra receipts,
  subscriptions, orders, tasks, mandate). Tests use `ydl_test` and are
  unaffected.

## Whole-branch review

The fresh-context reviewer subagent stopped on a provider usage limit, so the
fallback self-review was done against the spec and the review focus list.

Fixed:

- A failed UPI Autopay charge opened a `payment_failed` task, but a later
  successful mandate charge only closed `autopay_halted`, leaving a stale
  dunning task. `chargeMandate` now also closes `payment_failed` by
  `mandateId`. Test: "closes the failed-charge task when a later mandate
  charge succeeds".
- A delayed `payment.failed` for a payment that had already been captured
  opened a false dunning task. `failPayment` now returns early when a payment
  with that gateway id exists. Test: "ignores a late failure for a payment
  that already succeeded".

Recorded, not fixed:

- The 10-minute order reuse key compares client, purpose, plan/subscription,
  and amount, but not `startDate` or `trainerId`. Changing either and
  reopening Checkout within 10 minutes reuses the earlier order snapshot.
- A failure for an earlier attempt that arrives after a later successful
  attempt with a different payment id can still open a `payment_failed` task;
  no event ordering is stored.
- The migration adds NOT NULL columns to the existing `gateway_subscriptions`
  table. The table was unused before 4b, so it is empty in every environment;
  a deployment with manually inserted rows would need a backfill first.
- Mandate setup does not check `MembershipPlan.active`; the UI only offers
  active plans.

## Not verified

- Live Razorpay checkout, UPI Autopay authorization, and webhook
  delivery. No live keys are available; the owner must supply them before
  production use. The mock provider and signed mock webhooks cover the
  code paths in tests and this manual run.

# Phase 4c verification evidence

- Date: 2026-11-30
- Branch: `phase-4c-realtime-queues`
- Base: `05dcac5`
- Head when the manual run finished: `867600f`
- Stack: Postgres on `localhost:55432`, Redis on `localhost:56379`,
  API on `localhost:3002`, frontend on `localhost:3003`
- Provider: `mock` (`RAZORPAY_PROVIDER` unset; no live keys configured)

## Automated checks

| Command | Result |
| --- | --- |
| `cd api && npm test` | 55 files, 436 tests passed; no network calls |
| `cd api && npm run build` | pass |
| `cd api && npm run lint` | pass |
| `cd api && npm run check:schema` | pass; 64 legacy tables checked |
| `cd frontend && npm run typecheck && npm run lint && npm run build` | pass |

The suite includes `realtime.e2e-spec.ts`, `realtime-emissions.e2e-spec.ts`,
`webhook-retry.e2e-spec.ts`, `reminders.e2e-spec.ts`, and the existing
billing, payments, classes, and attendance specs. The webhook-retry spec
logs an expected Prisma stack trace from its simulated dispatch failure;
the test still passes.

## Live smoke

Started the built API with `REALTIME_ORIGIN=http://localhost:3003` and the
frontend dev server on port 3003. `GET /api/v1/health/live` returned
`{"status":"ok"}`. Logged in as `admin@ydl.local` and kept two tabs open.

1. **Scheduler registration.** Redis held
   `bull:reminders:repeat:reminders:1` with pattern `0 8 * * *` and
   `bull:webhooks:repeat:webhook-retry` with a 10-minute repeat. This
   matches the branch-local 08:00 reminder schedule and the retry sweep.

2. **Socket connection.** The browser opened polling requests to
   `http://localhost:3002/socket.io` and received 200 responses. The
   socket authenticated from the session cookie, joined the branch and
   user rooms, and emitted `ready` (covered directly by
   `realtime.e2e-spec.ts`).

3. **Check-in updates open screens.** Checked in `Checkin Member`
   (`DEMO-2`) from the attendance tab. The dashboard tab, which was on
   `/dashboard`, refreshed its check-in list without a manual reload.

4. **Class booking updates open screens.** Left tab 0 on
   `/classes/bookings` showing `Booked 0`. In tab 1, booked `Demo Member`
   (`DEMO-1`) into the 30 Nov 06:00 Demo Morning Batch session. Tab 0
   moved to `Booked 1` and showed the member row in the register without
   a reload.

5. **Payment updates open screens.** Left tab 0 on `/billing`. In tab 1,
   opened "Collect online" for `Demo Member`, chose the ₹1,000 dues, and
   clicked "Simulate successful payment". Tab 0 showed the new Razorpay
   receipt `RCPT-000005` for `Demo Member` without a reload; the member
   billing panel also refreshed to balance ₹0.

6. **AI Today draft.** The dashboard's AI Today card rendered
   `Renewal due: Demo Member (2026-12-03)` with the draft on the second
   line: `Hi Demo, your Monthly membership ends on 2026-12-03. Reply to
   renew.`

The smoke created demo clients `DEMO-1` and `DEMO-2`, two active
subscriptions, a batch and class session, and a `renewal_due` staff task.
This mutates the local development seed only; tests use `ydl_test`.

## Deviations

- Port 3001 was occupied by an unrelated local app, so the frontend ran
  on port 3003 and the API was started with
  `REALTIME_ORIGIN=http://localhost:3003`. Local tooling only.
- The demo data was created with a temporary script that was deleted
  before committing. The clients defaulted to `enquiry`, so their status
  was set to `active` directly in the development database for the
  booking search.
- `cd api && npm test` took about 11 minutes on this run; earlier runs of
  the same suite took 3–5 minutes. No test failed.

## Whole-branch review

A fresh review of `05dcac5..9bd63ed` returned FIX FIRST with no Critical
and three Important findings. All three were fixed before merge.

1. **Branch timezone changes did not reschedule reminders.**
   `SettingsService.updateBranch` updated the row but never called
   `JobsService.syncBranch`, so a timezone change kept the old 08:00
   schedule. The service now injects `JobsService`, returns the updated
   branch from the transaction, and syncs the scheduler after commit;
   `SettingsModule` imports `JobsModule`.
2. **Any string passed timezone validation.** The schemas accepted
   `timezone: "Mars/Olympus"`, and BullMQ would fail at schedule time.
   A shared `timezoneSchema` now validates IANA names with
   `Intl.DateTimeFormat`; settings and branch create/update use it.
3. **An unexpected retry throw left the webhook claimed.** `retryFailed`
   moved a row to `processing` before dispatch, but the catch block only
   logged. The catch now returns `processing` rows for that event to
   `failed`, so the next sweep can pick them up.

New tests cover all three: invalid timezone rejection in settings and
branch creation, `syncBranch` called with the updated branch, and an
unexpected dispatch throw leaving the event `failed` with its attempt
counted. Targeted run: 3 files / 25 tests passed.

Post-fix gates: `npm run build`, `npm run lint`, and
`npm run check:schema` (64 legacy tables) pass; `npm test` passes
55 files / 439 tests.

Minor findings and coverage gaps from the same review were recorded but
not fixed:

- Reminder reconciliation reads subscriptions outside the transaction
  that writes tasks.
- `previousSubscriptionId` ownership is not checked when closing a
  `renewal_due` task.
- Task closes do not emit `task.created`.
- The frontend listener treats the first successful reconnect as the
  initial connect and refreshes once unnecessarily.
- Untested paths: duplicate-open-visit rollback, cross-branch socket
  join, `attendance.checkout` emission, `payment.received` through the
  signed `receive()` path, scheduler timezone, and the frontend listener.

## Known limits

- One API instance only. Without the Socket.io Redis adapter, events
  reach clients connected to the same process. Scaling the API
  horizontally needs `@socket.io/redis-adapter` (or sticky sessions plus
  the adapter) first.
- The production Caddy proxy still needs the websocket upgrade route;
  that cutover is Phase 5.
- Live Razorpay checkout and webhook delivery remain unverified. The mock
  provider and signed mock webhooks cover the code paths.
- Webhook retry only sweeps `failed` events, caps at 5 attempts within 24
  hours, and processes 20 per run. A permanent failure after 5 attempts
  opens no staff task in 4c.
- The reminder reconciliation loads every non-cancelled subscription for
  the branch. This is acceptable for current branch sizes; batch it if a
  real branch proves slow.
- `task.created` carries no query-key invalidation; it relies on the
  debounced `router.refresh()`.

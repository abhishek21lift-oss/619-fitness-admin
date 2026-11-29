# Phase 4c — realtime and queues design

## Intent

Phase 4 is the new-stack work the legacy app never had. 4a AI and 4b payments are merged. 4c adds the background and live pieces the front desk feels: reminders that appear without opening a report, webhook retries that recover from a transient failure, and check-ins, class capacity, and payments that update screens already open.

Today the API is request/response only. Redis exists for AI quotas; there is no BullMQ, no worker, no Socket.io. Staff tasks exist and the AI Today card lists the first eight open ones. The Razorpay webhook processes inline and leaves failed events in `webhook_events` with status `failed`.

The roadmap called for a separate worker container and the Socket.io Redis adapter. The repo has no Dockerfile or Caddyfile yet, and the 4c jobs are light, so this design keeps one API process and defers the split to Phase 5.

## Goals

- Run two scheduled jobs: daily renewal and balance-due reminders, and a webhook retry sweeper.
- Reminders create or update staff tasks and close them when the underlying subscription is renewed, paid, or cancelled.
- Push attendance, class capacity, payment, and task events to open browser tabs.
- Keep BullMQ workers inside the API process; no worker container and no Redis adapter in 4c.
- Tests exercise the job bodies directly, with no cron wait and no network.

## Non-goals

- No separate worker container, no Redis adapter, no horizontal scale-out. One API instance.
- No outbound messages. Reminder drafts are text in the task body; nothing is sent.
- No new Tasks page. The AI Today card remains the task surface.
- No reminder-time setting. 08:00 branch-local is fixed.
- No queues for AI, notifications, or webhook ingestion. Webhooks stay inline as in 4b.
- No per-user socket permissions. Events carry IDs only; the client refetches through the authorized API.

## Anti-goals

- Emitting an event before its transaction commits.
- Sending amounts, names, phone numbers, or message bodies over the socket.
- Reopening a task staff marked done during the same day.
- Retrying a permanently invalid webhook forever.
- Creating duplicate reminder tasks on a second run for the same branch and day.
- Treating a live socket as authentication for API calls.

## Constraints

- Reuse the stack. New dependencies: `bullmq`, `socket.io`, `@nestjs/websockets`, `@nestjs/platform-socket.io`, and `socket.io-client` (frontend and API tests). No other runtime dependencies.
- BullMQ 6, Socket.io 4.8, Nest 12. The existing ioredis 6 satisfies BullMQ's peer range.
- Redis is already required for AI quotas. Jobs use the same `REDIS_URL`.
- Dates are `YYYY-MM-DD` in the existing Kolkata helpers; money is integer paise.
- The API must stay bootable when Redis is down; jobs log and retry on the next start.
- Existing API and frontend builds must stay green; the full test suite must not require a live queue timer or a network call.

## Approaches considered

1. **Spec-faithful split.** A separate `worker.ts` entry and compose service, BullMQ, Socket.io with the Redis adapter, and a Redis pub/sub bridge so worker-created tasks reach browser sockets. Matches the original architecture, but adds a second process to build and run before any deployment files exist, plus the adapter and bridge for a scale-out that is not in scope.

2. **One process, real queue (chosen).** BullMQ workers start inside the API after `listen`. Socket.io lives in the same process, so a job can emit directly. The queue still provides scheduling, retries, deduplication, and job visibility. No worker container, no adapter, no bridge. Moving to a separate worker later changes bootstrap code, not the job bodies.

3. **No new infrastructure.** A daily in-process ticker guarded by a Postgres advisory lock, SSE instead of Socket.io, and native `EventSource` on the client. Fewest dependencies, but loses queue retries and visibility and deviates most from the roadmap's Socket.io choice.

The split in option 1 is deployment work with no deployment target in the repo yet. Option 3 gives up the queue semantics the roadmap asked for. Option 2 meets every functional exit gate with one process.

## Decisions

### Jobs runtime

- `api/src/jobs/jobs.service.ts` owns two BullMQ queues and two workers: `reminders` and `webhooks`.
- `main.ts` calls `jobs.start()` after `app.listen`. Tests use `app.init()` and never start queues; they call `runForBranch` and `retryFailed` directly.
- `start()` is idempotent. A Redis failure is logged and the API keeps serving; jobs resume on the next start.
- `onModuleDestroy` closes workers and queues.
- Connections use `{ url: loadEnv().REDIS_URL }` so BullMQ creates and duplicates its own ioredis clients. The shared `RedisService` is not reused: it sets `maxRetriesPerRequest: 1`, and blocking workers need `null`.
- Concurrency: reminders 2, webhooks 1. Job options: 3 attempts with exponential backoff starting at 60 seconds.

### Reminder schedule

- One job scheduler per branch: id `reminders:<branchId>`, cron `0 8 * * *`, `tz: branch.timezone`, job name `daily`, data `{ branchId }`.
- Schedulers are synced on `start()` for every branch, and after a branch create or update transaction commits through `JobsService.syncBranch(branch)`. `syncBranch` no-ops when jobs are not started, so tests stay quiet.
- A deleted branch leaves a scheduler that no-ops when the branch lookup fails.
- A missed 08:00 run is not backfilled. The next day's run covers the same subscriptions; a reminder is not urgent enough to replay a past day.

### Reminder selection

- Load the branch's subscriptions with `subscriptionInclude` (which gains `plan.isOneTime`), where subscription status is not `cancelled` or `deleted` and the client is not deleted. `BillingSettingsService.read` becomes public so the job can read `expiring_days` per branch.
- **Renewal:** status `active`, plan is not one-time, `startDate <= today`, `endDate` between today and `today + expiring_days` (branch billing setting, default 7), and no non-cancelled, non-deleted `renewals` child. An early renewal creates a child through `previousSubscriptionId`, so the old subscription leaves the set and its reminder does not reappear.
- **Balance due:** `serializeSubscription(row).balance_paise > 0`. Any non-cancelled subscription can owe money, including one that has been renewed.
- `today` is computed in the branch's timezone: `todayISO(new Date(), branch.timezone)`. The existing helper gains an optional timezone parameter defaulting to Kolkata.
- For each row, call `upsertStaffTask` with:
  - kind `renewal_due` or `balance_due`
  - dedupe path `["subscriptionId"]`, value `subscription.id`
  - due date `endDate` for renewal, today for balance due
  - title `Renewal due: <name> (<date>)` or `Balance due: <name> (₹<amount>)`
  - body: a deterministic draft message:
    - `Hi <first name>, your <plan> membership ends on <date>. Reply to renew.`
    - `Hi <first name>, ₹<amount> is pending on your <plan> membership. Reply to pay.`
  - metadata `{ subscriptionId, clientId, endDate | balancePaise }`
- No `Message` row is created. The notifications list renders recipient, subject, and status but not the body, so a draft row would be invisible. The task body is the draft, and the AI Today card shows it as a muted second line.

### Reminder lifecycle

- A second run for the same branch and day updates the same open task; dedupe prevents duplicates.
- 4c has no manual task-completion action. `upsertStaffTask` matches only `status: "open"`, so a done task is never reopened; a later run creates a new task if the subscription is still due.
- Reconciliation runs before creation: load open `renewal_due` and `balance_due` tasks for the branch, read `metadata.subscriptionId`, and close any whose subscription is no longer in the relevant set (renewed, paid, cancelled, deleted).
- `BillingService.addPaymentInTx` closes `balance_due` for the subscription when the new balance reaches zero, so a desk or gateway payment clears the reminder immediately.
- `BillingService.createSaleInTx` closes `renewal_due` for `previousSubscriptionId`, so the Renew button clears the reminder immediately.
- The staff-task helpers move from `api/src/payments/staff-tasks.ts` to `api/src/common/staff-tasks.ts`; the 4b webhook import is updated. `upsertStaffTask` returns `{ id, created }` so callers can emit.
- Each branch run writes one `reminders.run` audit row with `{ renewal, balance, closed }`.

### Webhook retry

- Add `attempts Int @default(0)` to `webhook_events` in an additive migration.
- Scheduler `webhook-retry`, cron `*/10 * * * *`, job name `retry`.
- `GatewayWebhooksService.retryFailed()`:
  - select events with status `failed`, `attempts < 5`, created within the last 24 hours, ordered by id, at most 20.
  - claim each with `updateMany({ id, status: "failed" }, { status: "processing", attempts: { increment: 1 } })`; skip when the claim loses a race.
  - call `dispatchAndFinish(eventId)`; catch and log. The existing handler already marks the event `failed` again.
- `receive()` keeps claiming `failed` events, so Razorpay's own retry still works. The sweeper covers 4xx failures that Razorpay will not retry.
- `PaymentsModule` exports `GatewayWebhooksService` so `JobsModule` can call it.
- After 5 attempts the event stays `failed`. No task is created; the row is the record, and 4b's review tasks cover the money cases.
- Inline webhook processing and the 5-second response budget do not change.

### Realtime gateway

- `api/src/realtime/realtime.gateway.ts`, provided by a global `RealtimeModule`.
- `@WebSocketGateway({ namespace: "/realtime", cors: { origin: loadEnv().REALTIME_ORIGIN, credentials: true } })`.
- `handleConnection` reads the `ydl_session` cookie from `handshake.headers.cookie`, calls `AuthService.loadSession`, and disconnects with `client.disconnect(true)` when there is no user.
- The socket joins `branch:<id>` for every accessible branch. Owner and admin join all branches; other roles use `accessibleBranchIds`. The branch switcher reloads the page, and because the socket already holds every accessible branch, no in-socket branch switch is needed.
- `afterInit` stores the server. `emitToBranch(branchId, type, data)` is a no-op before init and emits one channel, event `"event"`:
  `{ type, branchId, at, data }`.
- After the room joins, the gateway emits `ready` to the connecting client with `{ branches: ids }`. The browser ignores it; the realtime test waits for it so a check-in cannot race the join.
- Payloads carry IDs and counts only:
  - `attendance.checkin` / `attendance.checkout`: `{ attendanceId, clientId }`
  - `class.capacity`: `{ sessionId }`
  - `payment.received`: `{ paymentId, orderId? }`
  - `task.created`: `{ count }`
- Session revocation mid-connection is not rechecked. The next page load enforces it.
- Development CORS: `REALTIME_ORIGIN` defaults to `http://localhost:3001`. Production sets it to the public origin; same-origin traffic needs no special value.

### Emission points

- `AttendanceService.checkIn` and `checkOut`: after the transaction commits, emit the matching attendance event.
- `ClassesService.book` and `setBookingStatus`: after commit, emit `class.capacity` with the session id.
- `GatewayWebhooksService.dispatchAndFinish`: after a successful `payment.captured` or `subscription.charged`, look up the payment by `gatewayPaymentId` and emit `payment.received`.
- `RemindersService.runForBranch`: after the transaction, emit one `task.created` when at least one task was created.
- Failed payments do not emit. The checkout dialog already polls its order, and the dashboard refreshes on navigation.

### Frontend listener

- `frontend/src/components/realtime-listener.tsx`, mounted in `AppShell` inside the session provider.
- Connects with `io(url, { withCredentials: true })` to the gateway namespace, `<url>/realtime`. The URL is `NEXT_PUBLIC_REALTIME_URL`, or `http://localhost:3002` in development, or the page origin otherwise.
- On `"event"`:
  - attendance: invalidate `["attendance"]`, `["dashboard"]`, and `["member"]`.
  - `class.capacity`: invalidate `["class-session"]`, `["class-sessions"]`, and `["bookings"]`.
  - `payment.received`: invalidate `["subscriptions"]`, `["dues"]`, `["payments"]`, `["member"]`, and `["dashboard"]`; schedule a refresh.
  - `task.created`: schedule a refresh.
- A single debounced `router.refresh()` (750 ms) serves payment and task events, so server-rendered screens such as the AI card update.
- After a reconnect, invalidate everything once to catch events missed while offline.
- The AI Today card renders the task body as a muted, clamped second line so reminder drafts are readable. `AiService.today` returns `body` on each task, and the frontend `AiTodayResponse` type gains `body: string | null`.

### Schema and configuration

- Migration `20261129130000_phase_4c_realtime_queues`:
  `ALTER TABLE "webhook_events" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;`
- `api/src/config/env.ts`: `REALTIME_ORIGIN: z.string().url().default("http://localhost:3001")`.
- `api/.env.example`: add `REALTIME_ORIGIN=http://localhost:3001`.
- `frontend/.env.example`: add optional `NEXT_PUBLIC_REALTIME_URL=http://localhost:3002`; the code defaults in development.
- No new HTTP endpoints, so the OpenAPI document does not change.

### Errors and logging

- A job failure logs the branch or event id and the error message. BullMQ retries the job.
- A reminder run that fails partway is safe to retry: upserts dedupe and reconciliation is idempotent.
- A webhook retry that fails increments attempts and leaves the event failed.
- Socket auth failures disconnect without logging the cookie or token.

### Tests

- `api/test/reminders.e2e-spec.ts`: seed a branch, plan, clients, and subscriptions, then call `runForBranch` directly.
  - active subscription ending inside `expiring_days` creates one `renewal_due` task with the draft in the body.
  - a subscription with a balance creates one `balance_due` task.
  - a second run keeps one task per subscription.
  - a renewed subscription with a linked successor is not reminded again.
  - a future-dated subscription is not reminded.
  - a desk payment that clears the balance closes the task.
  - a renewal closes the previous subscription's task.
  - a cancelled or expired subscription is closed by reconciliation.
  - a done task is never reopened; a later run creates a new one while still due. Tests set `done` directly because 4c has no completion endpoint.
- `api/test/webhook-retry.e2e-spec.ts`: insert a failed `payment.failed` event for a real order, call `retryFailed`, and assert the event becomes `processed` with `attempts = 1`. An event at the attempt cap is skipped. A malformed event stays failed and increments. An event older than 24 hours is skipped.
- `api/test/realtime.e2e-spec.ts`: start the app with `listen(0)`, log in, connect a socket with the session cookie, wait for `ready`, POST a check-in, and expect `attendance.checkin`. An unauthenticated socket is disconnected.
- Existing tests keep passing after the staff-task helper move.
- Full gate: `cd api && npm test && npm run build && npm run lint`, then `cd frontend && npm run typecheck && npm run lint && npm run build`.

### Rollout

- Install the new dependencies in `api` and `frontend`.
- Run `prisma migrate deploy`.
- Start the API. Jobs start after `listen`; if Redis is down, the API still serves and jobs resume on restart.
- Phase 5 must proxy `/socket.io` through Caddy with the WebSocket upgrade. Development connects to the API port directly.
- Single API instance only. Before a second instance, add `@socket.io/redis-adapter` and move the workers to their own process.

## What is left to the builder

- Exact task title and body copy, and date formatting inside the draft.
- Whether the existing `expiring_days` schema needs a clamp for the reminder window.
- The reconciliation query shape and batching for large branches.
- Test fixtures for the retry-success case.
- Whether a permanent webhook failure should also open a staff task after the attempt cap. Not in 4c.

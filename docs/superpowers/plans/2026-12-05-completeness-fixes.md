# Completeness Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the gym admin verifiable and honest: real test command, CI, delivery gateway, eSSL push, Playwright smoke, and a current README.

**Architecture:** Keep the Next.js frontend and NestJS API. Add a provider-agnostic HTTP delivery worker, a public eSSL push controller, Playwright E2E, and CI service containers. Do not change the database schema.

**Tech Stack:** Next.js 16, NestJS 12, Prisma 7, Postgres 17, Redis 8, BullMQ, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-05-completeness-fixes-design.md`

## Global Constraints

- Money stays integer paise; dates display in `Asia/Kolkata`.
- Every query stays branch-scoped.
- No new runtime dependency for messaging or biometrics; use `fetch` and existing BullMQ.
- Add only `@playwright/test` as a new dev dependency.
- Legacy `backend/` is not modified; it is marked deprecated.

## Review Focus

- A device punch for an unknown serial must not create attendance or an error loop.
- A duplicate check-in punch must not create a second open attendance row.
- A webhook timeout or non-2xx must mark the message `failed`, never `sent`.
- A member created in the E2E test must be findable by the phone entered.
- The default test command must fail when the new API suite fails.

---

### Task 1: Test scripts and CI

**Files:**
- Modify: `package.json`
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: root `npm test` runs `npm --prefix api test`; `npm run test:e2e` runs Playwright; `npm run test:web` runs frontend checks.

- [ ] **Step 1: Update root scripts**

Set `test` to `npm --prefix api test`, `test:web` to
`npm --prefix frontend run typecheck && npm --prefix frontend run lint`,
`test:e2e` to `playwright test`, `dev:api` to `npm --prefix api run start:dev`,
`dev:web` to `npm --prefix frontend run dev`, `start:api` to
`npm --prefix api run start`, and keep legacy commands under `legacy:*`.

- [ ] **Step 2: Add the CI workflow**

Create `.github/workflows/ci.yml` with `api`, `web` and `e2e` jobs. The API and
E2E jobs use `pgvector/pgvector:pg17` and `redis:8-alpine` services. Create the
`ydl_test` database with `psql`, run `npm --prefix api ci`, `npm --prefix api
run db:generate`, then `npm --prefix api test`. The web job runs `npm --prefix
frontend ci`, typecheck, lint and build. The E2E job migrates and seeds the
database, builds and starts the API, starts the frontend, installs Chromium,
and runs `npm run test:e2e`.

- [ ] **Step 3: Verify locally**

Run: `npm test -- --help` (or `npm --prefix api test` with the dev stack up).
Expected: the Vitest API suite starts; it no longer runs `backend/tests`.

- [ ] **Step 4: Commit**

```bash
git add package.json .github/workflows/ci.yml
git commit -m "test: run the new API suite and add CI"
```

### Task 2: Playwright smoke

**Files:**
- Modify: `package.json`
- Create: `playwright.config.ts`
- Create: `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: seeded owner `admin@ydl.local` / `admin123`, frontend on 3001, API on 3002.
- Produces: `npm run test:e2e` runs the smoke spec.

- [ ] **Step 1: Add Playwright**

Add `@playwright/test` to root `devDependencies` and run `npm install`.

- [ ] **Step 2: Add the config**

`playwright.config.ts` uses `testDir: "./e2e"`, `baseURL` from
`E2E_BASE_URL` or `http://localhost:3001`, one Chromium project, and
`webServer` entries for the API (`http://localhost:3002/api/v1/health/live`)
and frontend (`http://localhost:3001/login`) when `E2E_BASE_URL` is unset.

- [ ] **Step 3: Write the smoke spec**

`e2e/smoke.spec.ts`:
1. Login with the seeded owner, expect `/dashboard`.
2. Open Members, expect the heading.
3. Click New member, fill first name `E2E`, last name with the run id, a unique
   10-digit phone, save, expect the profile URL and the name.
4. Search the phone on Members and expect the row.

- [ ] **Step 4: Run**

With the dev stack up: `npm run test:e2e`.
Expected: 1 passed.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json playwright.config.ts e2e/smoke.spec.ts
git commit -m "test: add Playwright login and member smoke"
```

### Task 3: Delivery gateway

**Files:**
- Modify: `api/src/config/env.ts`
- Create: `api/src/messaging/delivery.ts`
- Modify: `api/src/messaging/messaging.service.ts`
- Modify: `api/src/messaging/messaging.module.ts`
- Modify: `api/src/jobs/jobs.module.ts`
- Modify: `api/src/jobs/jobs.service.ts`
- Modify: `api/src/notifications/notifications.service.ts`
- Modify: `api/src/notifications/whatsapp.service.ts`
- Modify: `api/src/appointments/appointments.service.ts`
- Modify: `api/src/messaging/messaging.schemas.ts`
- Modify: `api/.env.example`
- Test: `api/test/messaging-delivery.spec.ts`

**Interfaces:**
- Produces: `deliveryProvider(): "outbox" | "http"`,
  `providerName(): "local-outbox" | "http"`,
  `deliver(message): Promise<"sent" | "failed" | "skipped">`,
  `MessagingService.processQueue(limit?: number): Promise<{ processed, sent, failed }>`.

- [ ] **Step 1: Add env**

Add `MESSAGING_PROVIDER` (`outbox` default), `MESSAGING_WEBHOOK_URL`,
`MESSAGING_WEBHOOK_TOKEN`. Require the URL when the provider is `http`.

- [ ] **Step 2: Write the failing delivery test**

Mock `global.fetch`; set `MESSAGING_PROVIDER=http` and a URL. Assert a 200
returns `sent`, a 500 returns `failed`, and `outbox` returns `skipped` without
calling fetch.

- [ ] **Step 3: Implement delivery**

`deliver` posts JSON `{ id, channel, recipient, subject, body }` with a Bearer
token when present and a 10-second timeout. `providerName` returns the stored
provider value.

- [ ] **Step 4: Queue worker**

Add `processQueue` to `MessagingService`: select `queued` + `http` messages,
deliver each, set `sent` with `sentAt` or `failed`. Add a `messages` BullMQ
queue to `JobsService` with a `*/1 * * * *` scheduler and a worker calling
`processQueue`.

- [ ] **Step 5: Use the provider name everywhere**

Replace hardcoded `"local-outbox"` in notifications, WhatsApp, messaging and
appointments with `providerName()`.

- [ ] **Step 6: Expose the mode**

Add `delivery: { provider, webhook_configured }` to the messaging, WhatsApp
and notification list responses.

- [ ] **Step 7: Run tests**

Run: `npm --prefix api test -- messaging-delivery`.
Expected: PASS. Run the messaging e2e suites too.

- [ ] **Step 8: Commit**

```bash
git add api/src api/test/messaging-delivery.spec.ts api/.env.example
git commit -m "feat: add configurable message delivery gateway"
```

### Task 4: Delivery notices in the UI

**Files:**
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/components/messaging/messaging-manager.tsx`
- Modify: `frontend/src/components/notifications/whatsapp-panel.tsx`
- Modify: `frontend/src/components/notifications/compose-form.tsx`

- [ ] **Step 1: Add the response type**

Add `delivery?: { provider: "outbox" | "http"; webhook_configured: boolean }`
to `MessagingResponse`, `WhatsAppResponse` and the notification response type.

- [ ] **Step 2: Render the notice**

Show a small card at the top of each screen: for `outbox`, "Local outbox only
— messages are saved here but not delivered. Set MESSAGING_PROVIDER=http to
deliver." For `http`, "Delivery is on. Queued messages are posted to the
configured webhook."

- [ ] **Step 3: Verify**

Run: `npm --prefix frontend run typecheck`.
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/lib/types.ts frontend/src/components
git commit -m "feat(web): show message delivery mode"
```

### Task 5: eSSL biometric push

**Files:**
- Modify: `api/src/app.setup.ts`
- Create: `api/src/biometrics/iclock.controller.ts`
- Create: `api/src/biometrics/iclock.service.ts`
- Modify: `api/src/biometrics/biometrics.module.ts`
- Modify: `api/src/config/env.ts`
- Modify: `api/.env.example`
- Test: `api/test/biometric-push.e2e-spec.ts`

**Interfaces:**
- Produces: `IclockService.handshake(serial?): string`,
  `IclockService.record(serial, body): Promise<string>`.

- [ ] **Step 1: Add the text parser**

In `configureApp`, add `app.use(text({ type: "text/plain", limit: "1mb" }))`.

- [ ] **Step 2: Write the failing e2e test**

Create a branch, an active device with serial `TEST-SN`, a client and an active
subscription. POST `PIN\t<today> 09:00:00\t0\t1\t0` to
`/api/v1/iclock/cdata?SN=TEST-SN&table=ATTLOG` with `Content-Type: text/plain`.
Expect `OK` and one open attendance row with `source: "biometric"`. POST a
status-1 line and expect `checkoutAt`. POST a duplicate status-0 line and
expect no second open row. POST an unknown serial and expect no row.

- [ ] **Step 3: Implement the service**

Parse tab-separated ATTLOG lines. Map `PIN` to `Client.code`, then numeric
`Client.id`, within the device branch. Status `0` creates attendance under an
advisory lock when an active subscription exists and no open row exists.
Status `1` closes the latest open row. Emit the existing realtime events and
write audit rows with `userId: null`.

- [ ] **Step 4: Add the controller**

Expose `GET cdata`, `POST cdata`, `GET getrequest`, `POST devicecmd` under
`iclock`, all `text/plain`. Return `OK` for unknown serials and malformed
lines. When `BIOMETRIC_PUSH_TOKEN` is set, require a matching `key` query
parameter.

- [ ] **Step 5: Register and document**

Add the controller and service to `BiometricsModule`. Add the env to
`.env.example` with a note that the endpoint should be allowlisted or on a
trusted network.

- [ ] **Step 6: Add the UI note**

On `biometrics-manager.tsx`, add a card with the push path
`/api/v1/iclock/cdata`, the registered serial requirement, and the optional
`key` parameter.

- [ ] **Step 7: Run tests**

Run: `npm --prefix api test -- biometric-push`.
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src api/test/biometric-push.e2e-spec.ts api/.env.example frontend/src/components/biometrics
git commit -m "feat: accept eSSL biometric attendance pushes"
```

### Task 6: README and legacy marker

**Files:**
- Modify: `README.md`
- Create: `backend/README.md`

- [ ] **Step 1: Rewrite the README**

Cover the current stack, dev quick start with `docker compose --profile dev up
-d`, API and web commands, env, demo login, tests (`npm test`, `npm run
test:web`, `npm run test:e2e`), messaging provider setup, biometric push
setup, deploy docs and data rules. Remove the phase-1 and SQLite instructions.

- [ ] **Step 2: Mark the legacy app**

Add `backend/README.md`: "Legacy Express + SQLite app. Kept as a fallback and
migration reference until production cutover. Not started or tested by the
root scripts."

- [ ] **Step 3: Verify links**

Check that every relative path in the README exists.

- [ ] **Step 4: Commit**

```bash
git add README.md backend/README.md
git commit -m "docs: describe the current stack and legacy app"
```

### Task 7: Full verification

- [ ] **Step 1: Start the dev services**

Run: `docker compose --profile dev up -d`.
Expected: Postgres on 55432 and Redis on 56379 healthy.

- [ ] **Step 2: Run the API suite**

Run: `npm --prefix api test`.
Expected: all tests pass.

- [ ] **Step 3: Run the web checks**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build`.
Expected: all pass.

- [ ] **Step 4: Run the smoke**

Seed the dev database, start the API and web, then `npm run test:e2e`.
Expected: 1 passed.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix: verification follow-ups"
```

# Your Digital Lift — gym management admin

A gym management admin for a single fitness studio: members, plans, billing, attendance, classes,
payroll, reports and messaging. The app is a Next.js 16 admin and a NestJS 12 API backed by
Postgres 17 and Redis 8.

The old Express + SQLite + EJS app in `backend/` is legacy. It is kept as a migration reference
until production cutover and is not started or tested by the root scripts. See
`backend/README.md`.

## Stack

| Part | Technology | Local URL |
| --- | --- | --- |
| Admin | Next.js 16 App Router, Tailwind, TanStack Query | <http://localhost:3001> |
| API | NestJS 12, Prisma 7, Zod | <http://localhost:3002/api/v1> |
| Database | Postgres 17 with pgvector | `localhost:55432` |
| Queue | Redis 8, BullMQ | `localhost:56379` |

Money is stored as integer paise. Dates use `Asia/Kolkata`.

## Quick start

Requires Node 24 and Docker.

```bash
npm install
npm --prefix api install
npm --prefix frontend install

cp api/.env.example api/.env
cp frontend/.env.example frontend/.env

docker compose --profile dev up -d
npm --prefix api run db:generate
npm --prefix api run db:deploy
npm --prefix api run db:seed
```

Terminal 1 — API:

```bash
npm run dev:api
```

Terminal 2 — admin:

```bash
npm run dev:web
```

Open <http://localhost:3001> and sign in with `admin@ydl.local` / `admin123` (development seed
only). Production bootstrap rejects that password and requires a 12+ character owner password.

Useful root commands: `npm run build:api`, `npm run build:web`, `npm run start:web`,
`npm run legacy:dev`, `npm run legacy:test`.

## Tests

```bash
npm test            # API suite (Vitest)
npm run test:web    # frontend typecheck and lint
npm run test:e2e    # Playwright smoke: login, create member, find member
```

`npm test` needs the dev Postgres and Redis running and a `ydl_test` database. The dev compose
stack creates it on first start from `docker/postgres/init.sql`; the API test setup runs
`prisma migrate deploy` against `TEST_DATABASE_URL`.

The Playwright smoke needs a migrated and seeded database, then starts the API and web servers
itself unless `E2E_BASE_URL` is set. Override the login with `E2E_EMAIL` and `E2E_PASSWORD`.

GitHub Actions runs the API suite, the web checks and the Playwright smoke on every push and pull
request: `.github/workflows/ci.yml`.

## Message delivery

SMS, WhatsApp, email and notification rows are queued in the `messages` table. Delivery is set by
`MESSAGING_PROVIDER`:

- `outbox` (default) — rows stay local with status `queued`. Nothing leaves the server.
- `http` — the API posts queued rows to `MESSAGING_WEBHOOK_URL` every minute with a Bearer token
  from `MESSAGING_WEBHOOK_TOKEN`, then marks them `sent` or `failed`.

The webhook receives:

```json
{ "id": 1, "channel": "sms", "recipient": "9999999999", "subject": "Test", "body": "Hello" }
```

A non-2xx response or a timeout marks the row `failed`. The Messaging, WhatsApp and Notification
screens show which mode is active. A vendor needs a small adapter that accepts this payload.

## Biometric push

eSSL/eTime devices can push attendance to `POST /api/v1/iclock/cdata`. Register the device serial
on the Biometrics page first; the serial maps the device to its branch.

- `GET /api/v1/iclock/cdata?SN=<serial>` — handshake and device options.
- `POST /api/v1/iclock/cdata?SN=<serial>&table=ATTLOG` — tab-separated ATTLOG lines:
  `PIN<TAB>YYYY-MM-DD HH:mm:ss<TAB>status<TAB>verify<TAB>workcode`.
- Status `0` opens attendance, `1` closes the latest open row. `PIN` matches the member code or
  numeric member id. Check-in needs an active subscription on the punch date.
- Set `BIOMETRIC_PUSH_TOKEN` to require `&key=<token>` on every request.

Unknown serials and malformed lines return `OK` and are ignored, so devices do not retry forever.
The endpoint has no session auth: expose it only on a trusted network or behind an allowlist.
Firmware variants differ, so test with the actual device.

## Deploy

- Cloudflare Workers + Containers, Supabase Postgres, external Redis: `deploy/cloudflare.md`.
- VPS + Docker Compose (API, web, Postgres, Redis, Caddy): `deploy/`.
- Frontend on Vercel, API on Render, Postgres on Supabase: `deploy/vercel.md`.
- Production checklist: `docs/runbooks/production-launch.md`.

Payments and AI default to mock providers. Set `RAZORPAY_PROVIDER=razorpay` and `AI_PROVIDER` with
their credentials to use the real services.

## Layout

```
api/                    NestJS API, Prisma schema, migrations, tests
frontend/               Next.js admin
e2e/                    Playwright smoke
deploy/                 Docker, Caddy, Cloudflare and Vercel deployment
docs/                   Runbooks, phase evidence and implementation plans
backend/                Legacy Express + SQLite + EJS app (not used)
```

## Data rules

- Money is integer paise and displayed in INR.
- A member without a plan stays an Enquiry. Selling a plan creates the subscription, receipt and
  payment row and makes the member Active.
- Receipt and invoice numbers come from the branch payment counter.
- Every query is branch-scoped; the session cookie is `ydl_session` and mutating requests need the
  `x-csrf-token` header.

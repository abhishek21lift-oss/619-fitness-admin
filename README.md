# Your Digital Lift — local recreation

A standalone gym-management application rebuilt from an authorised, logged-in inspection of the
Your Digital Lift admin. The original server-rendered UI and a new Next.js admin share one Express
API and one local SQLite file.

## Run it

The repo holds two apps: the Express API + legacy server-rendered UI (`backend/`) and the new
Next.js admin (`frontend/`).

```bash
npm install
npm --prefix frontend install
```

Terminal 1 — API and legacy EJS app on <http://localhost:3000>:

```bash
npm start
```

Terminal 2 — Next.js app on <http://localhost:3001>:

```bash
npm --prefix frontend run dev
```

The Next app proxies `/api/*` to the Express app, so both must be running. New pages (login,
dashboard, members) live on `:3001`; every legacy URL keeps working on `:3000` during the migration.
Set `PORT` to change the Express port and `DATABASE_FILE` to use a different SQLite file.

Demo login: `admin@ydl.local` / `admin123` (override with `DEMO_PASSWORD`).

The first start creates `backend/data/ydl.sqlite`, applies `backend/db/schema.sql`, and seeds 70 synthetic members
plus billing, attendance, classes, content and store data. The seed functions are idempotent. To
start again from a clean database, stop the server, delete `backend/data/ydl.sqlite`, and start it again.

## Next.js admin (phase 1)

These pages are migrated to the Next app on `:3001`:

- `/login` — staff sign-in
- `/dashboard` — live stats, revenue and check-in charts, 7/30/90-day ranges
- `/members` — search, status filter, pagination
- `/members/[id]` — profile and subscriptions
- `/members/new` — create a member

Everything else stays on the legacy EJS app on `:3000` until later phases. Both UIs use the same
session cookie and database, so signing in on either app works on the other.

## API

The Express app exposes a JSON API under `/api/v1`. The Next app proxies `/api/*` to it, keeping
requests same-origin.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/auth/me` | Current user, branch and CSRF token |
| POST | `/api/v1/auth/login` | Sign in (rotates the session) |
| POST | `/api/v1/auth/logout` | Destroy the session |
| GET | `/api/v1/dashboard?range=today\|7\|30\|90` | Stats, series and recent lists |
| GET | `/api/v1/members?q=&status=&page=&limit=` | Search members |
| GET | `/api/v1/members/:id` | Member and subscriptions |
| POST | `/api/v1/members` | Create a member |
| GET | `/api/v1/lookups` | Trainers, users, plans and services |

Authentication uses the `ydl_session` cookie. Every mutating request must send the session's CSRF
token in the `x-csrf-token` header; read it from `/auth/me` or the login response. Errors are JSON:
`{ "error": { "code": "...", "message": "...", "fields"?: { ... } } }`. Money is integer paise.

## What is implemented

- Dashboard with live counts, date ranges, follow-ups and recent activity.
- Members, enquiries, follow-ups, quick billing, plans, combos, coupons, receipts, subscriptions,
  payments, freezing, renewals and balance tracking.
- Attendance, live traffic, check-in leaderboards, appointments, trainers and payroll inputs.
- Batches, class calendar, bookings, capacity, attendance and class feedback.
- Accounts registers and Analysis reports with date filters, search and CSV export.
- Notification, WhatsApp, SMS and email pages backed by a local outbox.
- Fitness Center, App Settings and More Options groups, including branches, settings, biometric
  device register, content, community moderation, wallet, stores and orders.
- Staff accounts, access control, leaves, targets, vendors, referrals, transformations and rewards.
- Tutorial walkthroughs and an FAQ page.

All 152 navigation destinations return a working page.

## Data rules

- Money is stored as integer paise and displayed in INR.
- Dates are ISO `YYYY-MM-DD`; the demo branch timezone is `Asia/Kolkata`.
- A member without a plan stays an Enquiry. Selling a plan creates the subscription, receipt and
  payment row and makes the member Active.
- Receipt and invoice numbers are generated from the local payment counter (`RCPT-` / `INV-`).
  The Invoice Settings page stores a preferred numbering policy for later use; it does not renumber
  documents that already exist.
- Coupons are validated when a plan is sold through Quick Billing. A coupon stores either a
  percentage or a flat amount, and its used count increases with each sale.
- CSV exports contain exactly the rows visible under the current filters.

## Honest limitations

These are deliberate, not hidden failures:

- **No external messaging.** WhatsApp, SMS, email, push and notification rows are written to the
  `messages` table with status `queued` (or `simulated` for demo rows). No provider is contacted,
  so queued never means delivered. Test-email and recharge actions queue or record locally.
- **No biometric connection.** Device serials and an extended device register are stored, but no
  eSSL/eTime server is polled. Attendance is recorded manually.
- **No payment gateway.** Payment modes are labels on local receipts. No online capture occurs.
- **Currency preference only.** The branch currency and tax percentage are stored, but totals are
  still formatted in INR and no conversion is performed.
- **Images are URLs.** Gallery, banner, recipe and profile images are stored as links; there is no
  file-upload pipeline.
- **Single-tenant demo.** Generic edit/delete handlers address rows by id. The app ships with one
  branch and is not hardened for untrusted multi-tenant hosting.
- **No member import.** Members are added one at a time (full or quick form).

## Tests

```bash
npm test
```

The backend suite covers schema migration, seeding, enquiry handling, plan sales, coupon
application, payments, freezing, attendance check-in/checkout and the `/api/v1` endpoints.

Frontend checks:

```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

## Deployment

- VPS + Docker Compose (API, web, Postgres, Redis, Caddy): `deploy/`.
- Frontend on Vercel (API on Render, Postgres on Supabase): `deploy/vercel.md`.

## Layout

```
backend/server.js        startup, seeding, graceful shutdown
backend/src/app.js       Express app, security headers, route mounting
backend/src/api/         JSON API under /api/v1
backend/src/routes/      legacy EJS feature routes and the generic CRUD helper
backend/src/services/    billing, clients, attendance, dashboard queries
backend/src/reports/     register and analysis definitions
backend/db/schema.sql    full SQLite schema
backend/src/seed.js      base branch, users and plans
backend/src/seed-demo.js synthetic demo data (idempotent)
backend/tests/           node:test suite
frontend/views/          legacy EJS pages and partials
frontend/public/         legacy CSS, client JavaScript, favicon, uploads
frontend/src/app/        Next.js App Router pages
frontend/src/components/ Next.js UI (app shell, dashboard, members, shadcn primitives)
frontend/src/lib/        API clients, types, formatting and form schemas
inspection/              page catalogue and source-app documentation
```

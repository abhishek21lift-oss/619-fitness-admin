# Backend and App Modernization — Design

Date: 2026-11-08
Status: Draft — awaiting approval
Approach: B — full replacement, one cutover
Supersedes: the approach-A draft of this document

## Intent

Replace the Express/JavaScript/SQLite application and its EJS screens with one modern stack:
NestJS + TypeScript + Prisma + Postgres + Redis/BullMQ + Socket.io, and Next.js for every screen that
launches. The legacy app stays live as the production system while the replacement is built against a
copy of its data. At parity, a scheduled cutover migrates the data and switches traffic.

The product goal is an AI-driven gym application: the owner opens the dashboard and sees who needs
attention today with a ready-to-send follow-up. AI is part of the launch scope, not a later add-on.

**Data-source note.** The owner confirmed the migration source is a production SQLite snapshot of
this Express app. The checked-in `backend/data/ydl.sqlite` is documented as a 70-member synthetic seed
and remains a development fixture only. The production snapshot, its WAL, and the uploads directory
must be supplied before Phase 0. The 1,130-client figures in `inspection/DOCUMENTATION.md` describe the
hosted Django tenant, not this source; validation uses the snapshot's own counts.

## Current state (facts from recon)

- Express 5 on Node 24, plain JavaScript, synchronous `node:sqlite`.
- 17 route files with 204 handlers; 91 EJS views; 64 tables; 5 services.
- Roles in use: `owner`, `front_desk`, `trainer`; `requireRole` and permission checks exist but are
  not applied to routes.
- Opaque `ydl_session` cookie, `sessions` table, scrypt passwords, `x-csrf-token` on mutations.
- Money is integer paise. Dates are `YYYY-MM-DD` strings; timestamps are ISO strings.
- The nav exposes 15 module groups and roughly 150 links, including several template leftovers
  (store, wallet, community, challenges, biometrics, DLT SMS, app content, multi-branch analysis).
- The Next.js slice already covers login, dashboard, members list/detail/create, and lookups.
- Docker and Compose are installed. Postgres, Redis, Razorpay credentials, and an AI key are not.

## Goals

1. One Postgres database with Prisma migrations and typed access.
2. NestJS API under `/api/v1`, with OpenAPI output consumed by the frontend.
3. Next.js screens for every module in the agreed launch scope, using the existing frontend stack.
4. Session auth with roles and permissions, Redis-backed throttling and rate limits.
5. Redis + BullMQ for reminders, dunning, and AI jobs; Socket.io for live check-ins and class capacity.
6. Razorpay recurring payments and webhooks with idempotent processing and failed-payment retries.
7. AI owner assistant as a launch feature, with whitelisted queries, quotas, and an audit trail.
8. A rehearsed production→Postgres migration and a cutover/rollback plan.
9. Decommission the legacy app after a 14-day read-only window; keep its repository history and a
   verified database backup.

## Non-goals

- Running the old and new apps against the same database at the same time.
- A member mobile app or member portal in the launch scope.
- AI workout/diet generation, automatic message sending, or AI-initiated payments.
- Microservices, Kubernetes, event sourcing, or a separate vector database.
- Multi-tenant SaaS billing; the schema supports branches, but the launch is one gym.

## Anti-goals

- Two sources of truth for member, payment, or attendance data.
- A model with raw database access or the ability to send messages or move money.
- A cutover with no data validation and no rollback path.
- Copying the old UI pixel for pixel; rebuild the workflows in the Next stack, not the 2015 layout.

## Constraints

1. **The legacy app cannot use Postgres.** Its database calls are synchronous; `pg` is asynchronous.
   It stays on SQLite until the cutover, then is retired.
2. **The legacy app is the production system until cutover.** New work ships to staging only. Critical
   fixes to legacy are allowed; feature work is frozen (see Risks).
3. **Rollback is time-boxed to the cutover window.** Until the first write lands in Postgres, switching
   traffic back to the untouched legacy database is a clean rollback. After that, recovery is
   forward-fix plus manual reconciliation; no reverse migration is built. The switch therefore happens
   in a short, low-traffic window, and legacy writes stay blocked after the switch.
4. **India-first domain.** INR, GST/CGST/SGST, UPI, `Asia/Kolkata`, paise integers.
5. **Node 24, npm, Docker.** Postgres 17 + pgvector and Redis 8 run in Compose; Razorpay and AI keys
   are supplied later.

## Approaches considered

### Delivery shape

1. **API-first strangler (approach A).** New NestJS app beside legacy, shared SQLite, Postgres deferred
   until EJS retires. Rejected by the owner: it leaves the old UI and a temporary shared database.
2. **Full replacement, one cutover (chosen).** Build the complete replacement against Postgres, migrate
   and switch once. Clean end state, no dual running, Postgres from day one.
3. **TypeScript in place on Express.** Smallest change, but never reaches NestJS or the requested
   stack. Rejected.

### Authentication

1. **Opaque session cookies in Postgres (chosen).** Simple, revocable, works with the Next proxy, no
   token-refresh machinery.
2. JWT access + refresh tokens. More moving parts, harder revocation, no benefit at this scale.
3. Clerk / Supabase Auth / NextAuth. Adds a vendor and a second user store; not justified for one gym.

### API contract

1. **REST + OpenAPI generated from Nest DTOs (chosen).** Standard, testable, typed client generation
   with `openapi-typescript`.
2. Shared tRPC router. Tight coupling and a larger rewrite of the existing Next data layer.
3. Hand-written frontend types. Drift across 30+ modules; rejected.

### Payments

1. **Razorpay (assumed).** INR, UPI Autopay, e-mandates, GST-friendly.
2. Stripe. Works, but weaker UPI recurring coverage for Indian gyms. Rejected unless the business is
   not India-based.

### Realtime

1. **Socket.io + Redis adapter (chosen).** Native to Nest, no extra vendor.
2. Supabase Realtime. Adds a vendor for no gain.

## Scope

### Launch scope (rebuild)

| Area | Screens and behaviour |
|---|---|
| Auth | Login, logout, session, staff accounts, access control, branch switching |
| Dashboard | Stats, revenue/check-in charts, expiring, follow-ups, recent payments, AI Today |
| Members | List, profile, create/edit, quick add, medical, documents, measurements, referrals, birthdays, transformations |
| Enquiries | Add, list, follow-ups, conversion |
| Memberships | Plans, subscriptions, renewals, freeze/extend/cancel/transfer/upgrade, coupons, combos |
| Billing | Receipts, invoices, payments, balance dues, write-offs, refunds (manual) |
| Attendance | Member check-in/out, traffic, staff attendance |
| Classes | Batches, slots, sessions, bookings, waiting list, class and session feedback, programs |
| Appointments | Day view, create, status |
| Staff | Staff/trainer records, access control, targets, leave; no payroll (see below) |
| Trainer content | Workout plans, diet plans, exercises, recipes, client plans, measurement settings |
| Facility | Equipment, notices, rules, events, general feedback |
| Payroll & expenses | Payroll calculator/register, expenses, vendors |
| Multi-branch | Branch records, branch switcher, branch-scoped users, cross-branch reports |
| App content | Gallery, banners, quick actions, social links, app permissions |
| Community & wallet | Community moderation, challenges, teams, leaderboards, wallet categories, activities, transactions, register |
| Store & e-commerce | Stores, products, orders, order view |
| Biometrics | Biometric manager, extended settings, device list, attendance device mapping |
| SMS & email | DLT OTP settings, SMS balance/recharge/bulk/history, email manager, message history |
| Course orders & SMS recharges | Course order records, SMS recharge history |
| Accounts | Registers and analyses via one report engine, CSV export, print views |
| Notifications | Local outbox, templates, WhatsApp settings/history; external SMS/email only if the source app uses it |
| Settings | Branch, taxes, invoice/receipt prefixes, services, plans, message templates, payment keys |
| Help | Tutorials and FAQ |
| AI | Today list, briefing, draft message |
| Payments | Razorpay orders, mandates, webhooks, dunning tasks |
| Realtime | Live check-ins, class capacity, payment events |

Every module is in the launch scope. Multi-branch is a first-class feature: users can be assigned to
one or more branches, and owners/managers can switch branches and run cross-branch reports. This adds
a `user_branches` table and branch-scoped permission checks.

### Module scope decisions

Every module exposed by the legacy app is in scope; there is no archive list. The five modules
previously proposed for archiving (store/e-commerce, biometrics, DLT SMS/email, course orders, SMS
recharges) are used and are included.

- Parity means the behaviour the source app actually has. The checked-in clone saves biometric, DLT,
  and WhatsApp settings locally without contacting a device or provider. If the production snapshot's
  app talks to real providers, their contracts, credentials, and device protocols are required in
  Phase 0; the new app does not invent integrations the source did not have.
- Overlapping names are resolved once: member measurements are recorded under Members; measurement
  settings live under Trainer content; class/session feedback lives under Classes; general feedback
  lives under Facility; payroll lives under Payroll & expenses, not Staff.

## Architecture

```
Browser ──▶ Caddy (TLS) ──▶ Next.js :3001 ──rewrite /api/*──▶ NestJS API :3002 ──▶ Postgres :5432
                                   │                                │
                                   └── static assets                ├──▶ Redis :6379 (throttle, queues, sockets)
                                                                    ├──▶ Razorpay
                                                                    └──▶ LLM provider

Worker :3003 ── BullMQ ──▶ Postgres / Redis / Razorpay / LLM
```

- Next and the API are served from one origin in production, so cookies and CSRF work without CORS.
- `API_ORIGIN` configures the Next rewrite in development.
- API and worker are separate containers from one codebase; only the API serves HTTP.
- The legacy app at `:3000` is not part of the production composition after cutover.

### Repository layout

```
api/                    NestJS API and worker
  prisma/schema.prisma
  prisma/migrations/
  prisma/seed.ts
  scripts/extract-sqlite.ts
  scripts/import-postgres.ts
  src/common/           config, errors, validation, auth guards, request id
  src/auth/
  src/members/
  src/billing/
  src/attendance/
  src/classes/
  src/enquiries/
  src/staff/
  src/reports/
  src/settings/
  src/notifications/
  src/payments/
  src/ai/
  src/tasks/
  src/realtime/
  src/health/
  test/
frontend/               Next.js app (existing)
  src/app/(app)/...
  src/components/...
  src/lib/api*.ts
  src/lib/generated/api.ts
backend/                legacy API + EJS app, untouched until cutover
frontend/views/         legacy EJS views, removed at decommission
```

- `api/` is a separate npm package with its own lockfile. Root scripts delegate.
- After the 14-day window, `backend/`, `frontend/views`, and legacy public assets are removed; the
  database and uploads backups are archived.
- No monorepo workspaces. The API contract is shared through generated OpenAPI types.

## Data model

### Postgres design rules

- Prisma migrations from scratch; no introspection of the old schema.
- Keep table and column names where they map cleanly, to reduce migration risk.
- `Int` money in paise; never floats.
- Date-only columns use `date`; timestamps use `timestamptz`; API serializes to ISO strings.
- Booleans replace SQLite 0/1.
- JSON text columns become `Json` where the payload is structured.
- IDs remain auto-increment integers so URLs and the existing frontend keep working.
- No Prisma enums for status fields; use strings plus service-level validation, so status changes do
  not require a migration.
- Partial unique indexes (one open attendance row per member) are added in raw SQL migrations.
- `pg_trgm` indexes for member name/phone search if `ILIKE` is slow. `pgvector` is installed but unused
  until a semantic feature is approved.

### Schema changes from the legacy model

- Add `users.client_id` (nullable, unique) for future member login.
- Add `user_branches` for multi-branch access; `users.branch_id` remains the primary branch.
- Add `staff_tasks` for reminders, failed/unmatched payments, and AI suggestions.
- Add `webhook_events`, `gateway_subscriptions`, `ai_runs`, `ai_insights`.
- Add gateway ids, status, and `gateway_fee_paise` to `payments`.
- Add `membership_plans.gateway_plan_id`.
- Add `documents.storage_key`; imported file paths are rewritten to it.
- Create every legacy table in the Prisma schema, including the archived-at-one-point modules, so the
  export never drops history.
- Drop unused columns only when no history is needed; otherwise migrate and leave dormant.
- Add `deleted_at` where the launch scope needs soft delete; keep hard deletes for safe child records.

### Status, money, and numbering decisions

- Active/inactive is derived from subscriptions in every new query. `clients.status` is recalculated
  during migration and on billing writes. The migration report lists every status change; the demo
  data alone has 55 `active` clients but only 27 with an active subscription.
- Dashboard counts come from subscriptions, not the cached `clients.status` column.
- Renewal invoices use the tax-inclusive total: selling price + CGST + SGST − discounts. The gateway
  charges exactly that amount. Gateway fees are recorded on the payment but never reduce the invoice
  total; they post as an expense.
- Receipt and invoice numbers stay global (not per branch) and continue from the highest existing
  numeric suffix, so imported numbers are never reused or renumbered. The prefix comes from settings.
  The legacy code stores `receipt_prefix`/`invoice_prefix` but ignores them and hardcodes `RCPT`/`INV`;
  the new app fixes that without renumbering history.

### Data migration

- The migration is mandatory and is rehearsed at least twice on a production snapshot. The final run
  happens during the cutover freeze. No demo-only shortcut is available.
- `api/scripts/extract-sqlite.ts` reads the production SQLite snapshot with `node:sqlite`, and
  `api/scripts/import-postgres.ts` writes Postgres through Prisma in foreign-key order, in batches,
  inside one transaction per table group.
- If the supplied snapshot turns out not to be this app's SQLite schema, stop and re-plan the
  extractor rather than guessing.
- Transformations: 0/1 → boolean, JSON text → JSON, `YYYY-MM-DD` → date, UTC timestamps →
  timestamptz, empty strings in date fields → null.
- Sequences are reset after load.
- Files: copy every referenced upload from the production host into `UPLOAD_DIR`, rewrite DB paths
  to `storage_key`, and record missing files in the validation report. Legacy
  `/static/uploads/*` and `/uploads/*` paths are never served by the new stack.
- Staff passwords: the source uses scrypt hashes, which the new app can verify. Unsupported hashes
  are reset through an owner-issued one-time link. Member logins do not exist at launch.
- Validation: row counts per table, foreign-key integrity, financial totals (payments, balances,
  subscriptions), no duplicate receipt/invoice numbers, and spot checks on 20 members with their
  subscriptions and receipts. Counts are compared with the source snapshot's own totals.
- The final backup uses `VACUUM INTO` (or the SQLite backup API) while legacy writes are blocked, plus
  WAL checkpoint, plus a copy of the uploads directory. A restore into a scratch database is verified
  before the window.

## API

- Base path `/api/v1`; OpenAPI at `/api/docs` (disabled or protected in production).
- Error envelope unchanged:
  `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Pagination: `page`, `limit` (default 25, max 200), `q`, module filters; responses include `rows`,
  `total`, `page`, `limit`.
- Validation with Zod DTOs; unknown fields rejected.
- Mutations write `audit_log` in the same transaction.
- All queries are branch-scoped from the session, never from the request body.
- Complex reports use parameterized raw SQL behind typed services.
- File uploads: local `UPLOAD_DIR`, size/type limits, authenticated download route. Legacy
  `/static/uploads/*` and `/uploads/*` are not served after cutover. Move to object storage only if
  deployment demands it.
- CSV exports generated server-side; receipts and invoices are print-friendly Next routes.

### Auth and permissions

- Opaque session cookie `ydl_session`: 32-byte random token, SHA-256 stored, 7-day expiry, rotated on
  login, httpOnly, SameSite=Lax, Secure in production.
- Per-session CSRF token, `x-csrf-token` required on mutations.
- Passwords remain scrypt-verifiable; successful logins are rehashed to Argon2id.
- Login throttle in Redis: per IP + email, 10 failures per 5 minutes. Global and per-route rate limits.
- Roles: `owner`, `manager`, `front_desk`, `trainer`, `member`.
- Permission matrix (defaults, overridable per user):
  - Owner: everything.
  - Manager: everything except owner-only settings, staff deletion, role/permission changes, and
    payment edits.
  - Front desk: members, enquiries, billing, attendance, appointments, payments, tasks, notifications.
    Can collect payments and apply discounts only when `discounting_permission` is set. Cannot refund,
    write off, delete members, edit a recorded payment, change plan prices, touch payroll, or change
    permissions.
  - Trainer: assigned members only (`assigned_trainer_id` or membership of a batch they train),
    classes, workouts/diets, measurements, appointments, feedback; no billing or settings.
  - Member: own profile, subscription, payments, bookings (member portal later).
- Legacy `permissions_json` overrides are imported and mapped by key; `only_his_clients` and
  `discounting_permission` carry over. Unknown keys are preserved and flagged for review rather than
  silently dropped.
- Branch access uses `user_branches`: owners and managers can switch across all branches or their
  assigned set; front desk and trainers are scoped to their assigned branches. Every query derives
  the active branch from the session, never from the request body.
- The backend enforces every rule; the UI only hides what the role cannot do.

## Frontend

- Keep Next 16, React 19, TypeScript 6, Tailwind 4, shadcn, TanStack Query, RHF + Zod.
- Add TanStack Table for server-paginated lists and a shared filter bar.
- Server Components fetch the initial page; client components handle filters, mutations, and optimistic
  updates.
- Shared primitives after the first two repetitions: `DataTable`, `FormField`, `MoneyInput`,
  `DatePicker`, `ConfirmDialog`, `PageHeader`, `EmptyState`.
- Route groups: members, enquiries, memberships, billing, attendance, classes, appointments, staff,
  reports, settings, tasks.
- Print routes for receipts and invoices.
- Accessibility: WCAG 2.2 AA, keyboard navigation, focus management, labelled controls, contrast.
- Generated API types from OpenAPI replace hand-written response types incrementally.

## Async work and realtime

- BullMQ queues: `notifications`, `payments`, `ai`, `maintenance`.
- Worker container processes jobs; the API only enqueues.
- Repeatable jobs: renewal reminders, balance-due reminders, webhook retries. AI scoring is deferred
  with the AI roadmap and is not a launch job.
- Reminders create `staff_tasks` and draft messages; nothing is sent automatically in the launch scope.
- Socket.io namespace `/realtime`, session-cookie handshake, rooms `branch:<id>` and `user:<id>`.
- Events: `attendance.checkin`, `attendance.checkout`, `class.capacity`, `payment.received`,
  `task.created`.
- All events originate in Nest; no legacy bridge is needed.

## AI

### Launch feature: owner "Today" assistant

Goal: the owner opens the dashboard and sees who needs attention today with a ready-to-send message.

- `GET /api/v1/ai/today?date=` — deterministic context, no LLM. Roles: owner, manager, front_desk.
- `POST /api/v1/ai/briefing` — one streaming completion over the precomputed context; cached per
  branch and date in `ai_insights`; regenerated on demand. Roles: owner, manager.
- `POST /api/v1/ai/draft-message` — `{ memberId, kind: renewal | winback | payment }` returns draft
  text for a human to edit and send, using the member summary and branch templates. No send endpoint.
  Roles: owner, manager, front_desk.
- Next dashboard card merges today buckets and open staff tasks, with a "Draft message" action.

### Bucket definitions (exact)

- **Expiring**: latest subscription per member with `status = 'active'` and `end_date` between today
  and today + `settings.expiring_days` (default 7).
- **Overdue balance**: subscription balance greater than zero and either a related payment with
  `next_due_date < today`, or `end_date < today` with an outstanding balance. A brand-new partial
  payment is a balance due, not overdue until its due date passes.
- **Follow-ups due**: `followups.status = 'open'` and `due_date <= today`.
- **Unanswered enquiry**: `enquiries.status = 'open'`, no follow-up with `status IN ('done','cancelled')`,
  and `enquiries.date` at least 3 days old. The open follow-up created at enquiry time does not count
  as contact.
- **Inactive active member**: a subscription with `status = 'active'` and `end_date >= today`, whose
  `start_date` is at least 10 days ago, with no attendance on or after
  `max(start_date, today - 10 days)`. Never-checked-in members count once their start date is old
  enough. `clients.status` is not used because it is only recalculated on billing writes.

### Guardrails

- Queries live in typed service functions (`listExpiringMembers`, `listOverduePayments`,
  `listDueFollowups`, `listInactiveMembers`, `listNewEnquiries`, `getMemberSummary`), not in prompts.
  A model-driven tool loop is deferred until the chat feature.
- Every query derives `branchId` from the session and checks the caller's role.
- No raw SQL, no arbitrary HTTP, no sends, no payment actions, no writes except the audit row.
- Member notes and messages are untrusted data delimited in prompts; they cannot change query access.
- Per-user daily quota and per-branch monthly budget in Redis, with a hard stop and a clear error.
- `ai_runs` records the assembled context, output, tokens, latency, and status. No provider key
  reaches the browser. The default context sends first name, plan, dates, amounts, and status only;
  phone, email, address, Aadhaar/PAN, notes, and message bodies are excluded. Notes are included only
  when `AI_INCLUDE_NOTES=true` after the owner confirms DPDP consent.
- Provider is configured with no training on submitted data and the shortest available retention.
  Provider and model are configuration (`AI_PROVIDER=mock|openai|anthropic|google`, `AI_MODEL`, keys).
- Tests use `AI_PROVIDER=mock`; the launch requires one real key.

### AI roadmap after launch

1. Nightly churn and lead scores with LLM explanations (deterministic features first).
2. Trainer plan drafting for workouts and diets, always human-approved.
3. Member-facing assistant once member login and the member portal exist.
4. Semantic search over notes/messages with `pgvector` only after a proven use case.

## Payments (Razorpay)

### Checkout and mandate endpoints

| Method | Path | Purpose | Roles |
|---|---|---|---|
| POST | `/api/v1/payments/orders` | `{ clientId, subscriptionId?, planId?, purpose: "dues" \| "renewal" }`; server resolves the amount and returns the hosted-checkout payload | owner, manager, front_desk |
| POST | `/api/v1/payments/mandates` | `{ clientId, planId }`; creates a Razorpay subscription for auto-renewal and returns the authorization link | owner, manager, front_desk |
| POST | `/api/v1/webhooks/razorpay` | signature-verified gateway events | none (signature only) |

- `membership_plans.gateway_plan_id` maps a local plan to a gateway plan.
- Checkout is hosted by Razorpay; no card data touches YDL servers.
- The webhook verifies `X-Razorpay-Signature` against the raw body, stores the event in
  `webhook_events` by unique `event_id`, acknowledges immediately, and processes via BullMQ.
- Member detail gets "Collect payment" and "Set up autopay".

### Ledger rules for a captured payment

- **Renewal** (`purpose = renewal`, or any charge on a mandate): create a new `subscriptions` row,
  copy plan/trainer, set `previous_subscription_id`, and record the payment. The start date defaults
  to the day after the current end date (today when already expired) but the front desk may backdate
  it for late renewals; end date derives from the plan tenure. The invoice and gateway amount are the
  tax-inclusive total. One invoice per tenure, history preserved.
- **Dues** (`purpose = dues`): apply the captured amount to the existing subscription balance; never
  allocate above the balance.
- **Partial capture**: record what arrived, keep the balance and partial/pending status, keep dunning,
  and create a staff task because partial hosted-checkout captures are unusual.
- **Gateway fee**: store Razorpay's fee and tax on the payment for reconciliation; post the fee as an
  expense, never as a reduction of the invoice total.
- **Overpayment or unmatched payment**: never auto-credit and never silently drop. Store the event with
  `status = needs_review`, create a staff task, and leave allocation to the front desk. The unique
  gateway payment id prevents double-recording.
- **No matching member or subscription**: same `needs_review` path; match by receipt/order notes when
  possible.
- Idempotency: unique `gateway_payment_id` on `payments` plus unique `webhook_events.event_id`.
  Reprocessing returns the existing payment.

### Failures, dunning, and access

- On `payment.failed` / `subscription.halted`, update `gateway_subscriptions`, schedule a retry
  notification, and create a staff task. Retry schedule is configurable in `settings`.
- Auto-debit retries are owned by Razorpay; YDL reacts to webhooks and adds alternate-payment links.
- A failed payment does not revoke gym access early. Membership status changes when `end_date` passes
  and `recalculateClientStatus` runs, matching today's behavior.
- Refunds and chargebacks are stored as webhook events and staff tasks; automated refund ledger
  entries are a later feature.

## Cutover

Trigger: launch-scope parity signed off, migration rehearsed twice, the production snapshot is in hand,
Razorpay and AI credentials are live, and a low-traffic window is agreed.

Prerequisite: a small legacy maintenance mode ships before the window. It is middleware that blocks
non-GET requests when `MAINTENANCE_MODE=1` and still allows reads. It is built and tested on staging in
Phase 0, not invented on cutover night.

1. Announce the window and enable legacy maintenance mode; confirm a blocked write returns a clear
   error.
2. Take the final backup with `VACUUM INTO` (or the SQLite backup API), checkpoint the WAL, copy the
   uploads directory, and move both off the host. Verify a restore into a scratch database.
3. Run the extractor and importer into an empty Postgres schema; copy files into `UPLOAD_DIR` and
   rewrite paths to `storage_key`.
4. Validate row counts, foreign keys, financial totals, receipt/invoice uniqueness, and file checks;
   run the API smoke suite.
5. Switch DNS/proxy from legacy to the new stack; enable Secure cookies.
6. Run post-cutover smoke: login, dashboard, member create, sale, payment, check-in, class booking,
   receipt print, AI card, webhook replay, file download.
7. Monitor errors and latency for 24 hours.
8. Keep the legacy app and its backup read-only for 14 days for reference, then decommission it.
   The decommission unit is `backend/` plus `frontend/views`, legacy `frontend/public` assets, and the
   legacy `/static` mount; the Next app and its `frontend/public` assets stay.
9. Rollback is available only until the first Postgres write. Before that, switch traffic back to the
   untouched legacy database. After that, recovery is forward-fix plus manual reconciliation of the
   few writes made; no reverse migration is built.

- No dual writes.
- The real-data migration is mandatory; there is no fresh-seed shortcut.

## Deployment

- Compose services: `web`, `api`, `worker`, `postgres` (`pgvector/pgvector:pg17`), `redis`, `caddy`.
  This assumes a single VPS, which the owner must confirm; Vercel plus a hosted API would change file
  storage, WebSocket proxying, and cookie/CORS design.
- Caddy terminates TLS and proxies both Next and `/api/*`; it also proxies the Socket.io upgrade.
- The cutover requires owner control of DNS and TLS. If the domain sits with the SaaS vendor, the
  switch plan must be agreed before Phase 0.
- Volumes: Postgres data, uploads, backups.
- `prisma migrate deploy` runs on API start or as a release step.
- Nightly `pg_dump` and uploads backup; restore documented and tested once.
- Health endpoints: `/health/live`, `/health/ready` (database + Redis).
- Structured logs with request ids; no external observability stack in the launch scope.
- Separate dev Compose profile keeps Postgres and Redis local; legacy app still runs with `npm start`.

## Testing and verification

- Backend unit tests: billing ledger, renewals, freeze/extend/cancel/transfer, attendance rules,
  client status, report queries, permission matrix.
- API contract tests: Vitest + Supertest against a real Postgres test database, migrations applied,
  seeded fixtures; cover auth, CSRF, errors, pagination, filters, mutations, and role denials.
- Frontend: typecheck, lint, production build; component tests for shared form/table primitives.
- E2E (Playwright): login, create member, sell plan, take payment, renew, freeze, check-in, book class,
  print receipt, dashboard, AI card with mock provider, Razorpay webhook replay, permission denials.
- Accessibility: axe checks on login, dashboard, member list/detail, billing form, AI card.
- Migration: rehearsal logs, row-count and financial-total diffs, FK checks, file-missing report,
  receipt/invoice uniqueness, active-status diff, and spot-check report.
- Security: uploaded files are not publicly reachable, legacy `/uploads/*` and `/static/uploads/*`
  return 404 on the new stack, and permission denials cover refunds, write-offs, payment edits,
  payroll, and cross-branch access.
- Cutover dry run on a production snapshot at least once before the real window, including the
  maintenance-mode block and the backup restore.
- Load smoke: 50 concurrent check-ins and member searches without errors.

## Configuration

- `DATABASE_URL`, `REDIS_URL`
- `PORT`, `API_PORT`, `API_ORIGIN`
- `SESSION_COOKIE_SECURE`, `SESSION_SECRET`
- `UPLOAD_DIR`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `AI_PROVIDER`, `AI_MODEL`, provider key, `AI_DAILY_QUOTA`, `AI_MONTHLY_BUDGET_PAISE`,
  `AI_INCLUDE_NOTES`
- `MAINTENANCE_MODE` (legacy app only)
- `LOG_LEVEL`

Secrets live in `.env` (gitignored); `.env.example` lists names only.

## Migration phases

### Phase 0 — Foundation and scope lock

- Scope is confirmed: every module is in, and there is no archive list.
- Obtain the production SQLite snapshot, WAL, uploads, and staff hashes.
- Build and test the legacy maintenance-mode flag; rehearse the WAL-safe backup and restore.
- Record permission mappings, active-status diffs, and the receipt/invoice numbering policy.
- Scaffold `api/` (NestJS, strict TS, Vitest, ESLint), Compose with Postgres/Redis, `.env.example`.
- Prisma schema for all legacy tables, initial migration, TypeScript seed.
- Auth, error envelope, validation, request ids, health endpoints, OpenAPI.
- Production→Postgres extractor and importer with the validation report, rehearsed on the snapshot.
- Next shell: API client, generated types, layout/nav for the launch modules.
- Exit: login against Postgres on staging; two migration rehearsals pass; scope and permissions signed
  off.

### Phase 1 — Members, memberships, billing, dashboard

- Members list/profile/create/edit, medical, documents, referrals, birthdays.
- Plans, subscriptions, renewals, freeze/extend/cancel/transfer/upgrade, coupons, combos.
- Receipts, invoices, payments, dues, write-offs, refunds (manual), print views.
- Tax rates, receipt/invoice prefixes, numbering, and services settings, because billing needs them.
- Dashboard stats, charts, expiring, follow-ups, recent payments.
- Exit: a member can be created, sold a plan, paid, renewed, frozen, and receipted end to end.

### Phase 2 — Enquiries, attendance, classes, appointments, staff

- Enquiries, follow-ups, conversion.
- Check-in/out, traffic, staff attendance.
- Batches, slots, sessions, bookings, waiting list, feedback, programs.
- Appointments day view.
- Staff/trainer records, access control, targets, leave.
- Exit: one full front-desk day runs on the new stack.

### Phase 3 — Reports, settings, notifications, facility, app content

- Report engine with all registers and analyses, CSV export, print.
- Remaining branch, plan, template, and payment settings; tax and numbering already ship in Phase 1.
- Notification outbox, WhatsApp settings/history.
- Facility: equipment, notices, rules, events, feedback.
- App content: gallery, banners, quick actions, social links, app permissions.
- Help/FAQ.
- Exit: these modules pass their parity checklist.

### Phase 3b — Trainer content, community, payroll, multi-branch

- Workout plans, diet plans, exercises, recipes, client plans, measurement settings.
- Community moderation, challenges, teams, leaderboards.
- Wallet categories, activities, transactions, register.
- Payroll calculator/register, expenses, vendors.
- Multi-branch records, branch switcher, branch-scoped users, cross-branch reports.
- Exit: all modules pass their parity checklist.

### Phase 3c — Store, biometrics, SMS/email, course orders, SMS recharges

- Stores, products, orders, order view.
- Biometric manager, extended settings, device list, attendance device mapping.
- DLT OTP settings, SMS balance/recharge/bulk/history, email manager, message history.
- Course order records, SMS recharge history.
- External provider and device integrations only where the source app actually has them; local
  records at parity otherwise.
- Exit: these modules pass their parity checklist.

### Phase 4 — AI, payments, realtime, queues

- AI module, quotas, audit, bucket queries, briefing, draft message, dashboard card.
- Razorpay orders, mandates, webhook verification, idempotency, dunning tasks.
- BullMQ reminders and worker container.
- Socket.io live check-ins, class capacity, payment events.
- Exit: AI card answers "who today"; a test-mode payment records and a failure retries; a check-in
  appears live.

### Phase 5 — Cutover

- Final rehearsal, maintenance mode, WAL-safe backup with verified restore, data load, validation,
  traffic switch.
- Rollback only before the first Postgres write; after that, forward-fix.
- Legacy read-only for 14 days, then decommissioned.
- Exit: new stack live, legacy decommissioned, backups and restore verified.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Big-bang cutover loses or corrupts data | Two rehearsals, counts/checksum/FK validation, WAL-safe final backup with verified restore, maintenance window, time-boxed rollback |
| Production snapshot is unavailable or stale | Obtain it with its WAL and uploads in Phase 0; rehearse on a fresh copy each time |
| Member files 404 or leak publicly | Copy files to `UPLOAD_DIR`, rewrite paths, authenticated downloads, legacy upload routes return 404, missing-file report |
| Permission mapping locks staff out or over-grants | Imported overrides mapped by key, money-moving actions denied to front desk by default, per-role E2E denials |
| Rollback is expected after new writes | State the contract up front: clean rollback only before the first Postgres write, forward-fix after |
| Large confirmed scope lengthens the build | Fixed launch scope, vertical slices, no new modules without a change request |
| Scope drift while legacy remains live | Feature freeze on legacy; critical fixes only; changes go to the new stack |
| Legacy and new schemas diverge during the build | Migration script is re-run on a fresh snapshot every rehearsal; no live dual writes |
| Auth/permission changes break workflows | Permission matrix tested per role; seeded users for each role; E2E denials |
| Postgres schema redesign misses legacy behaviour | Port services with their tests; golden tests for billing and attendance |
| AI cost, latency, or unsafe output | Quotas, budget cap, cached briefings, whitelisted queries, no auto-send |
| Razorpay webhook abuse or replay | Signature verification, unique event ids, idempotent processing, amount validation |
| Timeline slips with no production value | Vertical slices deployed to staging; launch scope fixed before Phase 1 |
| Staff resistance to the new UI | Help/FAQ, same terminology, walkthrough before cutover |
| TypeScript 6 vs Nest decorator support | Pin the newest Nest-supported TS at scaffold; do not force the frontend's TS version |
| Package version churn | Pin exact versions; upgrade deliberately with tests |

## Calls made (builder may implement as written)

- Keep table and column names close to the legacy model; redesign types, not names.
- Opaque sessions over JWT; Argon2id rehash on login.
- REST + OpenAPI-generated frontend types, no shared workspace package.
- Postgres 17 + pgvector installed; vector search unused until a feature needs it.
- AI briefing is one completion over precomputed queries, not a model-driven tool loop.
- Renewal creates a new subscription linked by `previous_subscription_id`.
- Failed payments do not revoke access before `end_date`; over/unmatched payments go to staff review.
- Staff work lives in `staff_tasks` and appears on the Next dashboard.
- Legacy remains production until cutover; no dual-write.
- Every module exposed by the legacy app is in the launch scope; there is no archive list.
- Active status derives from subscriptions; `clients.status` is a cache, not the source.
- Tax-inclusive renewal totals; backdated starts allowed; receipt/invoice numbering continues from the
  highest existing suffix.
- Rollback is clean only before the first Postgres write; after that recovery is forward-fix.
- AI context excludes contact details and notes by default; notes require explicit consent.

## Open questions for the owner

1. **Who supplies the production SQLite snapshot?** The owner confirmed the snapshot is the source,
   but the checked-in file is synthetic. Who can provide the production database, its WAL, the uploads
   directory, and staff hashes, and when? This is the Phase 0 blocker.
2. Is a single VPS with Docker Compose confirmed, and does the owner control DNS and TLS? Razorpay is
   assumed because of INR, UPI, and GST.
3. Which AI provider and key will launch use, what monthly budget should the quota enforce, and has
   the owner approved sending member context under DPDP? Are notes excluded, as designed, or is
   explicit consent available to include them?
4. Can the legacy app be feature-frozen during the rebuild, and is the small maintenance-mode change
   approved? Critical fixes only.
5. What team size and target launch date should the phase plan be sized against?

Confirmed: real production data must be migrated, and the migration and cutover plan is mandatory.
Every module exposed by the legacy app is confirmed in scope.

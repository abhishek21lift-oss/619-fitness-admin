# Phase 5 — Production launch design

- Date: 2026-12-01
- Status: proposed
- Scope: make the rebuilt stack deployable on one VPS, rehearse it locally, and
  launch fresh data under the signed greenfield waiver.

## Intent

Phases 0–4c built the replacement stack: NestJS API, Next.js admin, Postgres,
Redis, BullMQ and Socket.io. The legacy Express/EJS/SQLite app is still the
default local entry point, and there is no production deployment. Phase 5 turns
the replacement into the system we can run: Docker images, a production compose
stack, TLS and websocket proxying, a bootstrap path for real (non-demo) data,
verified backups, a smoke test and a launch runbook.

The owner signed the greenfield waiver on 2026-11-11: there is no production
snapshot to migrate. This phase therefore does **not** repeat the data cutover
in the original design. If a production snapshot appears, stop and reopen
Phase 0 before continuing.

## Goals

- One-command production stack on a single VPS with Docker Compose and Caddy.
- HTTPS, secure cookies, and `/socket.io` websocket upgrade through the proxy.
- Production bootstrap: one branch and one owner account, no demo rows or
  default password.
- Nightly database and uploads backup with a restore drill that is run before
  launch.
- Local full-stack rehearsal of the same compose stack and Caddy configuration.
- A launch runbook with smoke checks, rollback, and 24-hour monitoring.
- Keep the legacy app in the repo and untouched until it is decommissioned.

## Non-goals

- Migrating historical data or enabling legacy maintenance mode. The greenfield
  waiver removes both; a future snapshot reopens Phase 0.
- Multiple API instances, a separate worker container, or the Socket.io Redis
  adapter. The 4c decision (one API process, workers in-process) stands for
  launch.
- Live Razorpay or AI providers without credentials. The stack supports both;
  a mock launch is allowed only when it is explicitly labeled and accepted.
- A CI/CD platform, container registry, blue/green deploys, or zero-downtime
  releases. A short restart window is acceptable for launch.
- An external observability stack. Compose logs, health checks, and disk alerts
  are the launch scope.
- Deleting `backend/`, legacy EJS views, or legacy assets. Decommission happens
  after launch and is a separate change.

## Anti-goals

- Launching with `admin123`, `admin@ydl.local`, demo products, demo orders, or
  demo SMS recharges.
- Exposing Postgres or Redis on a public interface.
- Running the API or web container as root, or baking secrets into images.
- Claiming a backup works without restoring it into a scratch database.
- Shipping with a broken websocket path or non-secure cookies.
- Describing the local rehearsal as deployed staging or a production cutover.

## Constraints

- Single VPS, owner-provided; Ubuntu 24.04 LTS assumed, Docker Engine with the
  Compose plugin, 2 vCPU / 4 GB RAM minimum, 40 GB disk.
- Owner controls DNS and can point a domain at the VPS; ports 80 and 443 are
  reachable.
- The repo has no git remote today. Deployment needs either a remote or an
  rsync/SSH path from the development machine.
- Node 24, Postgres 17 with pgvector, Redis 8, Caddy 2.
- One API process. BullMQ schedulers and workers stay inside it.
- Existing environment schema in `api/src/config/env.ts`; no new provider
  abstraction.
- No production data. Fresh branch and owner only.

## Approaches

### A. Single VPS with Docker Compose and Caddy (chosen)

Build multi-stage images for the API and web app, run Postgres, Redis, API, web
and Caddy on one host, and terminate TLS in Caddy. Rehearse the same stack
locally with Caddy's internal TLS before touching a server.

Why: it matches the approved architecture, keeps one deployable unit, and is
the cheapest path to a real launch. The owner supplies the VPS, domain, and
credentials; the repo supplies everything else.

### B. Hosted split (Vercel + managed Postgres/Redis + hosted API)

Rejected. Websockets, cookies, uploads, and CORS would need rework, and it
diverges from the approved single-VPS design. It also spreads configuration
across vendors without reducing launch work.

### C. Local rehearsal only, defer hosting

Rejected as the whole plan. It is useful as the first half of A, but on its own
it never produces a launch and leaves the owner with no deployment path.

## Design

### Repository additions

```
api/Dockerfile
frontend/Dockerfile
deploy/compose.prod.yml
deploy/Caddyfile
deploy/.env.prod.example
deploy/backup.sh
deploy/restore.sh
deploy/healthcheck.sh
deploy/deploy.sh
api/scripts/bootstrap-prod.ts
docs/runbooks/production-launch.md
```

The dev `docker-compose.yml` stays as-is. Production files live under `deploy/`
so a local `docker compose up` cannot accidentally start the public stack.

### Services

| Service | Image / build | Published | Purpose |
| --- | --- | --- | --- |
| `caddy` | `caddy:2-alpine` | 80, 443 | TLS, reverse proxy, access logs |
| `web` | `frontend/Dockerfile` | none | Next.js admin on 3001 |
| `api` | `api/Dockerfile` | none | NestJS API and in-process workers on 3002 |
| `migrate` | `api/Dockerfile` (`tools` target) | none | one-shot `prisma migrate deploy` |
| `bootstrap` | `api/Dockerfile` (`tools` target) | none | one-time production bootstrap |
| `postgres` | `pgvector/pgvector:pg17` | none | database |
| `redis` | `redis:8-alpine` | none | BullMQ and readiness |

- Only Caddy publishes ports. Postgres and Redis stay on the internal network.
- `api` depends on `postgres` and `redis` being healthy and on `migrate`
  completing successfully.
- Volumes: `pgdata`, `uploads`, `caddy_data`, `caddy_config`. Backups are written
  to a host directory, not a container volume.
- Restart policy `unless-stopped`; health checks on all long-running services.
- `redis` runs with `--appendonly yes`. Job loss is recoverable from the
  database and startup reconciliation, but AOF avoids surprises.

### Images

`api/Dockerfile` (multi-stage):

1. `node:24-bookworm-slim` builder: `npm ci`, `npx prisma generate`,
   `npm run build`.
2. Runtime: same base, non-root `node` user, production dependencies only,
   generated Prisma client and `dist/`, `UPLOAD_DIR=/data/uploads`.
3. Entrypoint runs `node dist/main.js`.
4. A third `tools` target keeps devDependencies (`prisma` CLI and `tsx`) plus
   the schema and scripts. The `migrate` and `bootstrap` services use this
   target; the runtime `api` image stays production-only.

`frontend/Dockerfile` (multi-stage):

1. `node:24-bookworm-slim` builder: `npm ci`, `npm run build` with
   `API_ORIGIN=http://api:3002` and `NEXT_PUBLIC_REALTIME_URL` empty.
2. Enable `output: "standalone"` in `next.config.ts` and copy
   `.next/standalone`, `.next/static`, and `public`.
3. Runtime: non-root user, `PORT=3001`, `API_ORIGIN=http://api:3002`.

### Caddy

```
{$DOMAIN} {
  encode zstd gzip

  handle /api/* {
    reverse_proxy api:3002
  }

  handle /socket.io/* {
    reverse_proxy api:3002
  }

  handle {
    reverse_proxy web:3001
  }

  header {
    X-Content-Type-Options nosniff
    X-Frame-Options SAMEORIGIN
    Referrer-Policy strict-origin-when-cross-origin
  }

  request_body {
    max_size 25MB
  }

  log {
    output stdout
    format json
  }
}
```

Caddy performs the websocket upgrade automatically. The browser uses the same
origin for API and Socket.io, so no CORS change is needed in production.
`REALTIME_ORIGIN` is set to the public HTTPS origin.

### API configuration

Production `.env` (mode 0600, never committed):

- `DATABASE_URL=postgresql://ydl:<strong-password>@postgres:5432/ydl?schema=public`
- `REDIS_URL=redis://redis:6379`
- `PORT=3002`
- `REALTIME_ORIGIN=https://<domain>`
- `UPLOAD_DIR=/data/uploads`
- `SESSION_COOKIE_SECURE=true`
- `OPENAPI_ENABLED=false`
- `RAZORPAY_PROVIDER=mock` until live keys are supplied; then `razorpay` with
  `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- `AI_PROVIDER=mock` until a provider key is supplied.
- `NODE_ENV=production`.

Add `app.set("trust proxy", 1)` in `api/src/app.setup.ts` so Express sees HTTPS
and client IPs correctly behind Caddy. The only other application change is the
GSTIN settings field described above.

### Production bootstrap and receipt settings

Add `api/scripts/bootstrap-prod.ts` and an `npm run bootstrap:prod` script.
It reads:

- `BOOTSTRAP_BRANCH_CODE`, `BOOTSTRAP_BRANCH_NAME`
- `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_NAME`, `BOOTSTRAP_OWNER_PASSWORD`
- `BOOTSTRAP_GSTIN` (blank when the branch is not GST-registered)
- `BOOTSTRAP_CGST_RATE`, `BOOTSTRAP_SGST_RATE` (default `0`)
- `BOOTSTRAP_RECEIPT_PREFIX`, `BOOTSTRAP_INVOICE_PREFIX` (default `RCPT` / `INV`)
- `BOOTSTRAP_SUPPORT_EMAIL`, `BOOTSTRAP_SUPPORT_PHONE`

Behaviour:

- Refuses to run without an owner password of at least 12 characters, or with
  the known demo password.
- Upserts the branch, owner user, user-branch link, baseline settings (taxes,
  prefixes, support contact), and `branch.settingsJson.gst_no`. It creates no
  products, orders, devices, recharges, clients, or demo users.
- Idempotent: rerunning leaves an existing owner password unchanged and
  refreshes the receipt settings from the environment.
- Run once after `migrate` and before the first sale.

Add `gstNo` to the branch profile schema, settings service, and Settings page,
persisting it to `branch.settingsJson.gst_no`. The receipt serializer already
reads that key, so this closes the current gap where the value can only be
written by the bootstrap.

Fresh numbering starts at `RCPT-000001` / `INV-000001`; client codes start at
`YDL-100000001`. Continuing a legacy book is out of scope under the greenfield
waiver. If the owner needs it, add explicit opening counters in a separate
change before the first sale.

The existing `prisma/seed.ts` remains the development/demo seed and is never
run in production.

### Backups, encryption, and alerts

The host needs `age` plus `rsync` or `rclone` for the chosen backup target.

`deploy/backup.sh`:

- `pg_dump -Fc` inside the Postgres container to
  `backups/ydl-YYYY-MM-DDTHHMMSS.dump`.
- `tar` the uploads volume to a matching archive.
- Write SHA-256 sums, apply a 14-day retention, and copy to `BACKUP_REMOTE`
  (rsync or rclone target) when configured.
- Encrypt the dump and uploads archive with `age` before they leave the host,
  using `BACKUP_AGE_RECIPIENT`. The private key is held by the owner offline,
  never on the server. If the owner declines encryption, the off-host target
  must be an encrypted disk and the exception is recorded in the launch
  evidence.
- Ping `BACKUP_PING_URL` (healthchecks.io-style) on success and post to
  `ALERT_WEBHOOK_URL` on failure. If neither is configured, the runbook
  requires a daily manual check and the evidence labels monitoring as
  best-effort.

`deploy/restore.sh`:

- Decrypt with `BACKUP_AGE_IDENTITY`, then restore a chosen dump into a scratch
  database, never over the live database.
- Extract uploads to a scratch directory.
- Run row-count checks and `prisma migrate status` through the `migrate`
  service.
- Print the exact commands for a real restore, which is a manual operation.

Run a restore drill before launch and record the result in the launch evidence.
Schedule the backup daily at 02:00 server time with a host cron entry. A small
`deploy/healthcheck.sh` cron posts a disk-usage warning to the same webhook when
the data volume passes 80%.

### Deploy and rollback

`deploy/deploy.sh` runs on the server:

1. Record the current commit and image tag.
2. `git pull` when a remote exists; otherwise rsync the working tree including
   `.git` from the development machine. The server always has the history
   needed to rebuild an older commit.
3. `docker compose -f deploy/compose.prod.yml build --pull`.
4. Tag the images with the short commit SHA (`ydl-api:<sha>`, `ydl-web:<sha>`)
   and write the tag to `releases/current`.
5. `docker compose ... up -d`.
6. Wait for `/api/v1/health/ready` through Caddy.
7. Run the production smoke.

Keep the current and previous image tags; never prune the last two. Rollback
sets `IMAGE_TAG=<previous>` and runs `up -d` without rebuilding. If the image
is missing, check out the previous commit from the server's history and build
it. Rollback is a code rollback only; there is no database reverse migration.

Run a rollback drill before the first real write: deploy a new tag, roll back,
smoke, then deploy the new tag again. Since launch starts from fresh data, a
failed launch can drop and recreate the database before the first real write;
after the first write, recovery is forward-fix.

### Launch runbook

`docs/runbooks/production-launch.md` covers:

1. Owner inputs: VPS access, domain and DNS, TLS email, backup target and
   `age` key, alert URLs, owner credentials, GSTIN/tax rates/prefixes, catalog
   data to create, and the payments/AI decision.
2. Provision: Docker, firewall (22/80/443 only), deploy user, checkout,
   `.env` with mode 0600.
3. Build and start Postgres/Redis, run `migrate`, run `bootstrap:prod`, start
   API/web/Caddy.
4. Rehearsal verification: the full flow (member create, sale, payment,
   receipt, check-in, class booking, upload/download, AI card, live websocket
   event) runs against the local rehearsal database, never production.
5. Production verification: HTTPS certificate, HTTP redirect, secure cookie,
   CSRF rejection, owner login, read-only dashboard/members/billing, a
   Socket.io connection that reaches `ready`, and health checks. No test
   member, payment, or receipt is created in production.
6. Owner setup: create the real plans, services, batches, and classes through
   the UI, then record the receipt/invoice prefixes and GSTIN.
7. Backups: take one, restore it into scratch, verify the checksum and the
   `age` key, and run the rollback drill before the first real write.
8. Launch: announce the window, monitor errors and disk for 24 hours.
9. Legacy: remains in the repo and is not deployed. Decommission after 14 days
   if nothing still depends on it.
10. Stop conditions: any failed smoke, broken websocket, insecure cookie,
    failed restore, or wrong receipt settings. If production data appears,
    stop and reopen Phase 0.

Payments and AI are independent launch gates. The stack can launch with mock
providers only when the owner explicitly accepts that label; real payments
require live Razorpay keys and a signed webhook test before launch, and live AI
requires a provider key. The runbook records which mode is live.

### Local rehearsal

Use the same `deploy/compose.prod.yml` and `deploy/Caddyfile` with:

- `DOMAIN=localhost` and `tls internal` in a rehearsal Caddyfile override.
- Self-signed certificate accepted by the test browser or `curl -k`.
- A disposable Postgres volume and a rehearsal `.env`.
- The full launch smoke plus a websocket check with two browser tabs.

The rehearsal is local evidence, not deployed staging.

## Acceptance criteria

- A clean checkout builds and starts the production compose stack; every
  service reports healthy.
- `https://<domain>/api/v1/health/ready` returns 200 through Caddy, and HTTP
  redirects to HTTPS.
- Login sets an `HttpOnly`, `SameSite=Lax`, `Secure` cookie; a write without
  the CSRF header is rejected.
- A Socket.io client connects over `wss://<domain>/socket.io` and reaches
  `ready`; event delivery is verified in the rehearsal.
- Postgres and Redis are unreachable from outside the host.
- Production contains one branch and one owner, with no demo rows and no
  default password.
- The branch GSTIN and receipt settings are present and match the owner's
  values before the first sale.
- The backup script produces an encrypted dump and uploads archive with
  checksums; the restore script decrypts and restores them into a scratch
  database and passes checks.
- The production smoke passes after a deploy and after a rollback.
- The launch runbook and evidence record the commit, timestamps, checks, and
  known limits.
- Legacy files are untouched and still present.

## Decisions from the builder check

- Receipt settings are bootstrap inputs, with a Settings-page GSTIN field;
  fresh numbering starts at 1.
- The full financial smoke runs only in rehearsal; the production smoke is
  read-only plus Socket.io readiness.
- A `tools` image target runs migrations and bootstrap; the runtime image stays
  production-only.
- Backups are `age`-encrypted by default; the owner holds the private key.
- Backup alerts use a healthchecks ping and a failure webhook; without them the
  runbook requires a daily manual check.
- Rollback uses retained image tags and rsync'd git history; a rollback drill
  runs before the first real write.
- Payments and AI are separate launch gates; a mock launch must be explicitly
  labeled as such.

## Owner inputs required before launch

- VPS host, SSH access, and a deploy user.
- Domain name and DNS control; TLS contact email.
- Off-host backup target (rsync/rclone) and an `age` public key, or an explicit
  encrypted-disk exception with the key custody recorded.
- `BACKUP_PING_URL` and `ALERT_WEBHOOK_URL`, or explicit acceptance of a daily
  manual backup check.
- Owner email, name, and a strong initial password (delivered out of band).
- Branch code, name, address, phone, email, GSTIN, CGST/SGST rates,
  receipt/invoice prefixes, and support contacts. If legacy numbering must
  continue, the opening numbers are a separate change.
- The real plans, services, batches, and classes to create after login.
- Razorpay live keys and webhook secret, or explicit acceptance of mock
  payments for launch.
- AI provider key, or explicit acceptance of mock AI for launch.
- Git remote or permission to deploy by rsync/SSH.

## Risks

| Risk | Mitigation |
| --- | --- |
| No server or domain yet | Build and rehearse locally; deployment waits on owner inputs |
| Live keys absent | Mock providers are explicitly labeled; real payments/AI are separate launch gates |
| Wrong GSTIN, tax rate, or receipt prefix | Bootstrap inputs plus a pre-sale checklist and Settings-page correction |
| Websocket broken by proxy | Caddy route plus two-tab rehearsal and a wss connection check |
| Backup never restored | Restore drill is a launch gate; encrypted backups require the owner key |
| Backup key lost | Owner holds the `age` private key offline; record the custody path |
| Silent backup failure | Healthchecks ping and failure webhook, or a documented daily manual check |
| No remote means no rollback | Rsync includes `.git`; retain the previous image tag; rollback drill |
| Test financial rows in production | Financial smoke runs only in rehearsal; production smoke is read-only |
| Secrets leak | `.env` 0600, not committed, no secrets in images |
| Next standalone env baked wrong | Build and test the image locally before deploy |
| Single instance restart | Short maintenance window accepted; scale path documented |
| Legacy still in repo | Not deployed; decommission after 14 days and a separate change |
| Production data appears late | Stop; reopen Phase 0 and rehearse the import |

## What is left to the builder

- Exact base image tags and OS packages.
- Whether the web health check uses `/login` or a new `/health` route.
- The precise cron wrapper and off-host copy command for the chosen backup
  target.
- The production smoke script's credential source (environment variables, not
  hard-coded demo credentials).
- The rehearsal Caddy override and certificate handling.
- Any host hardening beyond the firewall and non-root containers.

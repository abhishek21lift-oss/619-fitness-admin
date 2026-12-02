# Production launch runbook

Single-VPS launch of the rebuilt stack: Docker Compose, Caddy, Postgres, Redis, one API
process with in-process workers. The legacy app stays untouched and read-only until the
14-day decommission.

Nothing in this runbook has been executed against a real VPS yet. The local rehearsal
evidence is in `docs/superpowers/plans/2026-12-01-phase-5-evidence.md`.

## 1. Owner inputs

Collect these before touching the VPS:

- VPS host, SSH user/key, and a deploy user with sudo.
- Domain and a DNS `A` record pointing at the VPS; TLS email for Let's Encrypt.
- Off-host backup target (rsync/SSH) and an `age` keypair. The private key must not live
  on the VPS.
- Alert webhook URL (Slack/Discord/healthchecks) and an optional backup ping URL.
- Owner email, name, and a password of at least 12 characters. Never reuse `admin123`.
- Branch code/name, GSTIN (or blank), CGST/SGST rates, receipt/invoice prefixes, support
  email/phone.
- Payments and AI decision: real Razorpay/AI keys or explicit acceptance of `mock`.
- Git remote, or the rsync source path used to copy this tree to the VPS.

Do not start the first production write until every item is present.

## 2. Provision the VPS

Ubuntu 24.04, Docker Engine with the Compose plugin, `age`, `rsync`, `curl`, `jq`, and
`git` when deploying from a remote. Create a non-root deploy user and add it to the
`docker` group (log out and back in to apply), then:

```bash
sudo usermod -aG docker "$USER"
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Copy the tree to `/srv/ydl` (git clone if a remote exists, otherwise rsync including
`.git` so rollback tags and history exist on the host). Create the environment file:

```bash
cd /srv/ydl/deploy
cp .env.prod.example .env
chmod 600 .env
```

Set at least:

- `DOMAIN`, `TLS_EMAIL`, `PUBLIC_URL=https://<domain>`, `REALTIME_ORIGIN=https://<domain>`
- `POSTGRES_PASSWORD` (strong), matching `DATABASE_URL`
- `SMOKE_EMAIL`, `SMOKE_PASSWORD` (the owner login used by the smoke)
- `BOOTSTRAP_*` values, including a strong `BOOTSTRAP_OWNER_PASSWORD`
- `SESSION_COOKIE_SECURE=true`, `NODE_ENV=production`, `OPENAPI_ENABLED=false`
- `RAZORPAY_PROVIDER`/`AI_PROVIDER`: `mock` until real keys are supplied

Record whether payments and AI are `mock` or live in the launch notes.

Keep `deploy/.env` out of git and out of backups.

## 3. First start

```bash
cd /srv/ydl/deploy
docker compose -f compose.prod.yml --env-file .env build
docker compose -f compose.prod.yml --env-file .env up -d postgres redis
docker compose -f compose.prod.yml --env-file .env run --rm migrate
docker compose -f compose.prod.yml --env-file .env run --rm bootstrap
docker compose -f compose.prod.yml --env-file .env up -d api web caddy
docker compose -f compose.prod.yml --env-file .env ps
```

Expected: Postgres and Redis healthy, `migrate` and `bootstrap` exit 0, `api` and `web`
healthy, Caddy running on 80/443. Postgres and Redis publish no host ports.

Bootstrap creates exactly one branch and one owner. It does not create demo rows.

## 4. Local rehearsal

Run the same stack on a workstation before the first deploy:

```bash
cd deploy
cp .env.rehearsal.example .env
docker compose -f compose.prod.yml --env-file .env build
docker compose -f compose.prod.yml --env-file .env up -d postgres redis
docker compose -f compose.prod.yml --env-file .env run --rm migrate
docker compose -f compose.prod.yml --env-file .env run --rm bootstrap
docker compose -f compose.prod.yml --env-file .env up -d api web caddy
BASE_URL=https://localhost:8443 CURL_OPTS=--insecure \
  SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 ./smoke.sh
cd ../api
NODE_TLS_REJECT_UNAUTHORIZED=0 BASE_URL=https://localhost:8443 \
  SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 node scripts/ws-check.mjs
```

Then run the rehearsal flow: create a plan and member, sell and pay with GST, open the
receipt, check in, book a class, upload and download a file, open the AI card, and run the
two-tab check: dashboard open in two tabs, check in a member in tab one, confirm tab two
refetches and changes. This is rehearsal-only; never run the write flow against production.

## 5. Production checks

```bash
cd /srv/ydl/deploy
BASE_URL=https://<domain> SMOKE_EMAIL=<owner> SMOKE_PASSWORD=<password> ./smoke.sh
docker compose -f compose.prod.yml --env-file .env run --rm \
  -e BASE_URL=https://<domain> -e SMOKE_EMAIL=<owner> -e SMOKE_PASSWORD=<password> \
  --entrypoint node bootstrap scripts/ws-check.mjs
```

The smoke is read-only: health, CSRF, login, owner role, dashboard, members, dues. Then
check manually:

- `http://<domain>` redirects to `https://`.
- The login response sets `ydl_session` with `HttpOnly; Secure; SameSite=Lax`.
- A write without the CSRF header returns 403.
- The dashboard, members, and billing pages load for the owner.
- `/api/v1/health/ready` returns 200.

## 6. Owner setup

After the checks pass, the owner enters real plans, services, trainers, batches, classes,
and opening data through the UI. Set the GSTIN in Settings → Branch, and the CGST/SGST
rates and receipt/invoice prefixes in Settings → Billing, before the first sale. Confirm
the first receipt number is `RCPT-000001` and the first invoice is `INV-000001`.

## 7. Backups

Install `age` on the host (`sudo apt-get install age`, or the release binary from
github.com/FiloSottile/age). Generate the keypair on a trusted machine, never on the VPS,
and keep the private key off-host:

```bash
age-keygen -o ydl-age-key.txt
```

Copy the private key to the VPS temporarily (`/tmp/ydl-age-key.txt`) only for a restore
drill; run the drill, then remove it and clear shell history.

Create the backup directory and env file as the deploy user:

```bash
sudo install -d -o "$USER" -g "$USER" /var/backups/ydl
sudo install -d -m 700 -o "$USER" -g "$USER" /etc/ydl
sudo install -m 600 -o "$USER" -g "$USER" /dev/null /etc/ydl/backup.env
```

Put the public key and backup settings in `/etc/ydl/backup.env` (0600):

```bash
BACKUP_DIR=/var/backups/ydl
BACKUP_AGE_RECIPIENT=age1...
BACKUP_REMOTE=deploy@backup-host:/srv/ydl-backups
ALERT_WEBHOOK_URL=https://...
BACKUP_PING_URL=https://...
COMPOSE_FILE=compose.prod.yml
ENV_FILE=.env
```

Cron (the logs stay in the deploy directory, which the deploy user owns):

```cron
17 2 * * * cd /srv/ydl/deploy && set -a && . /etc/ydl/backup.env && set +a && ./backup.sh >> /srv/ydl/deploy/backup.log 2>&1
*/15 * * * * cd /srv/ydl/deploy && set -a && . /etc/ydl/backup.env && set +a && ./healthcheck.sh >> /srv/ydl/deploy/health.log 2>&1
```

The script dumps Postgres, archives uploads, encrypts both with `age`, checksums the
encrypted files, deletes plaintext, prunes local files older than 14 days, syncs to the
remote, and pings the healthcheck URL. A failure posts to the alert webhook. If neither
`ALERT_WEBHOOK_URL` nor `BACKUP_PING_URL` is set, check the backup log and the remote copy
daily; monitoring is best-effort until the owner supplies them.

Restore drill (never into the live database):

```bash
cd /srv/ydl/deploy
set -a && . /etc/ydl/backup.env && set +a
BACKUP_AGE_IDENTITY=/tmp/ydl-age-key.txt \
  ./restore.sh /var/backups/ydl/ydl-<stamp>.dump.age ydl_restore_check \
  /var/backups/ydl/uploads-<stamp>.tar.age
```

Expected: `restore ok: ydl_restore_check`, `Database schema is up to date!`, and
client/payment counts matching the source. Before the first production write the source
has no clients or payments, so zeros are expected; later drills must match. Remove the
temporary private key afterwards.

For a real recovery, copy the verified uploads into the running API container after the
database swap:

```bash
docker compose -f compose.prod.yml --env-file .env cp \
  /tmp/ydl-uploads-restore/uploads/. api:/data/uploads/
docker compose -f compose.prod.yml --env-file .env exec -u root api \
  chown -R node:node /data/uploads
```

For a real recovery, restore into a scratch database, verify counts, then swap
`POSTGRES_DB`/`DATABASE_URL` to the verified database with the owner's approval, and
recreate the API: `docker compose -f compose.prod.yml --env-file .env up -d api web caddy`.
Do not restore over the live database while the API is writing.

## 8. Deploy and rollback

First deploy, then a rollback drill, then the first real write:

```bash
cd /srv/ydl/deploy
IMAGE_TAG=launch-1 ./deploy.sh   # first deploy; records releases/current
IMAGE_TAG=launch-2 ./deploy.sh   # new tag; records releases/previous
./rollback.sh                    # back to launch-1
IMAGE_TAG=launch-2 ./deploy.sh   # forward again
```

A fresh host has no `releases/previous`, so the drill needs two tags. `deploy.sh` builds
tagged images, records `releases/current` and `releases/previous`, waits for readiness, and
runs the smoke. `rollback.sh` switches to the previous tag and runs the same smoke.
Migrations are additive only; if a release contains a destructive migration, stop and
restore a backup instead of rolling back the image. If the previous image was removed,
check out the previous commit, rebuild its tag, then run `./rollback.sh <tag>`.

With no git remote, rsync the tree including `.git` first, then run
`SKIP_SYNC=1 IMAGE_TAG=launch-1 ./deploy.sh`.

## 9. Launch and 24-hour monitoring

Launch when the checks, backup drill, and rollback drill pass. For the first 24 hours:

- Watch `/api/v1/health/ready` from an external monitor every 5 minutes.
- Check `docker compose ps`, `docker compose logs --tail=200 api`, and Caddy logs.
- Confirm the nightly backup and its remote copy.
- Watch disk (`healthcheck.sh`), memory, and API error logs.
- Keep the previous image tag and backup until the owner signs off.

## 10. Legacy decommission

After 14 read-only days and owner sign-off: take a final legacy backup, stop the legacy
app, remove its DNS/cron entries, and archive its data. Decommission in a separate
change. Do not delete the legacy database during the launch window.

## Stop conditions

Stop and roll back if any of these is true:

- `smoke.sh` or `ws-check.mjs` fails.
- `/health/ready` is not 200 after 2 minutes.
- The session cookie is not `Secure`/`HttpOnly`/`SameSite=Lax`, or CSRF-less writes are
  not 403.
- The backup or restore drill fails, or the off-host copy is missing.
- Disk is at or above 80%.
- A migration is destructive or a rollback would lose data.
- Owner credentials, GSTIN, or catalog data are missing.

If a stop condition needs a code change beyond rolling back an image, stop the launch and
reopen the Phase 0 design instead of hotfixing production.

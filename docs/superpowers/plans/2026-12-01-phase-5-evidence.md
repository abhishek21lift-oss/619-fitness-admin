# Phase 5 rehearsal evidence

Date: 2026-12-02 (local workstation)
Branch: `phase-5-production-launch`
Commit under test: `03edc3e` (rehearsal), `fc83270` (local UI pass), `a51e7b7` (sidebar accordion)
Host: Linux workstation, not the production VPS

## Tooling

- Docker 29.10.1 (build c48360f)
- Docker Compose v5.8.1
- Caddy 2.11.9 (`caddy:2-alpine`)
- Node 24, npm 11
- Postgres 17 (`pgvector/pgvector:pg17`), Redis 8 (`redis:8-alpine`)
- age 1.1.1 (downloaded to `/tmp/opencode/phase5`, not committed)

## Build and configuration

- `api/Dockerfile` built `runtime` and `tools` targets; `frontend/Dockerfile` built the
  Next standalone image.
- Sizes: `ydl-api:test` 635 MB, `ydl-web:test` 398 MB, `ydl-api-tools:test` 1.57 GB.
- Runtime image starts `node dist/main.js`; tools image has `prisma` and `tsx`.
- `docker compose -f compose.prod.yml --env-file .env config` passed with both the
  production and rehearsal env files.
- `caddy validate` printed `Valid configuration` for both Caddyfiles.
- `shellcheck` passed for `smoke.sh`, `backup.sh`, `restore.sh`, `healthcheck.sh`,
  `deploy.sh`, and `rollback.sh`.

Defects found and fixed during rehearsal:

1. Prisma's generated client imports its own `.ts` files. `nest build` left those
   specifiers in `dist`, so `node dist/main.js` failed with `ERR_MODULE_NOT_FOUND`.
   `rewriteRelativeImportExtensions: true` now rewrites them to `.js` on emit.
2. Docker's npm enforced a Nest CLI dev peer conflict that local npm ignored.
   `npm ci` in the images uses `--legacy-peer-deps`; the tools image also installs
   OpenSSL for Prisma's schema engine.
3. A later `bootstrap:prod` run with an empty `BOOTSTRAP_GSTIN` deleted a GSTIN the owner
   had set in Settings. The bootstrap now leaves the GSTIN untouched when the env omits
   it; clearing it remains a Settings action.
4. `smoke.sh` originally needed Node on the host for JSON parsing. It now uses `jq`,
   which is already a provisioning requirement.

Post-review fixes (same day, commit `03edc3e`):

- `backup.sh` sets `umask 077`; plaintext dumps are 0600 even if encryption fails.
- `restore.sh` runs `prisma migrate status` against the restored scratch database.
- `compose.prod.yml` health-checks Caddy through its admin endpoint.
- The production env example leaves `BOOTSTRAP_OWNER_PASSWORD` empty so bootstrap fails
  loudly until a real password is set.
- The runbook now covers the docker group, backup directory/env ownership, cron log
  paths, the two-tag rollback drill, and the correct settings pages.

## Rehearsal stack

`deploy/compose.prod.yml` with `.env.rehearsal.example` (domain `localhost`, internal
TLS, ports 8080/8443, database `ydl_rehearsal`).

- Postgres, Redis, API, web: healthy. Caddy running and healthy (admin-endpoint
  healthcheck). No Postgres/Redis host ports.
- `migrate` and `bootstrap` exited 0. Bootstrap created branch 1 and owner 1 only.
- `smoke.sh`: `smoke ok`.
- `ws-check.mjs`: `socket ok` (namespace `/realtime`).
- Login response cookie:
  `ydl_session=...; HttpOnly; Secure; SameSite=Lax` (value omitted).
- POST `/api/v1/members` without a CSRF header: `403`.
- Two-tab check with system Chrome and `playwright-core` (the MCP browser rejected the
  rehearsal's internal CA): tab 2 refetched `/dashboard` (200) and its text changed after
  a check-in from tab 1. Screenshot in `/tmp/opencode/pw/tab2-after-checkin.png`
  (not committed).
- Financial flow via API: plan + member + sale of 200000 paise; subscription `active`;
  payment `236000` paise (18% GST); `/billing/dues` one row; `/payments` one row;
  dashboard check-in series `[{date, count: 1}]`; realtime event `attendance.checkin`.
- `/ai/today` returned zero counts and an empty task list because the rehearsal data had
  no expiring/overdue reminders. The card renders; no draft was produced.

## Backups and restore

- Backup: `ydl-2026-12-02T023033.dump.age` (242 KB) and
  `uploads-2026-12-02T023033.tar.age` (11 KB), encrypted with a throwaway age key.
- `sha256sum -c` passed for both files:
  - `576e2bfca78ba9826556dfb4a5086307dbcc78c2b441b6a7f764af79fd6a3c4f`
  - `3caa75b321e4688d8f51e80e505fa1fde70971f9a759bbe47d0f881d8490ac81`
- Restore into `ydl_restore_check`: `restore ok`, 3 clients and 2 payments.
- Restore into the live `ydl_rehearsal` database: refused as designed.
- Re-ran the drill after the post-review fixes (`ydl-2026-12-02T041826.dump.age`):
  encrypted files 0600, `Database schema is up to date!`, `restore ok: ydl_restore_check`,
  3 clients and 2 payments.
- `healthcheck.sh`: passes at `DISK_THRESHOLD=99`, exits 1 at `DISK_THRESHOLD=1`.
  The workstation disk is 86% full, so the default 80% threshold correctly alerts.

## Deploy and rollback

- `SKIP_SYNC=1 IMAGE_TAG=rehearsal-a ./deploy.sh`: `smoke ok`, `deploy ok`.
- `SKIP_SYNC=1 IMAGE_TAG=rehearsal-b ./deploy.sh`: `smoke ok`, `deploy ok`.
- `./rollback.sh rehearsal-a`: `smoke ok`, `rollback ok`.
- After hardening the current-tag handling: `rehearsal-c` deployed, rollback to
  `rehearsal-b`, `smoke ok`, and `releases/current` ended as `rehearsal-b`.
- `releases/current` and `releases/previous` are written; all image tags remain on the
  host.

## Final gates

- API: `npm test` — 56 files, 448 tests passed.
- API: `npm run build`, `npm run lint`, `npm run check:schema` — passed.
- Frontend: `npm run typecheck`, `npm run lint`, `npm run build` — passed.
- Deploy scripts: `bash -n`, `shellcheck`, and `docker compose config` passed after the
  post-review fixes.

The first merge-gate suite run failed when the Docker daemon restarted and stopped the
local test Postgres/Redis mid-run; there were Prisma connection errors and no assertion
failures. The clean re-run above passed all 56 files and 448 tests.

## Local UI pass (final tree, 2026-12-02)

After the rehearsal, the final tree (`fc83270`) was rebuilt and run as the full local stack
at `https://localhost:8443` with the rehearsal env. System Chrome via `playwright-core`
walked login, dashboard, members, memberships, billing, dues, attendance, classes,
settings/branch, and settings/billing. Every page returned 200; the pass ended with no
console errors, no failed requests, and no hydration errors.

The sidebar was then changed to groupwise accordion navigation at `a51e7b7` to match the
legacy app's menu pattern. The final browser check confirmed all 22 group headers fit in
the viewport, the 15 multi-item groups start collapsed and open one at a time, the 7
single-item groups are direct links, the active section header is highlighted, and there
were no console or page errors.

Defects found and fixed in this pass:

1. The login page still advertised `admin@ydl.local / admin123`. The demo hint is gone and
   the email placeholder is neutral.
2. The sidebar linked to `/ai`, which fell through to the placeholder. The dead link is
   removed; the AI card remains on the dashboard.
3. `/attendance` hydrated with a text mismatch because the container formatted timestamps
   in UTC while the browser used IST. `format.ts` now pins date and time display to
   `Asia/Kolkata` (the business timezone already used by `todayISO`).
4. The browser requested `/favicon.ico`, which did not exist. The root metadata now points
   at the existing `/favicon.svg`.

The pass also confirmed the bootstrap-preserved GSTIN `27AAPFU0939F1ZV` in
Settings > Branch. It was read-only; no member, payment, or receipt was written in this
pass, and the write flow remains covered by the API rehearsal above.

## Known limits

- No production VPS, domain, DNS, TLS certificate, or off-host backup target yet.
- No alert webhook or backup ping URL was configured, so backup monitoring is
  best-effort until the owner supplies them.
- Payments and AI ran with `RAZORPAY_PROVIDER=mock` and `AI_PROVIDER=mock`. No live
  Razorpay or AI keys were exercised.
- One API instance with in-process workers. No separate worker container and no
  Socket.io Redis adapter, by design for launch.
- The financial flow was exercised through the API, not clicked through every UI form.
  The two-tab realtime refresh was exercised in the browser, and the final local UI pass
  was read-only.
- Displayed dates and times are pinned to `Asia/Kolkata`, matching reports. The branch
  timezone setting currently drives scheduled jobs, not UI or report formatting.
- GSTIN `27AAPFU0939F1ZV`, 9% CGST, 9% SGST, and `RCPT`/`INV` prefixes are rehearsal
  values. Production values come from bootstrap and Settings.
- The legacy app was not touched, migrated, or stopped.
- No production data migration was performed under the signed greenfield waiver.

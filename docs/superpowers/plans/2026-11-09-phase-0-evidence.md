# Phase 0 exit evidence

- Date: 2026-11-09
- Branch: `phase-0-foundation`
- Last code commit before this evidence: `00c2b7d`
- Environment: isolated worktree, Node 24.22.2, Postgres 17 + pgvector, Redis 8, Next.js 16.4.5
- Host ports: Postgres `55432`, Redis `56379`, API `3002`, frontend verified on `3101` (3001 was occupied by another process)

## Automated checks

| Command | Result |
| --- | --- |
| `npm test` (legacy) | 23/23 pass, includes maintenance mode and WAL-safe backup |
| `npm --prefix api run db:generate` | Prisma client generated |
| `npm --prefix api run check:schema` | `64 legacy tables checked` |
| `npm --prefix api test` | 28/28 pass across 8 files |
| `npm --prefix api run lint` | clean |
| `npm --prefix api run build` | clean |
| `npm --prefix frontend run typecheck` | clean |
| `npm --prefix frontend run lint` | clean |
| `npm --prefix frontend run build` | clean |
| `npm --prefix api run db:deploy` | no pending migrations |
| `npm --prefix api run db:seed` | idempotent, `Seed complete.` |
| `BASE=http://localhost:3002 api/scripts/smoke.sh` | `smoke ok` |

The plan's verification block hardcodes `localhost:5432` for `db:deploy` and `db:seed`. Port 5432 on this host belongs to another project, so the `.env` values (`localhost:55432`) were used instead. This is the ledgered port ruling from Task 2.

## Schema and migration

- Initial migration `20261108192331_init` applied.
- Postgres `public` schema contains 70 tables (64 legacy + 6 new models).
- Partial unique index `idx_attendance_open` exists on `attendance(client_id) WHERE checkout_at IS NULL`.
- Schema checker reports no missing tables or columns.

## Auth

Seven auth tests pass against real Postgres and Redis:

1. Anonymous `/auth/me` creates a session and returns a CSRF token.
2. Login without CSRF returns `403 CSRF_INVALID`.
3. Wrong credentials return `401 INVALID_CREDENTIALS`.
4. Login returns the exact `PublicUser` DTO and a live session cookie.
5. Logout destroys the session.
6. The eleventh failed login for the same IP + email returns `429 TOO_MANY_ATTEMPTS`.
7. A successful scrypt login rewrites the stored hash to `$argon2id$`.

Permission tests also pass: owner/manager/front-desk/trainer denials, `members:assigned` for trainer, and `BRANCH_FORBIDDEN` for a branch outside the user's links.

## Backup and restore

Run against a freshly generated synthetic fixture because the production snapshot has not been supplied:

```
{ integrity: 'ok', clients: 70 }
source clients=70 payments=60 subscriptions=60
backup clients=70 payments=60 subscriptions=60
```

The backup target was self-contained and the source file was not modified. `PRAGMA integrity_check` returned `ok`.

## Frontend shell

- Default API origin is `http://localhost:3002` in `api-server.ts` and `next.config.ts`.
- Grouped navigation covers all 22 module groups from the spec.
- Live check: anonymous `/auth/me` → login `200` as owner → `/enquiries` renders the Phase 2 placeholder, `/members/birthdays` renders the Phase 1 placeholder, `/nope` returns `404`.
- `/members/birthdays` needed its own page because `members/[id]` shadows the root catch-all for that path.

## Migration rehearsals

**Blocked.** The production SQLite snapshot, WAL, uploads, and staff hashes have not been received, and Task 9 (the importer and report writer) is intentionally paused until they arrive. Therefore:

- No production row counts or financial totals exist yet.
- No two-run comparison has been performed.
- The Task 8 extractor was exercised on the synthetic fixture only: 64 tables, 70 clients, 60 payments.
- The Phase 0 plan expected 62 synthetic payments; the deterministic fixture generates 60. The test asserts 60. This is recorded as a stale plan expectation, not a data loss.

## Staging login

**Blocked.** Deployment and DNS access have not been supplied, so login against a staging Postgres instance has not been run.

## Open data issues

- The plan's synthetic payment count (62) does not match the current deterministic seed (60).
- Legacy `clients.status` is a stale cache. The real importer will derive status from subscriptions as of the snapshot date and record every change for review.
- Historical receipt and invoice duplicates can only be enumerated once the production snapshot is imported; the report must list them for staff review rather than renumber automatically.
- Legacy uploads live under `frontend/public/uploads`; the migration report must list every missing file before cutover.

## Phase 0 status

Every check that can run without production data passes. Phase 0 is **not complete**:

- Production snapshot, WAL, uploads, and staff hashes are outstanding.
- Task 9 import rehearsals (two identical runs) are outstanding.
- Staging login against Postgres is outstanding.

Do not start Phase 1 screens until these exit items are closed.

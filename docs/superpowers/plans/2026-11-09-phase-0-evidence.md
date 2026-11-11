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
| `npm --prefix api test` | 30/30 pass across 9 files |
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

Run against the local legacy database at `/home/oem/Desktop/ydl/backend/data/ydl.sqlite`:

```
{ integrity: 'ok', clients: 70 }
source clients=70 payments=62 subscriptions=62
backup clients=70 payments=62 subscriptions=62
```

The WAL-safe `VACUUM INTO` backup is `/tmp/opencode/phase0-rehearsal/ydl-2026-11-08.sqlite` with SHA-256 `32b96e9dcf0d3888843c4723648e84f762df107384888ed2408204cd4ec24d99`. The backup is self-contained, `PRAGMA integrity_check` returned `ok`, and the source file was not modified.

The snapshot is the local legacy database. Its provenance as the production snapshot is not confirmed, and it holds 70 clients while `inspection/DOCUMENTATION.md` describes 1,130. Staff must confirm which dataset is current before cutover.

## Frontend shell

- Default API origin is `http://localhost:3002` in `api-server.ts` and `next.config.ts`.
- Grouped navigation covers all 22 module groups from the spec.
- Live check: anonymous `/auth/me` → login `200` as owner → `/enquiries` renders the Phase 2 placeholder, `/members/birthdays` renders the Phase 1 placeholder, `/nope` returns `404`.
- `/members/birthdays` needed its own page because `members/[id]` shadows the root catch-all for that path.

## Migration rehearsals

Task 9 is implemented in `api/scripts/import-postgres.ts`, `api/scripts/migration-report.ts`, and `api/test/migration.e2e-spec.ts`. Two fresh databases were migrated and imported from the same snapshot with `--as-of 2026-11-08`:

| Check | Run A | Run B |
| --- | --- | --- |
| Database | `ydl_rehearsal_a` | `ydl_rehearsal_b` |
| Tables imported | 63 | 63 |
| `sessions` skipped | 81 source rows, 0 imported | 81 source rows, 0 imported |
| Clients | 70 | 70 |
| Subscriptions | 62 | 62 |
| Payments | 62 | 62 |
| Attendance | 668 | 668 |
| Payments total | 39,360,000 paise | 39,360,000 paise |
| Subscriptions total | 39,360,000 paise | 39,360,000 paise |
| Balances total | 3,101,162 paise | 3,101,162 paise |
| Duplicate receipts / invoices | none | none |
| Client status changes | 28 | 28 |
| Files copied / missing | 0 / 0 | 0 / 0 |
| Receipt numbering | `RCPT-000062` → `RCPT-000063` | same |
| Invoice numbering | `INV-000062` → `INV-000063` | same |
| Errors | none | none |

- The source totals were computed independently from the same snapshot and match the imported Postgres totals exactly.
- The comparison script in `docs/runbooks/migration-rehearsal.md` reported `rehearsals match`.
- All 136 FK constraints were dropped for the import and restored before commit; the transaction would have rolled back on any violation.
- The report maps all four staff permission rows. Unknown legacy keys (`batches`, `workouts`, `diets`) are preserved in the report and left unmapped; the trainer role defaults already cover the new trainer-content permissions.
- Generated reports and uploads are under `/tmp/opencode/phase0-rehearsal/`; they are not committed.
- The uploads directory contains no referenced files, so file copying is exercised by the automated test, not by this snapshot.

The automated migration test also passes: 2/2, including explicit-id preservation, sequence reset for new clients, upload copying, and missing-file reporting.

## Login against Postgres

Login against the imported Postgres data passed: API on port 3003 pointing at `ydl_rehearsal_a`, anonymous `/auth/me` issued a CSRF token, and `admin@ydl.local` / `admin123` returned `200` as owner. The scrypt hash was upgraded to Argon2id on login, proving the imported staff hashes work.

This is a local Postgres login. Login against a deployed staging instance was not performed; it is deferred and waived for the greenfield launch. Do not describe the local run as staging.

## Open data issues

- The candidate snapshot's provenance is unconfirmed: 70 clients locally versus the 1,130 described in `inspection/DOCUMENTATION.md`.
- Legacy `clients.status` is a stale cache. The importer changed 28 clients to `inactive` as of the snapshot date because they had no current active subscription; every change is in the report for staff review.
- Historical receipt and invoice duplicates are none in this snapshot, but the report must still be reviewed on the confirmed production copy rather than renumbering automatically.
- Legacy uploads contain no referenced files in this snapshot. A production uploads directory must be supplied to exercise file migration on real files.
- Deployed staging login, production snapshot sign-off, and staff sign-off of the permission mappings were external exit items. On 2026-11-11 the owner approved the mapping logic and signed the greenfield waiver; the production snapshot and deployed staging items are waived/deferred, not passed.

## Phase 0 status

**Final status 2026-11-11: closed for greenfield launch under the owner waiver.** No production data was migrated; deployed staging was deferred. See `docs/runbooks/phase-0-signoff.md`.

Implementation is complete: Tasks 1–11 are done, including the importer, report writer, and the two-run rehearsal. All automated checks pass.

Before the waiver, the production cutover was gated on:

- The local snapshot being confirmed as the production snapshot, or a fresher production copy replacing it.
- Login against deployed staging Postgres passing.
- Staff signing off the permission mappings and the 28 client status changes.

Those production items were waived, not passed. Phase 1–3 screens may now be exposed to staff for a fresh-data launch.

## Blocker review 2026-11-11

- Rehearsed the available snapshot again against two fresh Postgres databases: both imports matched, 64 tables checked, 63 imported, 28 status changes, 4 permission mappings, no errors.
- The available file is the synthetic 70-member seed (`README.md`), not production data. Its SHA-256 is `a7cc32874a83872bf2f7a0140432edfae757bf0fd3003922f8ad592b1e78f48d`.
- The migration report now includes client code/name in status changes and email/role in permission mappings, so staff can review it without a database lookup.
- Sign-off sheet and exact remaining inputs: `docs/runbooks/phase-0-signoff.md`.
- Owner decisions on 2026-11-11: no production snapshot is available; deployed staging is deferred; the permission mapping and subscription-derived status logic is approved as-is.
- Final closure 2026-11-11: the owner signed the greenfield waiver. **Phase 0 is closed for a greenfield launch.** No production data was migrated and deployed staging was not performed; both are explicitly waived/deferred, not passed. Phase 1–3 screens may be exposed to staff for a fresh-data launch.
- A future production cutover reopens Phase 0: take a fresh snapshot, run the two rehearsals, repeat row-level mapping/status sign-off, and run the deployed staging checklist.

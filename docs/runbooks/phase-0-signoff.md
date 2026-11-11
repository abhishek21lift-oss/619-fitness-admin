# Phase 0 blocker sign-off

- Date: 2026-11-11
- Purpose: close the remaining Phase 0 external gates before Phase 1–3 screens are exposed.
- Current state: the mapping and status-derivation logic is approved; the production snapshot and deployed staging gates remain open.

## Owner decisions 2026-11-11

- Permission mappings and subscription-derived status logic: **approved as-is**. Production row-level sign-off still needs a production snapshot; the current 28 rows are synthetic.
- Production snapshot: **not available**. There is no production SQLite file, WAL, uploads directory, or snapshot date on this machine. Phase 0 cannot claim a production cutover.
- Deployed staging login: **deferred**. No staging URL, DNS, or TLS access is available. This gate stays open; a local Docker run is not deployed staging.

Consequences:

- Phase 0 remains open for production cutover.
- Phase 1–3 screens must not be exposed to staff.
- To close without production data, the owner must sign the greenfield waiver below. That is a product decision: it accepts that no historical membership, payment, or attendance data will be migrated.

## Blocker status

| Blocker | Status | Needed to close |
| --- | --- | --- |
| Production snapshot confirmation | **Open — owner says unavailable** | The production SQLite file, its WAL, the uploads directory, and the snapshot date. The only file on this machine is the 70-member synthetic seed. |
| Deployed staging login | **Open — owner deferred** | A staging URL and access. No git remote, DNS, TLS, or deploy target is configured. |
| Permission mappings and 28 client status changes | **Logic approved** | Owner approved the mapping and derivation logic. Production row-level sign-off still needs a production snapshot. |

## Snapshot check

Available file:

- Path: `/home/oem/Desktop/ydl/backend/data/ydl.sqlite`
- SHA-256: `a7cc32874a83872bf2f7a0140432edfae757bf0fd3003922f8ad592b1e78f48d`
- Size: `622592` bytes
- Clients: 70; payments: 62; subscriptions: 62; attendance: 668
- `PRAGMA integrity_check`: `ok`

This file is the synthetic demo seed, not the production snapshot:

- `README.md` says the first start seeds **70 synthetic members**.
- Every client code is sequential (`YDL-100000001` through `YDL-100000070`) and the names are generated combinations.
- `inspection/DOCUMENTATION.md` describes the hosted tenant with 1,130 clients; the design spec says those figures are not this SQLite source.

To close this blocker, supply the production SQLite file and WAL, the production uploads directory, and the snapshot date. Then follow:

- `docs/runbooks/sqlite-backup-restore.md` (verify integrity, copy, hash)
- `docs/runbooks/migration-rehearsal.md` (two fresh Postgres imports and comparison)

Do not sign off production data using the synthetic file.

## Fresh rehearsal on the available snapshot

Run on 2026-11-11 against two fresh Postgres databases, `ydl_review_a` and `ydl_review_b`:

| Check | Run A | Run B |
| --- | --- | --- |
| Tables checked | 64 | 64 |
| Tables imported | 63 | 63 |
| `sessions` skipped | 81 rows, 0 imported | 81 rows, 0 imported |
| Clients / subscriptions / payments | 70 / 62 / 62 | 70 / 62 / 62 |
| Attendance | 668 | 668 |
| Payments total | 39,360,000 paise | 39,360,000 paise |
| Subscriptions total | 39,360,000 paise | 39,360,000 paise |
| Outstanding balances | 3,101,162 paise | 3,101,162 paise |
| Duplicate receipts / invoices | none | none |
| Client status changes | 28 | 28 |
| Permission mappings | 4 | 4 |
| Files copied / missing | 0 / 0 | 0 / 0 |
| Receipt numbering | `RCPT-000062` → `RCPT-000063` | same |
| Invoice numbering | `INV-000062` → `INV-000063` | same |
| Errors | none | none |

Comparison result: `rehearsals match`.

Generated reports are under `/tmp/opencode/phase0-review/a` and `/tmp/opencode/phase0-review/b`; they are not committed because production reports will contain production data.

## Permission mappings

The migration report now includes each user’s email and role so staff can sign off without a database lookup.

| User | Email | Role | Legacy `permissions_json` | Mapped |
| ---: | --- | --- | --- | --- |
| 1 | `admin@ydl.local` | owner | `{"all":true}` | `*` |
| 2 | `narayan@ydl.local` | trainer | `{"clients":"assigned","batches":true,"workouts":true,"diets":true,"appointments":true}` | `members:assigned`, `appointments:*` |
| 3 | `riya@ydl.local` | trainer | `{"clients":"assigned","batches":true,"workouts":true,"diets":true,"appointments":true}` | `members:assigned`, `appointments:*` |
| 4 | `sonam@ydl.local` | front_desk | `{"clients":true,"billing":true,"attendance":true,"appointments":true}` | `members:*`, `billing:*`, `attendance:*`, `appointments:*` |

Notes for the sign-off:

- `all: true` maps to `*`. Only the owner has it.
- `clients: "assigned"` maps to `members:assigned`, so trainers see only assigned clients.
- The unknown legacy keys `batches`, `workouts`, and `diets` are preserved in the report and intentionally not mapped. The trainer role defaults already grant `classes:*` and `trainer-content:*`, which cover those legacy modules.
- A client value of `false` or `0` is not granted. Unknown keys are never guessed.
- This mapping is code in `api/src/auth/permissions.ts` and the importer; changing it needs the owner’s explicit approval.

## Client status changes

`clients.status` is a cache. The importer derives it from active subscriptions covering the snapshot date. The 28 rows below changed from `active` to `inactive`; every one has zero active subscriptions on `2026-11-08`.

| Client | Code | Name | From | To | Last subscription end |
| ---: | --- | --- | --- | --- | --- |
| 4 | YDL-100000004 | Vihaan Yadav | active | inactive | 2026-08-28 |
| 5 | YDL-100000005 | Arjun Saxena | active | inactive | 2026-10-23 |
| 7 | YDL-100000007 | Reyansh Katiyar | active | inactive | 2026-05-04 |
| 11 | YDL-100000011 | Ananya Katiyar | active | inactive | 2026-06-25 |
| 13 | YDL-100000013 | Aadhya Saxena | active | inactive | 2026-08-16 |
| 14 | YDL-100000014 | Saanvi Nigam | active | inactive | 2026-06-08 |
| 16 | YDL-100000016 | Pari Nigam | active | inactive | 2026-05-25 |
| 17 | YDL-100000017 | Anika Nigam | active | inactive | 2026-03-07 |
| 19 | YDL-100000019 | Riya Chandel | active | inactive | 2026-09-25 |
| 21 | YDL-100000021 | Kabir Agarwal | active | inactive | 2026-08-02 |
| 24 | YDL-100000024 | Neha Saxena | active | inactive | 2026-09-22 |
| 25 | YDL-100000025 | Pooja Tiwari | active | inactive | 2026-06-26 |
| 27 | YDL-100000027 | Meera Nigam | active | inactive | 2026-07-21 |
| 28 | YDL-100000028 | Rahul Agarwal | active | inactive | 2026-05-08 |
| 33 | YDL-100000033 | Aditya Tripathi | active | inactive | 2026-09-29 |
| 39 | YDL-100000039 | Krishna Tiwari | active | inactive | 2026-06-25 |
| 41 | YDL-100000041 | Ananya Sharma | active | inactive | 2026-03-21 |
| 44 | YDL-100000044 | Saanvi Mishra | active | inactive | 2026-04-05 |
| 47 | YDL-100000047 | Anika Katiyar | active | inactive | 2026-10-20 |
| 48 | YDL-100000048 | Navya Pandey | active | inactive | 2026-09-20 |
| 49 | YDL-100000049 | Riya Pandey | active | inactive | 2026-06-28 |
| 55 | YDL-100000055 | Pooja Srivastava | active | inactive | 2026-10-15 |
| 60 | YDL-100000060 | Sumit Nigam | active | inactive | 2026-07-10 |
| 63 | YDL-100000063 | Aditya Gupta | active | inactive | 2026-03-14 |
| 65 | YDL-100000065 | Arjun Verma | active | inactive | 2026-04-29 |
| 68 | YDL-100000068 | Ayaan Agarwal | active | inactive | 2026-10-17 |
| 69 | YDL-100000069 | Krishna Nigam | active | inactive | 2026-08-26 |
| 70 | YDL-100000070 | Ishaan Katiyar | active | inactive | 2026-05-09 |

All 28 rows are synthetic seed data. They prove the derivation and the report shape; they are **not** the production sign-off. On the confirmed production snapshot, repeat the rehearsal and review every generated row.

## Staging login

There is no git remote and no deployment target, DNS, TLS, or staging URL in this worktree. A local Docker run is not deployed staging and must not be recorded as such.

When a staging URL is supplied, run:

1. Open the staging login page and complete the owner login.
2. Confirm `/api/v1/auth/me` returns the user, branch, and CSRF token.
3. Confirm one read succeeds and one write succeeds with `x-csrf-token`.
4. Confirm the session cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` over HTTPS.
5. Record the staging URL, commit SHA, timestamp, and response codes in the Phase 0 evidence.

## Greenfield waiver

Use this only if there is genuinely no production data to migrate. Without it, Phase 0 stays open.

- [ ] I confirm there is no production SQLite snapshot to migrate.
- [ ] I accept that no historical memberships, payments, attendance, or uploads will be carried over.
- [ ] Launch will start from fresh data, not a production migration.
- [ ] I understand this is a product decision, not a technical sign-off.

Owner: ____________________  Date: __________

## Owner sign-off

Fill this only after reviewing the production snapshot, not the synthetic seed:

- [x] Permission mapping and status-derivation logic approved (2026-11-11).
- [ ] Production snapshot file, WAL, uploads, and snapshot date received and hashed.
- [ ] Two production rehearsals match with no errors.
- [ ] Every production client status change reviewed and approved.
- [ ] Deployed staging login passed.

Owner: ____________________  Date: __________

Until the production snapshot, production rehearsal, and staging box are checked — or the greenfield waiver is signed — Phase 1–3 screens must not be exposed to staff.

# Migration rehearsal

Use this runbook to import the production snapshot into two fresh Postgres databases and compare the reports. A rehearsal is successful only when both runs produce identical counts and totals and the report has no errors.

> **Status:** the Task 9 importer (`api/scripts/import-postgres.ts`) is not implemented yet. This runbook is written against the interface in the Phase 0 plan: `importSnapshot(prisma, extract, { sourceUploadsDir, targetUploadsDir, asOfDate })` plus `writeReport(report, outDir)`, exposed through the CLI flags used in step 4. Until Task 9 lands, only steps 1–3 and 8 can be executed. Do not claim a rehearsal passed without both reports.

## Inputs

- The verified snapshot from [sqlite-backup-restore.md](./sqlite-backup-restore.md).
- The uploads directory copied from the host.
- The snapshot date (`YYYY-MM-DD`) used as `asOfDate`, so both runs derive client status against the same day.
- Confirmation that the staff password hashes are the legacy `scrypt$...` format.
- Access to the Postgres instance in `docker-compose.yml` (host port `55432`).

Guardrails:

- Never import into the `ydl` database, and never point the importer at production.
- Use two empty databases created for this rehearsal only.
- Do not commit snapshots, uploads, or generated reports. Keep them under `/secure` or `/tmp`.

## 1. Verify the snapshot

Follow the restore section of the backup runbook. Stop if `PRAGMA integrity_check` is not `ok`.

## 2. Create two empty databases

```bash
docker compose --profile dev exec postgres psql -U ydl -d postgres -c 'CREATE DATABASE ydl_rehearsal_a;'
docker compose --profile dev exec postgres psql -U ydl -d postgres -c 'CREATE DATABASE ydl_rehearsal_b;'
```

If a database already exists, drop it first and create it again; a rehearsal must start from an empty schema.

## 3. Apply migrations

```bash
cd api
DATABASE_URL='postgresql://ydl:ydl@localhost:55432/ydl_rehearsal_a?schema=public' npx prisma migrate deploy
DATABASE_URL='postgresql://ydl:ydl@localhost:55432/ydl_rehearsal_b?schema=public' npx prisma migrate deploy
```

Expected: each command reports `Applying migration 20261108192331_init` once and exits 0.

## 4. Import run A

```bash
cd api
DATABASE_URL='postgresql://ydl:ydl@localhost:55432/ydl_rehearsal_a?schema=public' \
npx tsx scripts/import-postgres.ts \
  --source /secure/phase0/ydl-<date>.sqlite \
  --uploads /secure/phase0/uploads \
  --target-uploads /tmp/rehearsal-a-uploads \
  --as-of <snapshot-date> \
  --out /tmp/rehearsal-a
```

Expected: `/tmp/rehearsal-a/migration-report.json` and `/tmp/rehearsal-a/migration-report.md` are written, and the command exits 0.

## 5. Import run B

Repeat step 4 against `ydl_rehearsal_b`, `/tmp/rehearsal-b-uploads`, and `/tmp/rehearsal-b`. Use the same `--as-of` date.

## 6. Compare the two reports

Timestamps and the database name are expected to differ. Everything else must match:

```bash
node - <<'NODE'
const fs = require("node:fs");
const a = JSON.parse(fs.readFileSync("/tmp/rehearsal-a/migration-report.json", "utf8"));
const b = JSON.parse(fs.readFileSync("/tmp/rehearsal-b/migration-report.json", "utf8"));
const keys = ["tables", "skipped", "financials", "duplicates", "activeStatus", "files", "permissions", "numbering"];
for (const key of keys) {
  if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) {
    throw new Error(`rehearsal mismatch: ${key}`);
  }
}
if (a.errors.length || b.errors.length) throw new Error("report contains errors");
console.log("rehearsals match");
NODE
```

Expected: `rehearsals match`.

## 7. Review the report

Check and record each item:

- `tables`: every imported table has `source == target`; `sessions` is listed with `target: 0` and appears in `skipped`.
- `financials`: `paymentsTotalPaise`, `subscriptionsTotalPaise`, and `balancesTotalPaise` match a source SQL total computed independently.
- `duplicates`: any duplicate receipt or invoice numbers are listed for staff review. Never silently renumber historical receipts.
- `files`: every `missing` path is listed; staff decides whether the file exists elsewhere or the document record should be flagged.
- `activeStatus`: every changed client row is reviewed. The imported `clients.status` cache is replaced by the subscription-derived value.
- `permissions`: every legacy permissions mapping is signed off; unknown keys are listed, not guessed.
- `numbering`: `nextReceipt` and `nextInvoice` continue from the highest numeric suffix across all branches.

Do not proceed if `errors` is non-empty, a source table has missing rows, or a financial total differs.

## 8. Record the evidence

For each run record: database name, snapshot SHA-256, `asOfDate`, table totals, financial totals, duplicate count, missing-file count, status-change count, permission mappings count, numbering values, and the comparison result. Save both reports under `/tmp` or `/secure`; never commit them.

## 9. Rollback

Take a Postgres dump before the cutover import:

```bash
docker compose --profile dev exec -T postgres pg_dump -U ydl -d ydl -Fc > /secure/phase0/pre-migration.dump
```

- **Before the first Postgres write:** restore the dump with
  `docker compose --profile dev exec -T postgres pg_restore -U ydl -d ydl --clean --if-exists < /secure/phase0/pre-migration.dump`
  and point traffic back at the legacy app. This is the only clean rollback point.
- **After the first Postgres write:** rollback is no longer clean. Keep the legacy app in maintenance and forward-fix the new stack. Do not run the legacy app and the new app against divergent data.

## 10. Clean up

```bash
docker compose --profile dev exec postgres psql -U ydl -d postgres -c 'DROP DATABASE IF EXISTS ydl_rehearsal_a;'
docker compose --profile dev exec postgres psql -U ydl -d postgres -c 'DROP DATABASE IF EXISTS ydl_rehearsal_b;'
rm -rf /tmp/rehearsal-a /tmp/rehearsal-b /tmp/rehearsal-a-uploads /tmp/rehearsal-b-uploads
```

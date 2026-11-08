# SQLite backup and restore

Use this runbook to take a consistent snapshot of the legacy database, copy it off the host, and prove the snapshot restores. Run it before every migration rehearsal and again on cutover day.

## Inputs

- Host access to the legacy service and the repository checkout.
- The database path. The default is `backend/data/ydl.sqlite`; the service may override it with `DATABASE_FILE`.
- The uploads directory: `frontend/public/uploads`.
- Free space for two copies of the database and the uploads directory.
- A maintenance window. Writes are paused, so staff cannot save until step 6.

## 1. Pause writes

Set `MAINTENANCE_MODE=1` for the legacy service and restart it. If the service is started with `npm start`, the environment must be exported before the process starts.

Verify reads still work and writes are blocked:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/fitness-center/login/
# expected: 200

curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@ydl.local","password":"wrong"}'
# expected: {"error":{"code":"MAINTENANCE","message":"Writes are paused for the migration. Try again shortly."}}
```

Do not take a raw file copy while writes are still enabled.

## 2. Take the backup

The script uses `VACUUM INTO`, which reads committed WAL data and produces a self-contained file:

```bash
SNAPSHOT=/secure/phase0/ydl-$(date +%F).sqlite
node backend/scripts/backup-sqlite.js backend/data/ydl.sqlite "$SNAPSHOT"
```

Expected output (the client count depends on the tenant):

```
{ integrity: 'ok', clients: 70 }
```

The script refuses to overwrite an existing target. Never reuse a backup path.

If you also need a raw copy for forensics, copy `ydl.sqlite`, `ydl.sqlite-wal`, and `ydl.sqlite-shm` together while maintenance is on. A database file copied without its WAL can lose the most recent commits.

## 3. Copy the snapshot and uploads off the host

```bash
rsync -a "$SNAPSHOT" /secure/phase0/
rsync -a frontend/public/uploads/ /secure/phase0/uploads/
sha256sum "$SNAPSHOT"
(cd frontend/public/uploads && find . -type f -print0 | sort -z | xargs -0 sha256sum) > /secure/phase0/uploads.sha256
```

Record the snapshot name, size, SHA-256, uploads file count, and the time the maintenance window started.

## 4. Restore into a scratch path

```bash
SCRATCH=/tmp/ydl-restore
rm -rf "$SCRATCH"
mkdir -p "$SCRATCH"
cp "$SNAPSHOT" "$SCRATCH/ydl.sqlite"
```

Check integrity and the three critical counts:

```bash
node - "$SCRATCH/ydl.sqlite" <<'NODE'
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.argv[2], { readOnly: true });
console.log("integrity:", db.prepare("PRAGMA integrity_check").get().integrity_check);
for (const table of ["clients", "payments", "subscriptions"]) {
  console.log(`${table}:`, db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n);
}
db.close();
NODE
```

Expected:

```
integrity: ok
clients: <same count the backup printed>
payments: <source count>
subscriptions: <source count>
```

If `integrity_check` returns anything other than `ok`, stop. Do not proceed to a rehearsal. Take a new backup or recover the last known-good snapshot.

## 5. Record the result

Write the following into the migration log:

- Snapshot path, size, SHA-256.
- Backup script output.
- Integrity result and the three counts.
- Uploads file count and checksum file path.
- Operator name and UTC timestamps for maintenance start and snapshot completion.

## 6. Resume writes

If the snapshot is only for a rehearsal, remove `MAINTENANCE_MODE` and restart the legacy service. Confirm one real write succeeds, then tell staff the window is closed.

On cutover day, keep maintenance enabled until the traffic switch is finished.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDb, migrate } from "../src/db.js";
import { seedBase } from "../src/seed.js";
import { backupDatabase } from "../scripts/backup-sqlite.js";

test("VACUUM INTO backup reads committed WAL data", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ydl-backup-"));
  const source = path.join(dir, "source.sqlite");
  const target = path.join(dir, "backup.sqlite");
  const db = createDb(source);
  migrate(db);
  seedBase(db, { today: "2026-11-05" });
  const expected = db.prepare("SELECT COUNT(*) AS n FROM clients").get().n;

  // Keep the source connection open so the backup must read through the WAL.
  const result = backupDatabase(source, target);
  db.close();

  assert.equal(result.integrity, "ok");
  assert.equal(result.clients, expected);
  assert.ok(fs.statSync(target).size > 0);
});

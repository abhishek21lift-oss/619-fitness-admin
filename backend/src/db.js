import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(here, "..", "db", "schema.sql");

export function createDb(filename = path.join(here, "..", "data", "ydl.sqlite")) {
  if (filename !== ":memory:") fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  return db;
}

const COLUMNS = [
  ["stores", "description", "TEXT"],
  ["stores", "address", "TEXT"],
  ["stores", "phone", "TEXT"],
  ["stores", "email", "TEXT"],
  ["orders", "payment_type", "TEXT DEFAULT 'Cash'"],
  ["orders", "payment_status", "TEXT NOT NULL DEFAULT 'pending'"],
  ["orders", "received_paise", "INTEGER NOT NULL DEFAULT 0"],
  ["subscriptions", "coupon_id", "INTEGER REFERENCES coupons(id) ON DELETE SET NULL"],
  ["subscriptions", "coupon_discount_paise", "INTEGER NOT NULL DEFAULT 0"]
];

export function migrate(db) {
  db.exec(fs.readFileSync(schemaPath, "utf8"));
  for (const [table, column, ddl] of COLUMNS) {
    const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
    if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
  }
}

export function transaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

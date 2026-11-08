import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function backupDatabase(sourcePath, targetPath) {
  if (fs.existsSync(targetPath)) throw new Error(`Backup target already exists: ${targetPath}`);
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  source.exec(`VACUUM INTO '${targetPath.replaceAll("'", "''")}'`);
  source.close();

  const target = new DatabaseSync(targetPath, { readOnly: true });
  const integrity = target.prepare("PRAGMA integrity_check").get().integrity_check;
  const clients = target.prepare("SELECT COUNT(*) AS n FROM clients").get().n;
  target.close();
  return { integrity, clients };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [source, target] = process.argv.slice(2);
  if (!source || !target) {
    console.error("Usage: node backend/scripts/backup-sqlite.js <source.sqlite> <target.sqlite>");
    process.exit(1);
  }
  console.log(backupDatabase(source, target));
}

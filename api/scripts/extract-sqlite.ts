import { DatabaseSync } from "node:sqlite";

export type ExtractResult = {
  tables: Record<string, unknown[]>;
  counts: Record<string, number>;
};

export function extractSqlite(sourcePath: string): ExtractResult {
  const db = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    const names = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as Array<{ name: string }>;

    const tables: Record<string, unknown[]> = {};
    const counts: Record<string, number> = {};
    for (const { name } of names) {
      const rows = db.prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`).all();
      tables[name] = rows;
      counts[name] = rows.length;
    }
    return { tables, counts };
  } finally {
    db.close();
  }
}

// @ts-expect-error the legacy module has no type declarations
import { createDb, migrate } from "../../backend/src/db.js";
import fs from "node:fs";
import path from "node:path";

const SCALARS = new Set(["Int", "String", "Boolean", "DateTime", "Json", "Float", "Decimal", "BigInt", "Bytes"]);

type Model = { table: string; columns: Set<string> };

function readPrismaModels(schemaPath: string): Model[] {
  const lines = fs.readFileSync(schemaPath, "utf8").split("\n");
  const models: Model[] = [];
  let current: Model | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("model ")) {
      current = { table: "", columns: new Set() };
      continue;
    }
    if (trimmed === "}") {
      if (current?.table) models.push(current);
      current = null;
      continue;
    }
    if (!current) continue;

    const mapMatch = trimmed.match(/^@@map\("([^"]+)"\)/);
    if (mapMatch) {
      current.table = mapMatch[1];
      continue;
    }

    const fieldMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*)(\[\])?\??/);
    if (!fieldMatch) continue;
    const [, name, type] = fieldMatch;
    if (!SCALARS.has(type)) continue;
    const columnMatch = trimmed.match(/@map\("([^"]+)"\)/);
    current.columns.add(columnMatch ? columnMatch[1] : name);
  }

  return models;
}

const root = path.resolve(import.meta.dirname, "..", "..");
const schemaPath = path.join(root, "api", "prisma", "schema.prisma");
const models = readPrismaModels(schemaPath);
const byTable = new Map(models.map((model) => [model.table, model]));

const db = createDb(":memory:");
migrate(db);
const legacyTables = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
  .all()
  .map((row: { name: string }) => row.name);

const problems: string[] = [];
for (const table of legacyTables) {
  const model = byTable.get(table);
  if (!model) {
    problems.push(`missing table: ${table}`);
    continue;
  }
  const columns = db
    .prepare(`PRAGMA table_info("${table}")`)
    .all()
    .map((row: { name: string }) => row.name);
  const missing = columns.filter((column: string) => !model.columns.has(column));
  if (missing.length > 0) problems.push(`missing columns on ${table}: ${missing.join(", ")}`);
}
db.close();

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${legacyTables.length} legacy tables checked`);

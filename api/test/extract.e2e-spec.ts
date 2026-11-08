import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSqlite } from "../scripts/extract-sqlite.js";

describe("SQLite extractor", () => {
  it("reads every legacy table without modifying the source", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ydl-extract-"));
    const fixture = path.join(dir, "fixture.sqlite");
    execFileSync("node", ["backend/src/seed-demo.js"], {
      cwd: new URL("../..", import.meta.url),
      env: { ...process.env, DATABASE_FILE: fixture },
      stdio: "pipe"
    });
    const before = fs.statSync(fixture).size;
    const result = extractSqlite(fixture);
    expect(Object.keys(result.tables)).toHaveLength(64);
    expect(result.counts.clients).toBe(70);
    expect(result.counts.payments).toBe(60);
    expect(fs.statSync(fixture).size).toBe(before);
  });
});

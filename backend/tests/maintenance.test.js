import { test } from "node:test";
import assert from "node:assert/strict";
import { createDb, migrate } from "../src/db.js";
import { seedBase } from "../src/seed.js";
import { createApp } from "../src/app.js";

function start() {
  const db = createDb(":memory:");
  migrate(db);
  seedBase(db, { today: "2026-11-05" });
  const server = createApp(db).listen(0);
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
        server.closeAllConnections?.();
      })
  };
}

test("maintenance mode blocks writes and allows reads", async (t) => {
  process.env.MAINTENANCE_MODE = "1";
  const app = start();
  t.after(async () => {
    delete process.env.MAINTENANCE_MODE;
    await app.close();
  });

  const read = await fetch(`${app.base}/fitness-center/login/`);
  assert.equal(read.status, 200);

  const write = await fetch(`${app.base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@ydl.local", password: "admin123" })
  });
  assert.equal(write.status, 503);
  assert.equal((await write.json()).error.code, "MAINTENANCE");
});

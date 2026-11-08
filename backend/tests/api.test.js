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
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    db,
    server,
    base,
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

function cookieFrom(res) {
  const raw = res.headers.getSetCookie().find((c) => c.startsWith("ydl_session="));
  return raw ? raw.split(";")[0] : "";
}

async function readJson(res) {
  return { status: res.status, body: await res.json(), cookie: cookieFrom(res) };
}

async function signIn(base) {
  const anon = await readJson(await fetch(`${base}/api/v1/auth/me`));
  const login = await readJson(
    await fetch(`${base}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-token": anon.body.csrfToken, cookie: anon.cookie },
      body: JSON.stringify({ email: "admin@ydl.local", password: "admin123" })
    })
  );
  return { cookie: login.cookie, csrfToken: login.body.csrfToken, user: login.body.user };
}

test("anonymous /auth/me creates a session and returns a csrf token", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(await fetch(`${app.base}/api/v1/auth/me`));
  assert.equal(res.status, 200);
  assert.equal(res.body.user, null);
  assert.ok(res.body.csrfToken.length >= 20);
  assert.match(res.cookie, /^ydl_session=/);
});

test("login rejects a missing csrf token with JSON 403", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(
    await fetch(`${app.base}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "admin@ydl.local", password: "admin123" })
    })
  );
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, "CSRF_INVALID");
});

test("login rejects wrong credentials", async (t) => {
  const app = start();
  t.after(() => app.close());
  const anon = await readJson(await fetch(`${app.base}/api/v1/auth/me`));
  const res = await readJson(
    await fetch(`${app.base}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-token": anon.body.csrfToken, cookie: anon.cookie },
      body: JSON.stringify({ email: "admin@ydl.local", password: "wrong" })
    })
  );
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, "INVALID_CREDENTIALS");
});

test("login returns the user and a live session cookie", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  assert.equal(session.user.email, "admin@ydl.local");
  const me = await readJson(await fetch(`${app.base}/api/v1/auth/me`, { headers: { cookie: session.cookie } }));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, "admin@ydl.local");
  assert.equal(me.body.csrfToken, session.csrfToken);
});

test("logout destroys the session", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  const out = await fetch(`${app.base}/api/v1/auth/logout`, {
    method: "POST",
    headers: { cookie: session.cookie, "x-csrf-token": session.csrfToken }
  });
  assert.equal(out.status, 204);
  const me = await readJson(await fetch(`${app.base}/api/v1/auth/me`, { headers: { cookie: session.cookie } }));
  assert.equal(me.body.user, null);
});

test("unknown api routes return JSON 404", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(await fetch(`${app.base}/api/v1/does-not-exist`));
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, "NOT_FOUND");
});

test("dashboard requires authentication", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(await fetch(`${app.base}/api/v1/dashboard`));
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, "UNAUTHORIZED");
});

test("dashboard returns stats and zero-filled series for the range", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  const res = await readJson(await fetch(`${app.base}/api/v1/dashboard?range=7`, {
    headers: { cookie: session.cookie }
  }));
  assert.equal(res.status, 200);
  assert.equal(typeof res.body.stats.activeClients, "number");
  assert.equal(res.body.series.revenue.length, 7);
  assert.equal(res.body.series.checkins.length, 7);
  assert.deepEqual(Object.keys(res.body.series.revenue[0]).sort(), ["amount_paise", "date"]);
  assert.deepEqual(Object.keys(res.body.series.checkins[0]).sort(), ["count", "date"]);
  assert.ok(Array.isArray(res.body.expiring));
  assert.ok(Array.isArray(res.body.followups));
  assert.ok(Array.isArray(res.body.recentPayments));
  assert.ok(Array.isArray(res.body.classes));
});

test("members endpoints require authentication", async (t) => {
  const app = start();
  t.after(() => app.close());
  for (const path of ["/members", "/members/1", "/lookups"]) {
    const res = await readJson(await fetch(`${app.base}/api/v1${path}`));
    assert.equal(res.status, 401);
  }
});

test("create, list and read a member", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  const headers = { "content-type": "application/json", cookie: session.cookie, "x-csrf-token": session.csrfToken };

  const created = await readJson(await fetch(`${app.base}/api/v1/members`, {
    method: "POST",
    headers,
    body: JSON.stringify({ firstName: "Test", lastName: "Member", phone: "9876543210", email: "test@example.com" })
  }));
  assert.equal(created.status, 201);
  assert.match(created.body.member.code, /^YDL-/);
  assert.equal(created.body.member.status, "enquiry");

  const list = await readJson(await fetch(`${app.base}/api/v1/members?q=9876543210`, { headers: { cookie: session.cookie } }));
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.rows[0].id, created.body.member.id);

  const detail = await readJson(await fetch(`${app.base}/api/v1/members/${created.body.member.id}`, { headers: { cookie: session.cookie } }));
  assert.equal(detail.status, 200);
  assert.deepEqual(detail.body.subscriptions, []);
});

test("duplicate phone returns 409 and missing names return 400", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  const headers = { "content-type": "application/json", cookie: session.cookie, "x-csrf-token": session.csrfToken };
  const body = JSON.stringify({ firstName: "Test", phone: "9876543210" });
  await fetch(`${app.base}/api/v1/members`, { method: "POST", headers, body });
  const duplicate = await readJson(await fetch(`${app.base}/api/v1/members`, { method: "POST", headers, body }));
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, "DUPLICATE_PHONE");
  assert.ok(duplicate.body.error.fields.existingId);

  const invalid = await readJson(await fetch(`${app.base}/api/v1/members`, {
    method: "POST", headers, body: JSON.stringify({ phone: "9876543211" })
  }));
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, "VALIDATION_FAILED");
});

test("lookups return seeded trainers and plans", async (t) => {
  const app = start();
  t.after(() => app.close());
  const session = await signIn(app.base);
  const res = await readJson(await fetch(`${app.base}/api/v1/lookups`, { headers: { cookie: session.cookie } }));
  assert.equal(res.status, 200);
  assert.ok(res.body.trainers.some((u) => u.name === "Narayan Chandel"));
  assert.ok(res.body.plans.length > 0);
});

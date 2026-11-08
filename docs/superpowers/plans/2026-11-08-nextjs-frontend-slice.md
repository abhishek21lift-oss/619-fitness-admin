# Next.js Frontend Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a working Next.js 16 + React 19 frontend slice (login, dashboard, members) backed by a new Express JSON API, with the legacy EJS app still running.

**Architecture:** Next.js lives in `frontend/` and proxies `/api/*` to the Express app on `:3000` via rewrites. The backend gains a thin `/api/v1` JSON adapter that reuses existing services, session cookies and `x-csrf-token`. Pages use Server Components for initial data and TanStack Query for interactive lists, range filters and mutations.

**Tech Stack:** Next.js 16 (15+), React 19, TypeScript strict, Tailwind CSS v4, shadcn/ui, Lucide, Recharts, TanStack Query v5, React Hook Form + Zod, Node 24, Express 5, `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-08-nextjs-frontend-design.md`

## Global Constraints

- EJS frontend and all existing URLs keep working unchanged for the whole plan.
- API is additive under `/api/v1`; no schema changes.
- API handlers stay thin adapters over `src/services`; no business logic duplication.
- All API mutations require `x-csrf-token`; branch comes from `req.user.branch_id`, never the request body.
- Frontend dependencies live only in `frontend/package.json`; backend adds no dependencies.
- TypeScript is `strict`; no `any` in committed code.
- Next dev runs on `:3001`, Express on `:3000`; `API_ORIGIN` overrides the rewrite target.
- No frontend unit-test harness is added in this phase; frontend verification is typecheck, lint, production build and browser smoke.

## Review Focus

- The session cookie must survive the Next rewrite in both directions: `Set-Cookie` on login reaches the browser, and SSR requests forward the browser cookie to Express.
- CSRF regeneration on login: the token returned by `/auth/me` before login belongs to the pre-login session; after login the form must use the new token for the next mutation.
- API must return JSON for its own 404/500/CSRF failures, never an EJS HTML error page.
- Money is integer paise from the API and must be divided by 100 exactly once in the UI; dates are ISO `YYYY-MM-DD` and must not shift across timezones.
- Unknown API errors must be 500; only known validation errors may be 400, and duplicate phones 409.

---

### Task 1: API foundation, auth and JSON error handling

**Files:**
- Create: `backend/src/lib/login-throttle.js`
- Create: `backend/src/api/_helpers.js`
- Create: `backend/src/api/auth.js`
- Create: `backend/src/api/index.js`
- Modify: `backend/src/routes/auth.js:1-65`
- Modify: `backend/src/app.js:11-60`
- Test: `backend/tests/api.test.js`

**Interfaces:**
- Produces: `isThrottled(key): boolean`, `recordFailure(key): void`, `clearFailures(key): void` from `lib/login-throttle.js`.
- Produces: `jsonError(res, status, code, message, fields?)`, `requireApiAuth(req,res,next)`, `apiCsrf(req,res,next)`, `apiRoute(fn)` from `api/_helpers.js`.
- Produces: `apiRouter(db)` default export from `api/index.js`, mounted at `/api/v1`.
- Produces endpoints: `GET /auth/me`, `POST /auth/login`, `POST /auth/logout`.
- Error shape: `{ "error": { "code": string, "message": string, "fields"?: Record<string,string> } }`.

- [ ] **Step 1: Write the failing API auth tests**

Create `backend/tests/api.test.js` with a helper that starts a real server on port 0:

```js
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
  return { db, server, base, close: () => new Promise((resolve) => server.close(() => { db.close(); resolve(); })) };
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
  const login = await readJson(await fetch(`${base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": anon.body.csrfToken, cookie: anon.cookie },
    body: JSON.stringify({ email: "admin@ydl.local", password: "admin123" })
  }));
  return { cookie: login.cookie, csrfToken: login.body.csrfToken, user: login.body.user };
}

test("anonymous /auth/me creates a session and returns a csrf token", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(await fetch(`${app.base}/api/v1/auth/me`));
  assert.equal(res.status, 200);
  assert.equal(res.body.user, null);
  assert.match(res.body.csrfToken, /\w{20,}/);
  assert.match(res.cookie, /^ydl_session=/);
});

test("login rejects a missing csrf token with JSON 403", async (t) => {
  const app = start();
  t.after(() => app.close());
  const res = await readJson(await fetch(`${app.base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@ydl.local", password: "admin123" })
  }));
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, "CSRF_INVALID");
});

test("login rejects wrong credentials", async (t) => {
  const app = start();
  t.after(() => app.close());
  const anon = await readJson(await fetch(`${app.base}/api/v1/auth/me`));
  const res = await readJson(await fetch(`${app.base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": anon.body.csrfToken, cookie: anon.cookie },
    body: JSON.stringify({ email: "admin@ydl.local", password: "wrong" })
  }));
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test backend/tests/api.test.js`
Expected: FAIL — `/api/v1/auth/me` returns the EJS 404 or connection errors because the API router does not exist yet.

- [ ] **Step 3: Extract the shared login throttle**

Create `backend/src/lib/login-throttle.js` with the `attempts` Map, `isThrottled`, `recordFailure` and `clearFailures` (`clearFailures(key)` deletes the entry). Move the existing logic verbatim from `backend/src/routes/auth.js` and update that route to import and use the three functions, replacing `throttled`, `recordFailure` and `attempts.delete`.

- [ ] **Step 4: Create the API helpers**

Create `backend/src/api/_helpers.js`:

```js
import { verifyCsrf } from "../auth.js";

export function jsonError(res, status, code, message, fields) {
  return res.status(status).json({ error: { code, message, ...(fields ? { fields } : {}) } });
}

export function requireApiAuth(req, res, next) {
  if (!req.user) return jsonError(res, 401, "UNAUTHORIZED", "Sign in required.");
  next();
}

export function apiCsrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (verifyCsrf(req)) return next();
  return jsonError(res, 403, "CSRF_INVALID", "Security token missing or expired.");
}

export function apiRoute(fn) {
  return (req, res, next) => {
    try {
      return fn(req, res, next);
    } catch (error) {
      if (res.headersSent) return next(error);
      if (error.code === "DUPLICATE_PHONE") {
        return jsonError(res, 409, "DUPLICATE_PHONE", error.message, { existingId: error.client?.id });
      }
      if (error.statusCode === 400) {
        return jsonError(res, 400, "VALIDATION_FAILED", error.message);
      }
      console.error(error);
      return jsonError(res, 500, "INTERNAL_ERROR", "The request could not be completed.");
    }
  };
}
```

- [ ] **Step 5: Create the auth API**

Create `backend/src/api/auth.js` with a default `authApi(router, db)` that registers:

- `GET /auth/me`: returns `{ user, branch, csrfToken: req.session.csrf_token }` where `user` is `null` when signed out; public user fields are `id, name, email, role, branch_id`; `branch` is the user branch or the first branch.
- `POST /auth/login` (wrapped in `apiCsrf`): throttles by `${req.ip}:${email.toLowerCase()}`, returns `429` with `TOO_MANY_ATTEMPTS`, `401` with `INVALID_CREDENTIALS`, or destroys the old session, calls `loginSession`, audits `auth.login`, and returns `{ user, csrfToken }` (the new session's token).
- `POST /auth/logout` (`requireApiAuth`, `apiCsrf`): destroys the session, clears `ydl_session`, returns `204`.

- [ ] **Step 6: Create the router and mount it before EJS CSRF**

`backend/src/api/index.js` creates `express.Router()`, registers the auth API, adds a JSON 404 fallback, and exports `apiRouter(db)`.

In `backend/src/app.js`, after `app.use(sessionMiddleware(db));` and before the `res.locals` middleware, add:

```js
app.use("/api/v1", apiRouter(db));
```

Also add a router-level middleware that sets `res.setHeader("Cache-Control", "no-store")` for every API response. The EJS `csrfProtection` must remain after the API mount so it never renders HTML for API requests.

- [ ] **Step 7: Run the API tests and the full suite**

Run: `node --test backend/tests/api.test.js`
Expected: all 6 tests PASS.

Run: `npm test`
Expected: the 9 existing tests plus the 6 new ones PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/src/lib/login-throttle.js backend/src/api backend/src/routes/auth.js backend/src/app.js backend/tests/api.test.js
git commit -m "feat(api): add authenticated JSON API foundation"
```

---

### Task 2: Dashboard API with shared range and chart series

**Files:**
- Modify: `backend/src/services/dashboard.js`
- Modify: `backend/src/routes/dashboard.js:1-70`
- Create: `backend/src/api/dashboard.js`
- Modify: `backend/src/api/index.js`
- Test: `backend/tests/api.test.js`

**Interfaces:**
- Consumes: `requireApiAuth`, `apiRoute` from Task 1; `apiRouter` registration.
- Produces: `dashboardRange(preset, from, to): { from, to, preset }`.
- Produces: `getDashboardSeries(db, branchId, { from, to }): { revenue: Array<{date, amount_paise}>, checkins: Array<{date, count}> }`, zero-filled for every day between `from` and `to`.
- Produces: `getDashboardPage(db, branchId, { preset, from, to }): { from, to, preset, stats, series, expiring, followups, recentPayments, classes }`.
- Produces endpoint: `GET /dashboard?range=today|7|30|90|custom&from=&to=`.

- [ ] **Step 1: Write the failing dashboard API tests**

Append to `backend/tests/api.test.js`:

```js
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
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test backend/tests/api.test.js`
Expected: FAIL — `/api/v1/dashboard` returns JSON 404.

- [ ] **Step 3: Move range logic and add series/page builders**

In `backend/src/services/dashboard.js`:

- Move `rangeFor` from `backend/src/routes/dashboard.js` and export it as `dashboardRange(preset, from, to)`; keep the exact same presets and defaults.
- Add `datesBetween(from, to)` using `addDays` and build maps from:

```sql
SELECT date(paid_at) AS day, SUM(amount_paise) AS total
FROM payments WHERE branch_id=? AND status!='cancelled' AND date(paid_at) BETWEEN ? AND ?
GROUP BY day

SELECT date(checkin_at) AS day, COUNT(*) AS count
FROM attendance WHERE branch_id=? AND date(checkin_at) BETWEEN ? AND ?
GROUP BY day
```

- `getDashboardSeries` returns one entry per date in the range, using `amount_paise: 0` / `count: 0` for missing days.
- `getDashboardPage` runs the existing expiring/followups/recentPayments/classes queries from `routes/dashboard.js`, calls `getDashboardStats` and `getDashboardSeries`, and returns the object in the Interfaces block.

- [ ] **Step 4: Rewire the EJS dashboard route**

Replace the body of the `/fitness-center/dashboard/` handler with `getDashboardPage(db(), branchId, { preset: String(req.query.range || "today"), from: req.query.from, to: req.query.to })` and render the same variables as before. The rendered EJS pages must not change.

- [ ] **Step 5: Add the dashboard API route**

Create `backend/src/api/dashboard.js` with `GET /dashboard` (`requireApiAuth`, `apiRoute`) returning `getDashboardPage` as JSON. Register it in `backend/src/api/index.js`.

- [ ] **Step 6: Run tests**

Run: `node --test backend/tests/api.test.js`
Expected: all 8 tests PASS.

Run: `npm test`
Expected: full suite PASS — the 9 existing tests plus every API test added so far.

- [ ] **Step 7: Commit**

```bash
git add backend/src/services/dashboard.js backend/src/routes/dashboard.js backend/src/api/dashboard.js backend/src/api/index.js backend/tests/api.test.js
git commit -m "feat(api): expose dashboard stats and chart series"
```

---

### Task 3: Members and lookups API

**Files:**
- Modify: `backend/src/services/clients.js:10-30`
- Create: `backend/src/api/members.js`
- Modify: `backend/src/api/index.js`
- Test: `backend/tests/api.test.js`

**Interfaces:**
- Consumes: `requireApiAuth`, `apiCsrf`, `apiRoute`, `jsonError`; `listClients`, `getClient`, `createClient`.
- Produces endpoints:
  - `GET /members?q=&status=&page=&limit=` → `{ rows, total, page, limit }`
  - `GET /members/:id` → `{ member, subscriptions }`, 404 when missing or another branch
  - `POST /members` → `201` with the created member; `409 DUPLICATE_PHONE` with `error.fields.existingId`; `400 VALIDATION_FAILED`
  - `GET /lookups` → `{ trainers, users, plans, services }`
- `createClient` validation errors carry `statusCode = 400`.

- [ ] **Step 1: Write the failing members API tests**

Append to `backend/tests/api.test.js`:

```js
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
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test backend/tests/api.test.js`
Expected: FAIL — members/lookups return JSON 404.

- [ ] **Step 3: Mark service validation errors as client errors**

In `backend/src/services/clients.js` `createClient`, before each `throw new Error(...)` for first name, phone and branch, set `error.statusCode = 400` (replace the inline `throw new Error` with a small helper or an error variable). Do not change messages.

- [ ] **Step 4: Implement the members API**

Create `backend/src/api/members.js`:

- `GET /members` (`requireApiAuth`): clamp `page` to `>= 1`, `limit` to `5..200` (default 25), call `listClients`, return `{ rows, total, page, limit }`.
- `GET /members/:id`: parse Number, `getClient`; if missing or `branch_id !== req.user.branch_id`, `jsonError(res, 404, "MEMBER_NOT_FOUND", ...)`. Query subscriptions with the same SQL used by the EJS member profile, return `{ member, subscriptions }`.
- `POST /members` (`requireApiAuth`, `apiCsrf`, `apiRoute`): map the JSON body to `createClient` input (`firstName, lastName, phone, email, altPhone, dob, gender, address1, city, state, pincode, sourcePromo, assignedTrainerId, notes`), force `branchId: req.user.branch_id` and `clientRepId: req.user.id`, call `createClient`, return `201 { member }`.
- `GET /lookups` (`requireApiAuth`): return active `trainers`, active `users` (id/name/role), active `plans`, active `services`.

Register the routes in `backend/src/api/index.js`.

- [ ] **Step 5: Run tests**

Run: `node --test backend/tests/api.test.js`
Expected: all 12 tests PASS.

Run: `npm test`
Expected: full suite PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/services/clients.js backend/src/api/members.js backend/src/api/index.js backend/tests/api.test.js
git commit -m "feat(api): add members and lookups endpoints"
```

---

### Task 4: Next.js scaffold, shadcn design system, login and app shell

**Files:**
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/next.config.ts`, `frontend/postcss.config.mjs`, `frontend/eslint.config.mjs`, `frontend/components.json`
- Create: `frontend/src/app/globals.css`, `frontend/src/app/layout.tsx`, `frontend/src/app/page.tsx`
- Create: `frontend/src/app/login/page.tsx`, `frontend/src/components/login-form.tsx`
- Create: `frontend/src/app/(app)/layout.tsx`, `frontend/src/components/app-shell.tsx`
- Create: `frontend/src/components/providers.tsx`, `frontend/src/components/session-provider.tsx`, `frontend/src/components/ui/*`
- Create: `frontend/src/lib/api.ts` (client-safe), `frontend/src/lib/api-server.ts` (server-only, imports `next/headers`), `frontend/src/lib/types.ts`, `frontend/src/lib/format.ts`, `frontend/src/lib/utils.ts`
- Modify: root `package.json`, root `.gitignore`, `README.md`

**Interfaces:**
- Consumes: `/api/v1/auth/me`, `/api/v1/auth/login`, `/api/v1/auth/logout` from Task 1.
- Produces: `apiGet<T>(path, csrfToken?)`, `apiSend<T>(path, { method, body, csrfToken })`, `ApiError` with `status/code/fields` from `lib/api.ts`.
- Produces: `apiGetServer<T>(path)`, `getMeServer()` from `lib/api-server.ts`; this file is imported only by Server Components.
- Produces: `useSession(): { user, csrfToken }` from `session-provider.tsx`.
- Produces: `AppShell` with Dashboard/Members navigation and logout.
- Produces: shadcn `Button, Card, Input, Label, Form, Table, Select, Badge, Skeleton, Sonner, Textarea, Separator, Sheet, DropdownMenu, Tabs`.

- [ ] **Step 1: Create the Next app configuration**

From `frontend/`:

```bash
npm init -y
npm pkg set private=true scripts.dev="next dev -p 3001" scripts.build="next build" scripts.start="next start -p 3001" scripts.typecheck="tsc --noEmit" scripts.lint="eslint ."
npm install next@latest react@latest react-dom@latest @tanstack/react-query@latest react-hook-form@latest zod@latest @hookform/resolvers@latest recharts@latest lucide-react@latest class-variance-authority clsx tailwind-merge sonner
npm install -D typescript @types/node @types/react @types/react-dom tailwindcss @tailwindcss/postcss eslint eslint-config-next
```

Create `tsconfig.json` with `strict: true`, `moduleResolution: "bundler"`, `jsx: "preserve"`, `plugins: [{ "name": "next" }]`, and `paths: { "@/*": ["./src/*"] }`.

Create `next.config.ts`:

```ts
import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN || "http://localhost:3000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }
      ]
    }];
  }
};

export default nextConfig;
```

Create `postcss.config.mjs` with `{ plugins: { "@tailwindcss/postcss": {} } }`, and `src/app/globals.css` starting with `@import "tailwindcss";`.

Create `eslint.config.mjs`:

```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"])
]);
```

- [ ] **Step 2: Initialize shadcn and add components**

Run:

```bash
npx shadcn@latest init -d -b neutral
npx shadcn@latest add button card input label form table select badge skeleton sonner textarea separator sheet dropdown-menu tabs
```

Expected: `components.json` has `"tailwind": { "config": "" }` and the components appear in `src/components/ui/`.

- [ ] **Step 3: Add the API client and types**

Create `src/lib/types.ts` for `User`, `Branch`, `MeResponse`, `Member`, `Subscription`, `DashboardResponse` (stats, series, lists), `LookupsResponse`, matching the API contracts from Tasks 1-3. Preserve API field names (`first_name`, `amount_paise`, `membership_end`).

Create `src/lib/api.ts` (client-safe; no `next/headers` import):

- `ApiError extends Error` with `status`, `code`, `fields`.
- `apiGet<T>(path, csrfToken?)` calls `/api/v1${path}`, parses JSON, throws `ApiError` on `!ok`.
- `apiSend<T>(path, { method, body, csrfToken })` sends JSON with `x-csrf-token`.

Create `src/lib/api-server.ts` (`import "server-only"`):

- `apiGetServer<T>(path)` reads `await cookies()`, calls `${process.env.API_ORIGIN || "http://localhost:3000"}/api/v1${path}` with the forwarded `cookie` header and `cache: "no-store"`, returns parsed JSON, throws `ApiError` on `!ok`.
- `getMeServer()` calls `apiGetServer<MeResponse>("/auth/me")`.

Create `src/lib/format.ts` with `formatINR(paise)` using `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })` on `paise / 100`, and `formatDate(iso)` using `new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })`.

- [ ] **Step 4: Build the providers, login page and shell**

- `src/components/providers.tsx` (`"use client"`): singleton browser `QueryClient` with `staleTime: 60_000` and `retry: 1`, wrapped in `QueryClientProvider`; include `Toaster` from `sonner`.
- `src/components/session-provider.tsx` (`"use client"`): context with `user` and `csrfToken`, `useSession()` hook.
- `src/app/layout.tsx`: HTML shell, `Providers`, metadata `{ title: "Your Digital Lift" }`.
- `src/app/page.tsx`: `redirect("/dashboard")`.
- `src/app/login/page.tsx` (`"use client"` or a small server wrapper): a `LoginForm` that queries `["me"]` to obtain the pre-login CSRF token (redirecting to `/dashboard` when `user` is already set), renders RHF + Zod `{ email, password }`, posts `/auth/login` with the token, shows API errors, and on success `router.replace("/dashboard")`. Show the demo credentials hint.
- `src/app/(app)/layout.tsx`: async Server Component; `const me = await getMeServer()`; `if (!me.user) redirect("/login")`; render `SessionProvider` + `AppShell`.
- `src/components/app-shell.tsx` (`"use client"`): desktop sidebar with Dashboard/Users icons, mobile `Sheet`, user block with name/role, logout mutation that posts `/auth/logout`, clears the query cache and pushes `/login`.

- [ ] **Step 5: Update root scripts, ignore rules and README**

- Root `package.json`: add `"install:web": "npm --prefix frontend install"`, `"dev:web": "npm --prefix frontend run dev"`, `"build:web": "npm --prefix frontend run build"`.
- Root `.gitignore`: add `.next/`, `frontend/next-env.d.ts`, `frontend/.env*.local`.
- README: replace the single-app run section with: install both apps, terminal 1 `npm start` (API + legacy on :3000), terminal 2 `npm --prefix frontend run dev` (Next on :3001), and a note that new pages are on :3001 while legacy stays on :3000.

- [ ] **Step 6: Verify the scaffold**

Run: `npm --prefix frontend run typecheck`
Expected: PASS.

Run: `npm --prefix frontend run lint`
Expected: PASS.

Run: `npm --prefix frontend run build`
Expected: PASS; routes include `/`, `/login`, `/dashboard` (or the app group path).

- [ ] **Step 7: Commit**

```bash
git add frontend package.json .gitignore README.md
git commit -m "feat(web): scaffold Next.js app with auth and shell"
```

---

### Task 5: Dashboard page with charts and range switching

**Files:**
- Create: `frontend/src/app/(app)/dashboard/page.tsx`
- Create: `frontend/src/components/dashboard/dashboard-client.tsx`
- Create: `frontend/src/components/dashboard/stats-cards.tsx`
- Create: `frontend/src/components/dashboard/revenue-chart.tsx`
- Create: `frontend/src/components/dashboard/checkins-chart.tsx`
- Create: `frontend/src/components/dashboard/recent-lists.tsx`

**Interfaces:**
- Consumes: `GET /api/v1/dashboard?range=` from Task 2; `apiGet`, `apiGetServer`; `formatINR`, `formatDate`; shadcn Card/Tabs/Skeleton/Table.
- Produces: `/dashboard` route with a client range selector and TanStack Query cache key `["dashboard", range]`.

- [ ] **Step 1: Add the server-side initial fetch**

`app/(app)/dashboard/page.tsx` is an async Server Component that calls `apiGetServer<DashboardResponse>("/dashboard?range=today")` from `lib/api-server.ts`, then renders `<DashboardClient initialData={data} />`.

- [ ] **Step 2: Build the client dashboard**

`dashboard-client.tsx` (`"use client"`):

- `useState` for `range` (`today`, `7`, `30`, `90`) with shadcn `Tabs`.
- `useQuery({ queryKey: ["dashboard", range], queryFn: () => apiGet(`/dashboard?range=${range}`), initialData: range === "today" ? initialData : undefined, placeholderData: (previous) => previous })`.
- Render `StatsCards` (Active members, Collected, Pending payments, Check-ins, Expiring, Open follow-ups), `RevenueChart` and `CheckinsChart`, and `RecentLists`.
- Show `Skeleton` cards while fetching a new range.

`revenue-chart.tsx` and `checkins-chart.tsx` are client components using Recharts `ResponsiveContainer`, `AreaChart`/`BarChart`, `XAxis`, `YAxis`, `Tooltip`, and `CartesianGrid`. Revenue tooltip formats paise with `formatINR`; chart data maps `amount_paise / 100`.

`recent-lists.tsx` renders three compact shadcn `Table`s: expiring memberships (name, plan, end date), open follow-ups (member, due date), recent payments (member, amount, date).

- [ ] **Step 3: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "frontend/src/app/(app)/dashboard" frontend/src/components/dashboard frontend/src/lib/api.ts
git commit -m "feat(web): add dashboard with revenue and check-in charts"
```

---

### Task 6: Members list with search, status filter and pagination

**Files:**
- Create: `frontend/src/app/(app)/members/page.tsx`
- Create: `frontend/src/components/members/members-table.tsx`

**Interfaces:**
- Consumes: `GET /api/v1/members` from Task 3; `apiGet`, `formatDate`; shadcn Table/Input/Select/Badge/Button/Skeleton.
- Produces: `/members` route and query key `["members", { q, status, page }]`.

- [ ] **Step 1: Add the server initial fetch**

`app/(app)/members/page.tsx` server-fetches `/members?page=1&limit=25` with forwarded cookies and renders `<MembersTable initialData={data} />`.

- [ ] **Step 2: Build the table**

`members-table.tsx` (`"use client"`):

- State: `q`, `status`, `page`; debounce `q` by 300 ms before it enters the query key.
- `useQuery` with `placeholderData: (previous) => previous`; keep previous rows visible while fetching.
- Columns: Code, Name, Phone, Status badge, Trainer, Membership end (formatted), link to `/members/{id}`.
- Controls: search input, status select (`all`, `active`, `enquiry`, `inactive`, `frozen`, `expired`), Previous/Next buttons, `Showing X–Y of N`.
- Empty state row; `Skeleton` rows on first load; error state with retry button.

- [ ] **Step 3: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "frontend/src/app/(app)/members/page.tsx" frontend/src/components/members/members-table.tsx
git commit -m "feat(web): add members list with search and pagination"
```

---

### Task 7: Member detail and creation form

**Files:**
- Create: `frontend/src/app/(app)/members/[id]/page.tsx`
- Create: `frontend/src/app/(app)/members/new/page.tsx`
- Create: `frontend/src/components/members/member-form.tsx`
- Create: `frontend/src/lib/schemas.ts`
- Modify: `frontend/src/lib/types.ts` (form payload type)

**Interfaces:**
- Consumes: `GET /api/v1/members/:id`, `POST /api/v1/members`, `GET /api/v1/lookups` from Task 3; `useSession`; `apiSend`.
- Produces: `/members/[id]` detail route and `/members/new` create route.

- [ ] **Step 1: Build the detail page**

`app/(app)/members/[id]/page.tsx` async Server Component:

- `const detail = await apiGetServer<MemberDetail>(`/members/${params.id}`)`; on `ApiError` 404 call `notFound()`.
- Header: full name, member code, status badge, phone, email.
- Cards: contact/address, assigned trainer, emergency contact.
- Subscriptions table: plan name, start/end, total, paid, balance, status. Use `formatINR`/`formatDate`.
- Link back to `/members` and a `New member` button.

- [ ] **Step 2: Define the form schema**

`src/lib/schemas.ts`:

```ts
import { z } from "zod";

export const memberSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().max(80).default(""),
  phone: z.string().trim().regex(/^\d{10,15}$/, "Enter a valid mobile number"),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).default(""),
  dob: z.string().default(""),
  gender: z.enum(["", "Male", "Female", "Other"]).default(""),
  sourcePromo: z.string().default("Unknown"),
  assignedTrainerId: z.string().default(""),
  notes: z.string().max(500, "Keep notes under 500 characters").default("")
});

export type MemberFormValues = z.infer<typeof memberSchema>;
```

- [ ] **Step 3: Build the create page and form**

`app/(app)/members/new/page.tsx` server-fetches `apiGetServer<LookupsResponse>("/lookups")` and renders `<MemberForm lookups={lookups} />`.

`member-form.tsx` (`"use client"`):

- `useForm<MemberFormValues>` with `zodResolver(memberSchema)` and defaults.
- shadcn `Form` fields: first name, last name, phone, email, date of birth, gender, source, trainer, notes.
- `useMutation` posting `/members` with the session CSRF token; transform `assignedTrainerId` to `Number(...) || null`.
- On success: toast, `router.push(`/members/${member.id}`)`.
- On `ApiError` 409: inline error with a link to the existing member using `error.fields.existingId` from the Task 3 API response.
- Disable submit while pending; show field errors from Zod and server validation.

- [ ] **Step 4: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "frontend/src/app/(app)/members/[id]" "frontend/src/app/(app)/members/new" frontend/src/components/members/member-form.tsx frontend/src/lib/schemas.ts frontend/src/lib/types.ts frontend/src/lib/api.ts
git commit -m "feat(web): add member detail and creation flow"
```

---

### Task 8: Documentation, full verification and browser smoke

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-11-08-nextjs-frontend-design.md` (mark phase 1 delivered)

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Finish the README**

Document:

- Two-app architecture and ports.
- Install and run commands for API, Next, tests.
- API endpoints table and the CSRF header requirement.
- Migration status: phase 1 pages live on `:3001`; everything else remains on `:3000` until later phases.
- Demo login.

- [ ] **Step 2: Run all automated checks**

```bash
npm test
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

Expected: all PASS.

- [ ] **Step 3: Browser smoke (Playwright MCP or manual)**

Start both apps:

```bash
PORT=3000 npm start
npm --prefix frontend run dev
```

Then verify:

1. `http://localhost:3001/login` renders; wrong password shows an inline error.
2. Demo login (`admin@ydl.local` / `admin123`) lands on `/dashboard` with stat cards and both charts.
3. Range tabs switch data without a full page reload.
4. `/members` lists seeded members; search for `Aarav` narrows rows; status filter works; pagination moves pages.
5. Open a member; detail renders subscriptions.
6. Create a member with a unique phone; lands on the new detail page; duplicate phone attempt shows the conflict message.
7. Logout returns to `/login`.
8. Legacy `http://localhost:3000/fitness-center/login/` still logs in and renders the EJS dashboard.

- [ ] **Step 4: Commit**

```bash
git add README.md docs/superpowers/specs/2026-11-08-nextjs-frontend-design.md
git commit -m "docs: document Next.js slice and two-app workflow"
```

---

## Self-Review

- Spec coverage: API foundation/auth (Task 1), dashboard + charts (Task 2/5), members list/detail/create (Task 3/6/7), frontend stack scaffold (Task 4), legacy coexistence and docs (Tasks 1-8), verification (Task 8).
- Step scan: backend tasks are RED→GREEN with explicit test code; frontend tasks name files, components, hooks and verification commands.
- Type consistency: endpoint paths, error shape, series keys (`amount_paise`, `count`) and query keys (`["me"]`, `["dashboard", range]`, `["members", {...}]`) are reused consistently.
- Review Focus: cookie flow (Task 4 login/shell), CSRF regeneration (Task 1 login + Task 7 form), JSON API errors (Task 1 helpers), paise/timezone formatting (Task 4 lib/format), EJS regression (Task 2 rewiring + Task 8 legacy smoke).
- Known plan deviation: no frontend unit-test harness (documented Global Constraint) because the approved spec's verification is typecheck/lint/build/browser smoke.

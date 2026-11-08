# Frontend/Backend Folder Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the server/data layer into `backend/` and the EJS views/static assets into `frontend/` without changing any runtime behavior.

**Architecture:** One Express app stays intact. Only filesystem anchors move: `views`/`public` path resolution, the upload directory, npm script entry point, and ignore/readme paths. URLs, routes, schema and page rendering are untouched.

**Tech Stack:** Node.js 24, Express 5, EJS, node:sqlite, node:test.

**Spec:** `docs/superpowers/specs/2026-11-08-frontend-backend-split-design.md`

## Global Constraints

- No JSON API, no client-side rewrite, no new dependencies.
- All existing URLs and rendered pages must behave identically.
- `npm start`, `npm run dev` and `npm test` must still work from the repository root.
- Do not stage or commit the pre-existing untracked `inspection/COMPARISON-MYGYMAGENT.md`.

## Review Focus

- Server must work when started from the repository root via npm (the supported path); module-relative paths must not depend on `process.cwd()`.
- The existing `data/ydl.sqlite` must keep powering the app after the move (no accidental fresh database).
- `/static/*` assets and EJS layout partials must resolve after the views/public move.
- Upload directory creation must still succeed on import.
- `npm test` must discover the moved test file.

---

### Task 1: Split repository into `backend/` and `frontend/`

**Files:**
- Move: `server.js` → `backend/server.js`
- Move: `src/` → `backend/src/`
- Move: `db/` → `backend/db/`
- Move: `tests/` → `backend/tests/`
- Move: `data/` → `backend/data/`
- Move: `views/` → `frontend/views/`
- Move: `public/` → `frontend/public/`
- Modify: `backend/src/app.js:24,32,43`
- Modify: `backend/src/routes/members.js:1-15`
- Modify: `package.json:6-10`
- Modify: `.gitignore:2-5`
- Modify: `README.md:19,21,80-93`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: repository layout `backend/{server.js,src,db,tests,data}` and `frontend/{views,public}`; no code signatures change.

- [ ] **Step 1: Run the baseline suite**

Run: `npm test`
Expected: all existing tests PASS. Note the test count for comparison after the move.

- [ ] **Step 2: Move the directories and files**

```bash
mkdir -p backend frontend
git mv server.js backend/server.js
git mv src backend/src
git mv db backend/db
git mv tests backend/tests
git mv views frontend/views
git mv public frontend/public
mv data backend/data
```

`data/` is gitignored except `.gitkeep`; move the whole directory so the existing `ydl.sqlite` (and any `-wal`/`-shm` files) travels with it.

- [ ] **Step 3: Point Express at the frontend folder**

In `backend/src/app.js`, replace the root calculation and the two asset/view settings:

```js
const here = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(here, "..");
const frontendRoot = path.join(backendRoot, "..", "frontend");
```

and:

```js
app.set("views", path.join(frontendRoot, "views"));
app.use("/static", express.static(path.join(frontendRoot, "public"), { maxAge: "1h" }));
```

Remove the now-unused `root` constant if nothing else references it.

- [ ] **Step 4: Make the upload directory module-relative**

In `backend/src/routes/members.js`, add `import { fileURLToPath } from "node:url";` and replace:

```js
const uploadDir = path.join(process.cwd(), "public", "uploads");
```

with:

```js
const here = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(here, "..", "..", "..", "frontend", "public", "uploads");
```

(`backend/src/routes` → project root → `frontend/public/uploads`.)

- [ ] **Step 5: Update npm scripts**

In `package.json`:

```json
"test": "node --test backend/tests/*.test.js",
"start": "node backend/server.js",
"dev": "node --watch backend/server.js"
```

- [ ] **Step 6: Update ignore rules**

In `.gitignore`, change the data and upload entries to:

```
backend/data/*.sqlite
backend/data/*.sqlite-*
frontend/public/uploads/*
!frontend/public/uploads/.gitkeep
```

- [ ] **Step 7: Update README paths and layout**

- `data/ydl.sqlite` references become `backend/data/ydl.sqlite` (two places, lines 19 and 21).
- Layout block becomes:

```
backend/server.js        startup, seeding, graceful shutdown
backend/src/app.js       Express app, security headers, route mounting
backend/src/routes/      feature routes and the generic CRUD helper
backend/src/services/    billing, clients, attendance, dashboard queries
backend/src/reports/     register and analysis definitions
backend/db/schema.sql    full SQLite schema
backend/src/seed.js      base branch, users and plans
backend/src/seed-demo.js synthetic demo data (idempotent)
backend/tests/           node:test suite
frontend/views/          EJS pages and partials
frontend/public/         CSS, client JavaScript, favicon, uploads
inspection/              page catalogue and source-app documentation
```

- [ ] **Step 8: Run the suite after the move**

Run: `npm test`
Expected: same tests PASS as Step 1, with the same count.

- [ ] **Step 9: Smoke-test the moved app**

Run:

```bash
PORT=3100 npm start &
sleep 2
curl -s -o /dev/null -w "login=%{http_code}\n" http://localhost:3100/login
curl -s -o /dev/null -w "css=%{http_code}\n" http://localhost:3100/static/app.css
curl -s -o /dev/null -w "js=%{http_code}\n" http://localhost:3100/static/app.js
kill %1
```

Expected: `login=200`, `css=200`, `js=200`; the server log shows the demo login line; `backend/data/ydl.sqlite` still exists and its mtime is not the current time (proving the existing DB was reused, not recreated).

- [ ] **Step 10: Commit**

```bash
git add backend frontend package.json .gitignore README.md docs/superpowers
git commit -m "refactor: split frontend and backend into separate folders"
```

Do not add `inspection/COMPARISON-MYGYMAGENT.md`.

## Self-Review

- Spec coverage: layout, path fixes, scripts, ignore rules, README, data preservation, and verification are all in Task 1.
- Step scan: each step names exact files/paths or a command with an expected result.
- Type consistency: no signatures change.
- Review Focus: cwd independence (Step 4), DB reuse (Steps 2 and 9), static/views resolution (Steps 3 and 9), upload dir (Step 4), test discovery (Steps 5 and 8).

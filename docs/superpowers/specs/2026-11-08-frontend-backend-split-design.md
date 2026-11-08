# Frontend/Backend Folder Split — Design

Date: 2026-11-08
Status: Proposed

## Intent

Make the project's frontend and backend visibly separate in the repository without changing how the
application works. Today the Express server, data layer, EJS pages and static assets all live at the
repository root, which makes it hard to tell where the frontend ends and the backend starts.

## Goals

- Two top-level folders: `backend/` for the server and data layer, `frontend/` for views and static assets.
- Same Express app, same routes, same URLs, same rendering.
- `npm start`, `npm test` and `npm run dev` keep working from the repository root.

## Non-goals

- No REST/JSON API layer.
- No React/Vite or any client-side rewrite.
- No separate processes, ports or deployments.
- No behavior, schema or UI changes.

## Approaches considered

1. **Folder split, one app (chosen).** Move files into `backend/` and `frontend/`; update the three
   filesystem paths and the npm scripts. Small, mechanical, zero runtime behavior change.
2. **True API + separate SPA.** Requires rebuilding 152 server-rendered pages as a client app and a full
   JSON API. Months of work for no requested benefit.
3. **Two processes (frontend server proxies backend API).** Still requires building the whole API layer
   and adds a second deploy/runtime artifact. Complexity without payoff.

## Resulting layout

```
backend/
  server.js
  src/            app, auth, db, routes, services, reports, seed
  db/schema.sql
  tests/core.test.js
  data/ydl.sqlite (runtime, gitignored; moved with existing data)
frontend/
  views/          EJS pages and partials
  public/         CSS, client JS, favicon, uploads (gitignored)
package.json
README.md
node_modules/
```

## Changes

- `src/app.js`: point EJS `views` and `/static` at `../frontend/views` and `../frontend/public`.
- `src/routes/members.js`: upload directory resolves relative to the module, at `frontend/public/uploads`.
- `package.json`: `start` → `node backend/server.js`, `dev` → `node --watch backend/server.js`,
  `test` → `node --test backend/tests/*.test.js`.
- `.gitignore`: update `data` and `public/uploads` paths.
- `README.md`: update run instructions and layout.
- Move existing `data/ydl.sqlite` (and WAL/SHM files if present) so current demo data is preserved.

## Verification

- `npm test` passes.
- `npm start`, then login page renders and `/static/app.css` returns 200.
- A member page and the dashboard render from the new paths.

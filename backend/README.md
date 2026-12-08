# Legacy backend

Express + SQLite + EJS app from the first phase of the project. It is kept as a fallback and
migration reference until production cutover.

- Not started or tested by the root scripts.
- Start it manually with `npm run legacy:dev` or test it with `npm run legacy:test`.
- New work goes in `api/` (NestJS) and `frontend/` (Next.js).
- The current app does not read this database.

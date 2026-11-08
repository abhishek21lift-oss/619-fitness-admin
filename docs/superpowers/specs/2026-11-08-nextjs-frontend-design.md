# Next.js Frontend Migration — Design

Date: 2026-11-08
Status: Phase 1 delivered (2026-11-08)

## Intent

Replace the server-rendered EJS frontend with a modern Next.js application while keeping the Express
backend as the system of record. The first delivery is a working vertical slice (auth, dashboard,
members) that proves the architecture end to end; remaining modules are ported in phases until the
EJS frontend can be removed.

## Goals

- A Next.js 16 (15+), React 19, TypeScript App Router application in `frontend/`.
- Tailwind CSS v4, shadcn/ui (Radix), Lucide icons, Recharts, TanStack Query v5, React Hook Form + Zod.
- A versioned JSON API in the Express backend under `/api/v1` that reuses the existing services.
- Same-origin API access with the existing session cookie and CSRF token; no CORS.
- First slice: login, dashboard with charts, member list with search/filter/pagination, member detail,
  and member creation.
- Legacy EJS pages keep working unchanged during the migration.

## Non-goals

- Full parity in this phase; billing, attendance, classes, reports, settings and content stay in EJS.
- Removing the EJS views or the Express-rendered routes.
- Replacing SQLite, changing the schema, or moving business logic into Next.js.
- Deployment automation, CI, or production hardening.

## Approaches considered

**How the browser talks to the API**

1. **Next.js rewrites proxy (chosen).** `/api/:path*` rewrites to the Express origin. Requests stay
   same-origin, so the existing `ydl_session` cookie and `x-csrf-token` header work unchanged, the
   backend is never exposed to the browser directly, and no CORS is needed.
2. Direct cross-origin calls. Requires CORS, credentialed requests, cookie domain/`SameSite` changes,
   and exposes the API origin. Rejected.
3. Next.js server actions as the only BFF. Loses TanStack Query's client cache/optimistic updates and
   duplicates the API surface. Rejected.

**How pages render**

1. **Hybrid (chosen).** Server Components fetch the initial shell/data with the request cookies;
   interactive lists, range filters, and mutations use TanStack Query in client components.
2. Full client-side SPA. Simpler data flow, but gives up SSR, streaming, and the App Router benefits.
3. Full server components only. Conflicts with the requested TanStack Query usage.

## Architecture

```
Browser ──▶ Next.js :3001 ──rewrite /api/*──▶ Express API :3000 ──▶ SQLite
              │                                   │
              └── legacy EJS still on :3000 ◀─────┘
```

- `API_ORIGIN` (default `http://localhost:3000`) configures the rewrite destination.
- The browser sees one origin (`:3001`), so the existing httpOnly session cookie flows through the
  rewrite. Cookies are not port-scoped, so the same session also works on the legacy `:3000` app.
- API mutations require `x-csrf-token`, matching the existing `verifyCsrf` helper. `GET /api/v1/auth/me`
  returns the token (and `user: null` when signed out) so the login form can obtain one.
- Login keeps the existing throttle/audit behavior by extracting the in-memory throttle into a shared
  helper used by both the EJS route and the API route.
- API errors use `{ "error": { "code": string, "message": string, "fields"?: Record<string,string> } }`
  with 400/401/403/404/409/429 statuses. API 404s and errors are JSON, never EJS.

## Slice scope

### Backend API (`backend/src/api/`)

| Method | Path | Behavior |
|---|---|---|
| POST | `/api/v1/auth/login` | email + password, sets session cookie, returns user + csrf token |
| POST | `/api/v1/auth/logout` | destroys session |
| GET | `/api/v1/auth/me` | user, branch, csrf token; `user: null` when signed out |
| GET | `/api/v1/dashboard?range=today\|7\|30\|90\|custom` | stats, expiring, follow-ups, recent payments, classes, revenue/check-in series |
| GET | `/api/v1/members?q=&status=&page=&limit=` | paginated rows + total |
| GET | `/api/v1/members/:id` | client detail with trainer, rep, emergency contact, subscriptions |
| POST | `/api/v1/members` | create member/enquiry; 409 on duplicate phone, 400 on validation errors |
| GET | `/api/v1/lookups` | trainers, staff, plans, services for form dropdowns |

The dashboard chart series (daily collected paise and check-in counts) is added to the dashboard
service; it reuses the same date range as the stats.

### Frontend (`frontend/src/`)

- `app/(auth)/login/page.tsx` — RHF + Zod login form.
- `app/(app)/layout.tsx` — session check via `/auth/me`, sidebar shell, redirect to `/login`.
- `app/(app)/dashboard/page.tsx` — stat cards, Recharts revenue/check-in chart, expiring/follow-up
  lists; range selector uses TanStack Query.
- `app/(app)/members/page.tsx` — TanStack Query table with search, status filter, pagination.
- `app/(app)/members/[id]/page.tsx` — member profile summary and subscription list.
- `app/(app)/members/new/page.tsx` — RHF + Zod create form using lookups.
- `src/components/ui/*` — generated shadcn components.
- `src/lib/api.ts` — server fetch (forwards cookies) and client fetch (adds CSRF header).
- `src/lib/schemas.ts` — shared Zod schemas and inferred types.
- `src/components/providers.tsx` — TanStack Query client provider.

Next's `public/` remains `frontend/public`, which the legacy Express app also serves under `/static`.
The EJS `views/` stay in place until parity.

## Migration phases

1. Foundation + vertical slice (delivered 2026-11-08): `/api/v1`, Next scaffold, login, dashboard,
   members list/detail/create.
2. Members module completion (edit, medical, documents, subscriptions, billing actions).
3. Enquiries/follow-ups and billing/receipts.
4. Attendance, classes, appointments, trainers.
5. Reports and registers.
6. Settings, staff, content, store, help.
7. Remove EJS, redirect legacy URLs, backend serves API only.

## Verification

- Backend API tests with `node:test` and real HTTP requests: login/logout, CSRF rejection, 401s,
  member list/detail/create, duplicate phone, validation, dashboard payload.
- `npm test` in the repo root stays green.
- Frontend: `npm run typecheck`, `npm run lint`, `npm run build` in `frontend/`.
- Browser smoke through Next: login → dashboard renders with charts → members list/search →
  create member → detail page. Test with the seeded demo login.
- Legacy smoke: EJS login/dashboard still work on `:3000`.

## Risks

- Two dev processes; README must make the startup sequence explicit.
- `secure: false` session cookie is dev-only; production HTTPS needs `secure` and proxy-aware cookies.
- SQLite WAL allows both apps to read/write, but heavy write concurrency is still a single-writer limit.
- Next's `public/` doubles as legacy static root; acceptable for the migration, cleaned up in phase 7.
- The API layer must not grow business logic; it stays a thin HTTP adapter over existing services.

# Vercel frontend

The Next.js admin in `frontend/` deploys to Vercel. The API stays on Render and
Postgres on Supabase; this file only covers the Vercel side.

## Project setup

1. Import the repository in Vercel.
2. Set **Root Directory** to `frontend`. Framework preset: **Next.js**.
3. Keep the defaults: install `npm ci`, build `npm run build`.
4. Use Node 22.x or newer (Next 16 needs at least 20.9).
5. On Pro, set **Functions region** to Mumbai (`bom1`). The API is on Render
   Singapore and Supabase Mumbai, so keep the hops short.

`next.config.ts` only sets `output: "standalone"` outside Vercel, so the Docker
build is unchanged.

## Environment variables

Set these for **Production** (and Preview if you use it):

| Key | Value |
| --- | --- |
| `API_ORIGIN` | `https://<render-service>.onrender.com` |
| `NEXT_PUBLIC_REALTIME_ENABLED` | `false` |
| `NEXT_PUBLIC_REALTIME_URL` | empty |

`API_ORIGIN` is used twice: at build time for the `/api/*` rewrite and at
runtime by server components. Change it, then redeploy. `NEXT_PUBLIC_*` values
are inlined at build time, so they also need a redeploy.

The build fails if `API_ORIGIN` is missing on Vercel, so a misconfigured deploy
does not silently proxy to `localhost:3002`.

## Domain

Add `app.gym.com` under Vercel → Domains and create the DNS record Vercel
shows. Keep the Render API on its own host, e.g. `api.gym.com`, if you want a
custom API domain.

## Realtime

The session cookie is set on the frontend origin. A direct Socket.io connection
to `api.onrender.com` is cross-site and does not send `ydl_session`, so the
gateway disconnects. Keep `NEXT_PUBLIC_REALTIME_ENABLED=false` for this split;
the rest of the admin works without live updates.

To enable realtime later:

1. Use `app.gym.com` and `api.gym.com`.
2. Set the session cookie `Domain=.gym.com` in the API.
3. Set `NEXT_PUBLIC_REALTIME_URL=https://api.gym.com` and
   `NEXT_PUBLIC_REALTIME_ENABLED=true`.
4. Set the API's `REALTIME_ORIGIN=https://app.gym.com`.

Without the cookie-domain change the handshake has no session and will fail.

## Smoke test

- `https://app.gym.com/login` loads and signs in.
- The browser stores `ydl_session` on the Vercel domain.
- `/api/v1/auth/me` returns the user through the rewrite.
- Members list, create and update work.
- A hard refresh keeps the session.

## Preview deployments

Previews use the same `API_ORIGIN` unless you set a Preview-scoped value. Do not
point previews at the production API if previews will write data; use a staging
API/database or turn preview deployments off.

## Plan

Vercel Hobby is for personal, non-commercial use. A gym admin is commercial, so
use Pro. Region selection and WebSocket limits also differ by plan.

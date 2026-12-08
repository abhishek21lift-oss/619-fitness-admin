# Completeness fixes design

Date: 2026-12-05

## Intent

Close the five gaps found in the 2026-12-05 audit so the admin can be trusted
and verified: the default test command must test the real app, messages must
either deliver or say they do not, biometric devices must have a real push
path, the UI must have an automated smoke test, and the README must describe
the stack that actually runs.

## Goals

1. Root `npm test` runs the NestJS API suite; GitHub Actions runs API, web and
   E2E checks on every push and pull request.
2. SMS, WhatsApp and email go through one configurable delivery gateway. The
   default is an honest local outbox; `MESSAGING_PROVIDER=http` posts queued
   messages to a webhook and records `sent` / `failed`.
3. eSSL-compatible devices can push attendance to `/api/v1/iclock/cdata`.
   A registered serial maps to its branch; punches create or close attendance.
4. Playwright smoke: staff login, member list, create a member, open the
   profile.
5. README describes the Next.js + NestJS + Postgres + Redis stack, its tests,
   its deploy docs, and marks `backend/` as legacy.

## Non-goals

- Native vendor SDKs (SMTP, WhatsApp Cloud API, DLT SMS). The HTTP gateway is
  the integration point; vendor-specific adapters can be added later.
- Deleting the legacy `backend/` app before production cutover. It stays as a
  fallback and is marked deprecated.
- Production deployment, DNS, TLS, or real data migration.
- Hardware calibration of eSSL devices. The endpoint is protocol-tested with
  synthetic payloads; a real device test is a field step.

## Decisions

### Messaging

- Env: `MESSAGING_PROVIDER=outbox|http` (default `outbox`),
  `MESSAGING_WEBHOOK_URL`, `MESSAGING_WEBHOOK_TOKEN`.
- Every queued row stores `provider` as `local-outbox` or `http`.
- A BullMQ `messages` worker runs every minute, posts `queued` + `http` rows as
  JSON `{ id, channel, recipient, subject, body }`, and sets `sent` or
  `failed`. A non-2xx response or a timeout is `failed`.
- The messaging, WhatsApp and notification screens show whether delivery is
  local-only or configured.
- No schema change: the existing `Message.status` and `Message.provider`
  columns carry the state.

### Biometrics

- Public eSSL endpoints under `/api/v1/iclock`:
  `GET cdata` (handshake), `POST cdata` (ATTLOG), `GET getrequest`,
  `POST devicecmd`.
- Only an active `BiometricDevice.serialNumber` is accepted. Unknown serials
  get `OK` and are ignored, so devices do not retry forever.
- `PIN` matches `Client.code` first, then numeric `Client.id`.
- Punch status `0` opens attendance; status `1` closes the latest open row.
  Check-in requires an active subscription on the punch date.
- `source` is `biometric`; `createdBy` is null; audit rows use `userId: null`.
- Optional `BIOMETRIC_PUSH_TOKEN`: when set, the device URL must include
  `?key=<token>`. Without it, the serial is the only identity. Document that
  the endpoint should be exposed only on a trusted network or behind an
  allowlist.

### Tests and CI

- Root scripts point at the new apps. Legacy scripts move under `legacy:*`.
- GitHub Actions uses Postgres 17 and Redis 8 service containers. The API job
  creates `ydl_test`, generates Prisma, and runs `npm --prefix api test`.
- The web job runs typecheck, lint and build.
- The E2E job migrates and seeds a dev database, starts the built API and the
  Next dev server, and runs Playwright Chromium.

### README and legacy

- README is rewritten around the current stack and the new checks.
- `backend/` stays in the tree with a short deprecation README. Root scripts no
  longer start or test it.

## Risks

- The HTTP gateway contract is ours. A vendor needs a small adapter; the
  README shows the payload.
- eSSL firmware variants differ. The parser accepts the common ATTLOG line
  and ignores malformed lines; field testing is required.
- E2E depends on seeded data and a running Postgres/Redis. CI provides both;
  local runs need `docker compose --profile dev up -d`.

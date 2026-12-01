# Phase 5 Production Launch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the rebuilt stack as a production-ready single-VPS deployment with a rehearsed HTTPS compose stack, safe bootstrap, encrypted backups, rollback, and a launch runbook.

**Architecture:** Multi-stage Docker images for the NestJS API and Next.js web app run with Postgres, Redis, and Caddy under `deploy/compose.prod.yml`. Only Caddy publishes ports. A `tools` image target runs migrations and the one-time production bootstrap. The same compose file is rehearsed locally with Caddy internal TLS.

**Tech Stack:** Node 24, NestJS 12, Next.js 16 standalone, Postgres 17 + pgvector, Redis 8, Caddy 2, Docker Compose, `age`, Bash.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-5-production-launch-design.md`

## Global Constraints

- Greenfield launch under the 2026-11-11 waiver: no data migration, no legacy maintenance mode.
- Production gets one branch and one owner; no demo clients, products, orders, devices, recharges, or default password.
- Only Caddy publishes ports 80/443. Postgres and Redis stay on the internal network.
- One API process; BullMQ workers stay in-process. No Redis adapter or worker container.
- `SESSION_COOKIE_SECURE=true` in production; cookies are `HttpOnly` and `SameSite=Lax`.
- Secrets live in `deploy/.env` with mode 0600 and are never committed or baked into images.
- Keep `backend/`, legacy EJS views, and legacy assets untouched.
- Keep current major versions: TypeScript 5.9 API / 6 frontend, Prisma 7.10, Next 16.4, Nest 12.4. Do not jump to TypeScript 7 or Prisma 8 RC.
- Application tests never call external services; Docker pulls and npm installs are setup steps.
- A mock payments/AI launch is allowed only when the evidence labels it explicitly.

## Review Focus

1. **Secure cookie behind the proxy.** Caddy terminates TLS; Express must trust one proxy hop, and the login response must carry `Secure; HttpOnly; SameSite=Lax`. Covered by Task 1's trust-proxy test and Task 4's `Set-Cookie` check.
2. **Websocket upgrade through Caddy.** `/socket.io/*` must reach the API and complete the upgrade; a same-origin client must receive `ready`. Covered by Task 4's socket check.
3. **Backup encryption and key custody.** A dump that cannot be decrypted is not a backup. Covered by Task 5's encrypted backup and scratch restore.
4. **Bootstrap refuses demo data and weak passwords.** A production launch must never create `admin123` or demo rows. Covered by Task 2's tests.
5. **Next standalone origin.** A built image with the wrong `API_ORIGIN` passes local dev but fails in the container. Covered by Task 3's build and Task 4's smoke.

---

### Task 1: GSTIN settings field and trust proxy

**Files:**
- Modify: `api/src/settings/settings.schemas.ts`
- Modify: `api/src/settings/settings.service.ts`
- Modify: `api/src/app.setup.ts`
- Modify: `api/test/settings.e2e-spec.ts`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/components/settings/branch-profile-form.tsx`

**Interfaces:**
- Produces: `branchProfileSchema` accepts optional `gstNo`; `BranchJson.gst_no: string | null`; `BranchProfileJson.gst_no: string | null`.
- Produces: `configureApp` sets Express `trust proxy` to `1`.
- Consumes: existing `SettingsService.getBranch`/`updateBranch` and `PATCH /api/v1/settings/branch`.

- [ ] **Step 1: Write the failing API tests**

Add to `api/test/settings.e2e-spec.ts`:

```ts
it("stores and returns the branch GSTIN", async () => {
  await patchBranch(manager, managerCsrf, { gstNo: "27AAPFU0939F1ZV" }).expect(200);
  const res = await manager.get("/api/v1/settings/branch").expect(200);
  expect(res.body.gst_no).toBe("27AAPFU0939F1ZV");
  const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } });
  expect(branch.settingsJson).toMatchObject({ gst_no: "27AAPFU0939F1ZV" });
});

it("rejects an invalid GSTIN", async () => {
  const res = await patchBranch(manager, managerCsrf, { gstNo: "NOT-A-GSTIN" }).expect(400);
  expect(res.body.error.fields).toHaveProperty("gstNo");
});

it("preserves other branch settings when the GSTIN changes", async () => {
  await ctx.prisma.branch.update({
    where: { id: branchA.id },
    data: { settingsJson: { keep: "me" } }
  });
  await patchBranch(manager, managerCsrf, { gstNo: "27AAPFU0939F1ZV" }).expect(200);
  const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: branchA.id } });
  expect(branch.settingsJson).toMatchObject({ keep: "me", gst_no: "27AAPFU0939F1ZV" });
});

it("trusts one proxy hop", () => {
  const instance = app.getHttpAdapter().getInstance() as { get: (key: string) => unknown };
  expect(instance.get("trust proxy")).toBe(1);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `cd api && npx vitest run test/settings.e2e-spec.ts`
Expected: FAIL because `gstNo` is rejected by the strict schema and `trust proxy` is unset.

- [ ] **Step 3: Implement the schema, service, and proxy setting**

In `api/src/settings/settings.schemas.ts`, add before `branchProfileSchema`:

```ts
const gstin = z
  .string()
  .trim()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Use a valid 15-character GSTIN");
```

Add to the object:

```ts
gstNo: z.union([z.literal(""), z.null(), gstin]).optional(),
```

In `api/src/settings/settings.service.ts`:
- Add `gst_no: string | null` to `BranchJson`.
- In `getBranch`, read `branch.settingsJson` as a record and return `gst_no` when it is a string, otherwise `null`.
- In `updateBranch`, merge the GSTIN inside the transaction without dropping other keys:

```ts
if (input.gstNo !== undefined) {
  const current = await tx.branch.findUniqueOrThrow({
    where: { id: branchId },
    select: { settingsJson: true }
  });
  const settings =
    current.settingsJson && typeof current.settingsJson === "object" && !Array.isArray(current.settingsJson)
      ? { ...(current.settingsJson as Record<string, unknown>) }
      : {};
  if (input.gstNo) settings.gst_no = input.gstNo;
  else delete settings.gst_no;
  data.settingsJson = settings as Prisma.InputJsonValue;
}
```

In `api/src/app.setup.ts`, after `configureApp` starts:

```ts
app.getHttpAdapter().getInstance().set("trust proxy", 1);
```

- [ ] **Step 4: Add the frontend field**

In `frontend/src/lib/types.ts`, add `gst_no: string | null;` to `BranchProfileJson`.

In `frontend/src/components/settings/branch-profile-form.tsx`:
- Add `gstNo: string;` to `FormState` and `gstNo: branch.gst_no ?? ""` to `toForm`.
- Add an input labelled `GSTIN` bound to `form.gstNo`, `maxLength={15}`, and helper text `15-character GSTIN, leave blank if not registered`.
- The existing `body: form` sends `gstNo`; no other change.

- [ ] **Step 5: Run the tests and gates**

Run: `cd api && npx vitest run test/settings.e2e-spec.ts`
Expected: PASS.

Run: `cd api && npm run build && npm run lint`
Expected: both exit 0.

Run: `cd frontend && npm run typecheck && npm run lint`
Expected: both exit 0.

- [ ] **Step 6: Commit**

```bash
git add api/src/settings/settings.schemas.ts api/src/settings/settings.service.ts api/src/app.setup.ts api/test/settings.e2e-spec.ts frontend/src/lib/types.ts frontend/src/components/settings/branch-profile-form.tsx
git commit -m "feat(settings): add branch GSTIN and trust the TLS proxy"
```

---

### Task 2: Production bootstrap

**Files:**
- Create: `api/src/bootstrap/production.ts`
- Create: `api/scripts/bootstrap-prod.ts`
- Create: `api/test/bootstrap-prod.spec.ts`
- Modify: `api/package.json`

**Interfaces:**
- Produces: `bootstrapProduction(prisma: PrismaClient, input: BootstrapInput): Promise<{ branchId: number; ownerId: number }>`.
- `BootstrapInput` fields: `branchCode`, `branchName`, `ownerEmail`, `ownerName`, `ownerPassword`, `gstin?`, `cgstRate?`, `sgstRate?`, `receiptPrefix?`, `invoicePrefix?`, `supportEmail?`, `supportPhone?`.
- Produces: `npm run bootstrap:prod` reading the `BOOTSTRAP_*` environment variables.

- [ ] **Step 1: Write the failing tests**

Create `api/test/bootstrap-prod.spec.ts`:

```ts
import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";
import { bootstrapProduction } from "../src/bootstrap/production.js";

const input = {
  branchCode: "KALYANPUR",
  branchName: "619 Fitness Studio",
  ownerEmail: "owner@example.com",
  ownerName: "Owner",
  ownerPassword: "correct-horse-battery",
  gstin: "27AAPFU0939F1ZV",
  cgstRate: 9,
  sgstRate: 9,
  receiptPrefix: "RCPT",
  invoicePrefix: "INV",
  supportEmail: "help@example.com",
  supportPhone: "9876500000"
};

describe("production bootstrap", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { ctx = await createTestApp(); });
  afterAll(async () => { await ctx.close(); });
  beforeEach(async () => { await resetDb(ctx.prisma); });

  it("creates one branch and one owner with no demo rows", async () => {
    const result = await bootstrapProduction(ctx.prisma, input);
    expect(await ctx.prisma.branch.count()).toBe(1);
    expect(await ctx.prisma.user.count()).toBe(1);
    expect(await ctx.prisma.client.count()).toBe(0);
    expect(await ctx.prisma.product.count()).toBe(0);
    expect(await ctx.prisma.order.count()).toBe(0);
    expect(await ctx.prisma.smsRecharge.count()).toBe(0);
    const branch = await ctx.prisma.branch.findUniqueOrThrow({ where: { id: result.branchId } });
    expect(branch.settingsJson).toMatchObject({ gst_no: "27AAPFU0939F1ZV" });
    const settings = await ctx.prisma.setting.findMany({
      where: { branchId: result.branchId },
      orderBy: { key: "asc" }
    });
    expect(Object.fromEntries(settings.map((row) => [row.key, row.value]))).toMatchObject({
      cgst_rate: "9",
      sgst_rate: "9",
      receipt_prefix: "RCPT",
      invoice_prefix: "INV",
      support_email: "help@example.com",
      support_phone: "9876500000"
    });
  });

  it("refuses a weak or demo password", async () => {
    await expect(bootstrapProduction(ctx.prisma, { ...input, ownerPassword: "admin123" }))
      .rejects.toThrow(/12/);
    await expect(bootstrapProduction(ctx.prisma, { ...input, ownerPassword: "short" }))
      .rejects.toThrow(/12/);
  });

  it("is idempotent and keeps the existing password hash", async () => {
    const first = await bootstrapProduction(ctx.prisma, input);
    const before = await ctx.prisma.user.findUniqueOrThrow({ where: { id: first.ownerId } });
    const second = await bootstrapProduction(ctx.prisma, { ...input, ownerName: "Renamed" });
    expect(second.ownerId).toBe(first.ownerId);
    const after = await ctx.prisma.user.findUniqueOrThrow({ where: { id: first.ownerId } });
    expect(after.name).toBe("Renamed");
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(await ctx.prisma.user.count()).toBe(1);
  });
});
```

Add `beforeAll`/`afterAll` imports.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `cd api && npx vitest run test/bootstrap-prod.spec.ts`
Expected: FAIL because `api/src/bootstrap/production.ts` does not exist.

- [ ] **Step 3: Implement the bootstrap core**

Create `api/src/bootstrap/production.ts`:

```ts
import type { PrismaClient } from "../generated/prisma/client.js";
import { hashArgon2 } from "../auth/password.js";

export type BootstrapInput = {
  branchCode: string;
  branchName: string;
  ownerEmail: string;
  ownerName: string;
  ownerPassword: string;
  gstin?: string;
  cgstRate?: number;
  sgstRate?: number;
  receiptPrefix?: string;
  invoicePrefix?: string;
  supportEmail?: string;
  supportPhone?: string;
};

export async function bootstrapProduction(
  prisma: PrismaClient,
  input: BootstrapInput
): Promise<{ branchId: number; ownerId: number }> {
  if (input.ownerPassword.length < 12 || input.ownerPassword === "admin123") {
    throw new Error("BOOTSTRAP_OWNER_PASSWORD must be at least 12 characters and must not be the demo password.");
  }

  const branch = await prisma.branch.upsert({
    where: { code: input.branchCode },
    update: { name: input.branchName },
    create: { code: input.branchCode, name: input.branchName }
  });

  const current = await prisma.branch.findUniqueOrThrow({
    where: { id: branch.id },
    select: { settingsJson: true }
  });
  const settings =
    current.settingsJson && typeof current.settingsJson === "object" && !Array.isArray(current.settingsJson)
      ? { ...(current.settingsJson as Record<string, unknown>) }
      : {};
  if (input.gstin) settings.gst_no = input.gstin;
  else delete settings.gst_no;
  await prisma.branch.update({
    where: { id: branch.id },
    data: { settingsJson: settings as object }
  });

  const existing = await prisma.user.findUnique({ where: { email: input.ownerEmail } });
  const passwordHash = existing ? existing.passwordHash : await hashArgon2(input.ownerPassword);
  const owner = await prisma.user.upsert({
    where: { email: input.ownerEmail },
    update: { name: input.ownerName, role: "owner", branchId: branch.id, isActive: true },
    create: {
      email: input.ownerEmail,
      name: input.ownerName,
      role: "owner",
      branchId: branch.id,
      passwordHash
    }
  });
  await prisma.userBranch.upsert({
    where: { userId_branchId: { userId: owner.id, branchId: branch.id } },
    update: {},
    create: { userId: owner.id, branchId: branch.id }
  });

  const settingsRows = [
    { key: "cgst_rate", value: String(input.cgstRate ?? 0) },
    { key: "sgst_rate", value: String(input.sgstRate ?? 0) },
    { key: "receipt_prefix", value: input.receiptPrefix ?? "RCPT" },
    { key: "invoice_prefix", value: input.invoicePrefix ?? "INV" },
    { key: "support_email", value: input.supportEmail ?? "" },
    { key: "support_phone", value: input.supportPhone ?? "" },
    { key: "expiring_days", value: "7" },
    { key: "freeze_max_days", value: "30" }
  ];
  for (const row of settingsRows) {
    await prisma.setting.upsert({
      where: { branchId_key: { branchId: branch.id, key: row.key } },
      update: { value: row.value },
      create: { branchId: branch.id, ...row }
    });
  }

  return { branchId: branch.id, ownerId: owner.id };
}
```

Use `Prisma.InputJsonValue` if the generated type rejects `object`; adjust the cast to the project's type.

- [ ] **Step 4: Add the CLI wrapper**

Create `api/scripts/bootstrap-prod.ts`:

```ts
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { bootstrapProduction } from "../src/bootstrap/production.js";

const required = ["BOOTSTRAP_BRANCH_CODE", "BOOTSTRAP_BRANCH_NAME", "BOOTSTRAP_OWNER_EMAIL", "BOOTSTRAP_OWNER_NAME", "BOOTSTRAP_OWNER_PASSWORD"] as const;
for (const key of required) {
  if (!process.env[key]) throw new Error(`${key} is required.`);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" })
});

bootstrapProduction(prisma, {
  branchCode: process.env.BOOTSTRAP_BRANCH_CODE!,
  branchName: process.env.BOOTSTRAP_BRANCH_NAME!,
  ownerEmail: process.env.BOOTSTRAP_OWNER_EMAIL!,
  ownerName: process.env.BOOTSTRAP_OWNER_NAME!,
  ownerPassword: process.env.BOOTSTRAP_OWNER_PASSWORD!,
  gstin: process.env.BOOTSTRAP_GSTIN,
  cgstRate: Number(process.env.BOOTSTRAP_CGST_RATE ?? 0),
  sgstRate: Number(process.env.BOOTSTRAP_SGST_RATE ?? 0),
  receiptPrefix: process.env.BOOTSTRAP_RECEIPT_PREFIX,
  invoicePrefix: process.env.BOOTSTRAP_INVOICE_PREFIX,
  supportEmail: process.env.BOOTSTRAP_SUPPORT_EMAIL,
  supportPhone: process.env.BOOTSTRAP_SUPPORT_PHONE
})
  .then((result) => console.log(`Bootstrap complete: branch ${result.branchId}, owner ${result.ownerId}.`))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
```

Add to `api/package.json` scripts: `"bootstrap:prod": "tsx scripts/bootstrap-prod.ts"`.

- [ ] **Step 5: Run the tests and gates**

Run: `cd api && npx vitest run test/bootstrap-prod.spec.ts`
Expected: PASS (3 tests).

Run: `cd api && npm run build && npm run lint`
Expected: both exit 0.

- [ ] **Step 6: Commit**

```bash
git add api/src/bootstrap/production.ts api/scripts/bootstrap-prod.ts api/test/bootstrap-prod.spec.ts api/package.json
git commit -m "feat(deploy): add production bootstrap"
```

---

### Task 3: Docker images, production compose, and Caddy

**Files:**
- Create: `api/Dockerfile`, `api/.dockerignore`
- Create: `frontend/Dockerfile`, `frontend/.dockerignore`
- Modify: `frontend/next.config.ts`
- Create: `deploy/compose.prod.yml`
- Create: `deploy/Caddyfile`, `deploy/Caddyfile.rehearsal`, `deploy/routes.caddy`
- Create: `deploy/.env.prod.example`

**Interfaces:**
- Produces: `api` runtime image with `node dist/main.js`; `tools` target with `prisma` and `tsx`.
- Produces: `web` image running Next standalone on 3001.
- Produces: compose services `caddy`, `web`, `api`, `migrate`, `bootstrap`, `postgres`, `redis`.
- Consumes: `bootstrapProduction` via `bootstrap` service and `prisma migrate deploy` via `migrate`.

- [ ] **Step 1: Write the API Dockerfile**

Create `api/Dockerfile`:

```dockerfile
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma.config.ts ./
COPY prisma ./prisma
# prisma.config.ts resolves DATABASE_URL at load time; generate does not connect.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN npx prisma generate

FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build

FROM deps AS tools
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts ./scripts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3002
CMD ["node", "dist/main.js"]
```

Create `api/.dockerignore`:

```
node_modules
dist
src/generated
test
.env
.env.*
*.log
```

- [ ] **Step 2: Write the frontend Dockerfile and standalone config**

In `frontend/next.config.ts`, add `output: "standalone",` to the config object.

Create `frontend/Dockerfile`:

```dockerfile
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
WORKDIR /app
COPY . .
ARG API_ORIGIN=http://api:3002
ENV API_ORIGIN=$API_ORIGIN
ENV NEXT_PUBLIC_REALTIME_URL=
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV HOSTNAME=0.0.0.0
ENV API_ORIGIN=http://api:3002
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3001
CMD ["node", "server.js"]
```

Create `frontend/.dockerignore`:

```
node_modules
.next
.env*
*.log
```

- [ ] **Step 3: Write the Caddy configuration**

Create `deploy/routes.caddy`:

```
encode zstd gzip

handle /api/* {
  reverse_proxy api:3002
}

handle /socket.io/* {
  reverse_proxy api:3002
}

handle {
  reverse_proxy web:3001
}

header {
  X-Content-Type-Options nosniff
  X-Frame-Options SAMEORIGIN
  Referrer-Policy strict-origin-when-cross-origin
}

request_body {
  max_size 25MB
}

log {
  output stdout
  format json
}
```

Create `deploy/Caddyfile`:

```
{
  email {$TLS_EMAIL}
}

{$DOMAIN} {
  import routes.caddy
}
```

Create `deploy/Caddyfile.rehearsal`:

```
{$DOMAIN} {
  tls internal
  import routes.caddy
}
```

- [ ] **Step 4: Write the production compose file**

Create `deploy/compose.prod.yml` with these services. Use `env_file: .env` for the API and `IMAGE_TAG` defaults.

```yaml
name: ydl-prod

services:
  postgres:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 20
    restart: unless-stopped

  redis:
    image: redis:8-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redisdata:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 20
    restart: unless-stopped

  migrate:
    build:
      context: ../api
      target: tools
    image: ydl-api-tools:${IMAGE_TAG:-latest}
    command: ["npx", "prisma", "migrate", "deploy"]
    env_file: .env
    depends_on:
      postgres:
        condition: service_healthy
    restart: "no"

  bootstrap:
    build:
      context: ../api
      target: tools
    image: ydl-api-tools:${IMAGE_TAG:-latest}
    command: ["npx", "tsx", "scripts/bootstrap-prod.ts"]
    env_file: .env
    depends_on:
      migrate:
        condition: service_completed_successfully
    profiles: ["tools"]
    restart: "no"

  api:
    build:
      context: ../api
      target: runtime
    image: ydl-api:${IMAGE_TAG:-latest}
    env_file: .env
    volumes:
      - uploads:/data/uploads
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:3002/api/v1/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 12
    restart: unless-stopped

  web:
    build:
      context: ../frontend
      args:
        API_ORIGIN: http://api:3002
    image: ydl-web:${IMAGE_TAG:-latest}
    environment:
      API_ORIGIN: http://api:3002
    depends_on:
      api:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://localhost:3001/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 12
    restart: unless-stopped

  caddy:
    image: caddy:2-alpine
    environment:
      DOMAIN: ${DOMAIN}
      TLS_EMAIL: ${TLS_EMAIL}
    ports:
      - "${HTTP_PORT:-80}:80"
      - "${HTTPS_PORT:-443}:443"
    volumes:
      - ./${CADDYFILE:-Caddyfile}:/etc/caddy/Caddyfile:ro
      - ./routes.caddy:/etc/caddy/routes.caddy:ro
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      api:
        condition: service_healthy
      web:
        condition: service_healthy
    restart: unless-stopped

volumes:
  pgdata:
  redisdata:
  uploads:
  caddy_data:
  caddy_config:
```

- [ ] **Step 5: Write the environment example**

Create `deploy/.env.prod.example` with:

```
DOMAIN=gym.example.com
TLS_EMAIL=owner@example.com
CADDYFILE=Caddyfile
HTTP_PORT=80
HTTPS_PORT=443
PUBLIC_URL=https://gym.example.com
IMAGE_TAG=latest
POSTGRES_USER=ydl
POSTGRES_PASSWORD=change-me
POSTGRES_DB=ydl
DATABASE_URL=postgresql://ydl:change-me@postgres:5432/ydl?schema=public
REDIS_URL=redis://redis:6379
PORT=3002
REALTIME_ORIGIN=https://gym.example.com
UPLOAD_DIR=/data/uploads
SESSION_COOKIE_SECURE=true
OPENAPI_ENABLED=false
NODE_ENV=production
RAZORPAY_PROVIDER=mock
AI_PROVIDER=mock
SMOKE_EMAIL=owner@example.com
SMOKE_PASSWORD=change-me-to-a-strong-password
BOOTSTRAP_BRANCH_CODE=KALYANPUR
BOOTSTRAP_BRANCH_NAME=619 Fitness Studio
BOOTSTRAP_OWNER_EMAIL=owner@example.com
BOOTSTRAP_OWNER_NAME=Owner
BOOTSTRAP_OWNER_PASSWORD=change-me-to-a-strong-password
BOOTSTRAP_GSTIN=
BOOTSTRAP_CGST_RATE=0
BOOTSTRAP_SGST_RATE=0
BOOTSTRAP_RECEIPT_PREFIX=RCPT
BOOTSTRAP_INVOICE_PREFIX=INV
BOOTSTRAP_SUPPORT_EMAIL=help@example.com
BOOTSTRAP_SUPPORT_PHONE=9876500000
```

- [ ] **Step 6: Validate the build and configuration**

Run:

```bash
docker build -f api/Dockerfile --target runtime -t ydl-api:test api
docker build -f api/Dockerfile --target tools -t ydl-api-tools:test api
docker build -f frontend/Dockerfile -t ydl-web:test frontend
```

Expected: all three builds exit 0.

Run:

```bash
cd deploy
cp .env.prod.example .env
docker compose -f compose.prod.yml --env-file .env config >/dev/null
docker run --rm -e DOMAIN=example.com -e TLS_EMAIL=owner@example.com \
  -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v "$PWD/routes.caddy:/etc/caddy/routes.caddy:ro" \
  caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
rm -f .env
```

Expected: compose config and Caddy validation exit 0.

- [ ] **Step 7: Commit**

```bash
git add api/Dockerfile api/.dockerignore frontend/Dockerfile frontend/.dockerignore frontend/next.config.ts deploy/
git commit -m "feat(deploy): add production images and compose stack"
```

---

### Task 4: Local full-stack rehearsal and smoke

**Files:**
- Create: `deploy/.env.rehearsal.example`
- Create: `deploy/smoke.sh`
- Create: `api/scripts/ws-check.mjs`

**Interfaces:**
- Consumes: Task 3 compose stack and Task 2 bootstrap.
- Produces: `deploy/smoke.sh` with `BASE_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD`, `CURL_OPTS`.
- Produces: `api/scripts/ws-check.mjs` with `BASE_URL`, `SMOKE_EMAIL`, `SMOKE_PASSWORD`, `NODE_TLS_REJECT_UNAUTHORIZED=0` for local TLS.

- [ ] **Step 1: Write the rehearsal environment**

Create `deploy/.env.rehearsal.example` by copying `.env.prod.example` with:

```
DOMAIN=localhost
TLS_EMAIL=
CADDYFILE=Caddyfile.rehearsal
HTTP_PORT=8080
HTTPS_PORT=8443
PUBLIC_URL=https://localhost:8443
REALTIME_ORIGIN=https://localhost:8443
POSTGRES_DB=ydl_rehearsal
DATABASE_URL=postgresql://ydl:change-me@postgres:5432/ydl_rehearsal?schema=public
BOOTSTRAP_OWNER_EMAIL=owner@example.com
BOOTSTRAP_OWNER_PASSWORD=rehearsal-password-123
SMOKE_EMAIL=owner@example.com
SMOKE_PASSWORD=rehearsal-password-123
```

No compose override file is needed: `CADDYFILE` selects the internal-TLS Caddyfile and the
port variables keep 80/443 free.

- [ ] **Step 2: Write the read-only smoke**

Create `deploy/smoke.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:?BASE_URL is required}"
EMAIL="${SMOKE_EMAIL:?SMOKE_EMAIL is required}"
PASSWORD="${SMOKE_PASSWORD:?SMOKE_PASSWORD is required}"
CURL=(curl -fsS ${CURL_OPTS:-})
COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT

"${CURL[@]}" "$BASE/api/v1/health/ready" >/dev/null
CSRF="$("${CURL[@]}" -c "$COOKIE" "$BASE/api/v1/auth/me" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).csrfToken')"
"${CURL[@]}" -b "$COOKIE" -c "$COOKIE" -H "content-type: application/json" -H "x-csrf-token: $CSRF" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" "$BASE/api/v1/auth/login" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/auth/me" | node -e '
  const body = JSON.parse(require("fs").readFileSync(0, "utf8"));
  if (!body.user || body.user.role !== "owner") process.exit(1);
'
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/dashboard?range=today" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/members?limit=1" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/billing/dues?limit=1" >/dev/null
echo "smoke ok"
```

The production smoke is read-only: it never creates a member, payment, or receipt.

- [ ] **Step 3: Write the websocket check**

Create `api/scripts/ws-check.mjs`:

```js
import { io } from "socket.io-client";

const base = process.env.BASE_URL ?? "https://localhost:8443";
const email = process.env.SMOKE_EMAIL;
const password = process.env.SMOKE_PASSWORD;
if (!email || !password) throw new Error("SMOKE_EMAIL and SMOKE_PASSWORD are required");

const me = await fetch(`${base}/api/v1/auth/me`, { headers: { accept: "application/json" } });
const csrf = (await me.json()).csrfToken;
const cookie = me.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
const login = await fetch(`${base}/api/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-csrf-token": csrf, cookie },
  body: JSON.stringify({ email, password })
});
if (!login.ok) throw new Error(`login failed: ${login.status}`);
const session = login.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");

const socket = io(base, {
  path: "/socket.io",
  transports: ["websocket"],
  extraHeaders: { cookie: session },
  rejectUnauthorized: false
});
const timer = setTimeout(() => { console.error("no ready event"); process.exit(1); }, 10_000);
socket.on("ready", () => { clearTimeout(timer); socket.close(); console.log("socket ok"); });
socket.on("connect_error", (error) => { clearTimeout(timer); console.error(error.message); process.exit(1); });
```

`fetch` cookie handling may differ; use the login response's `set-cookie` header. Adjust to the Node 24 API if needed.

- [ ] **Step 4: Start the rehearsal stack**

Run:

```bash
cd deploy
cp .env.rehearsal.example .env
docker compose -f compose.prod.yml --env-file .env up -d postgres redis
docker compose -f compose.prod.yml --env-file .env run --rm migrate
docker compose -f compose.prod.yml --env-file .env run --rm bootstrap
docker compose -f compose.prod.yml --env-file .env up -d api web caddy
```

Expected: all services healthy; `docker compose ps` shows `caddy` on 8080/8443 and no published Postgres/Redis.

- [ ] **Step 5: Run the smoke and security checks**

Run:

```bash
cd deploy
BASE_URL=https://localhost:8443 CURL_OPTS=-k SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 ./smoke.sh
BASE_URL=https://localhost:8443 NODE_TLS_REJECT_UNAUTHORIZED=0 SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 node ../api/scripts/ws-check.mjs
```

Expected: `smoke ok` and `socket ok`.

Run:

```bash
curl -k -i -c /tmp/ydl-cookie -s https://localhost:8443/api/v1/auth/me >/dev/null
curl -k -i -b /tmp/ydl-cookie -c /tmp/ydl-cookie -H 'content-type: application/json' \
  -H "x-csrf-token: $(curl -k -s -b /tmp/ydl-cookie https://localhost:8443/api/v1/auth/me | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).csrfToken')" \
  -d '{"email":"owner@example.com","password":"rehearsal-password-123"}' \
  https://localhost:8443/api/v1/auth/login | grep -i 'set-cookie: ydl_session=.*Secure.*HttpOnly.*SameSite=Lax'
```

Expected: the grep matches.

Run a write without CSRF:

```bash
curl -k -s -o /dev/null -w '%{http_code}\n' -b /tmp/ydl-cookie -X POST https://localhost:8443/api/v1/members \
  -H 'content-type: application/json' -d '{}'
```

Expected: `403`.

- [ ] **Step 6: Record the manual two-tab check**

In the evidence doc, record: second browser tab on `/dashboard`; check in a member in tab one; tab two refreshes; booking a class moves `Booked` from 0 to 1; a mock payment appears in `/billing`; AI Today shows the reminder draft. Use a disposable rehearsal database; do not run this against production.

- [ ] **Step 7: Commit**

```bash
git add deploy/.env.rehearsal.example deploy/smoke.sh api/scripts/ws-check.mjs
git commit -m "feat(deploy): add local production rehearsal and smoke"
```

---

### Task 5: Encrypted backups, restore drill, and alerts

**Files:**
- Create: `deploy/backup.sh`
- Create: `deploy/restore.sh`
- Create: `deploy/healthcheck.sh`

**Interfaces:**
- Consumes: running compose stack and `POSTGRES_USER`, `POSTGRES_DB`, `COMPOSE_FILE`, `ENV_FILE`.
- Produces: `backup.sh` writes `$BACKUP_DIR/ydl-<timestamp>.dump.age` and `uploads-<timestamp>.tar.age` plus `.sha256`; `restore.sh <dump.age> <target-db>` restores into a scratch database.

- [ ] **Step 1: Write the backup script**

Create `deploy/backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
BACKUP_DIR="${BACKUP_DIR:?BACKUP_DIR is required}"
STAMP="$(date -u +%Y-%m-%dT%H%M%S)"
DUMP="$BACKUP_DIR/ydl-$STAMP.dump"
UPLOADS="$BACKUP_DIR/uploads-$STAMP.tar"
mkdir -p "$BACKUP_DIR"

alert() {
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -X POST -H 'content-type: application/json' \
      -d "{\"text\":\"YDL backup failed: $1\"}" "$ALERT_WEBHOOK_URL" >/dev/null || true
  fi
}
trap 'alert "line $LINENO"' ERR

docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  pg_dump -U "${POSTGRES_USER:?}" -Fc "${POSTGRES_DB:?}" > "$DUMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T api \
  tar -C /data -cf - uploads > "$UPLOADS"

sha256sum "$DUMP" "$UPLOADS" > "$BACKUP_DIR/SHA256SUMS-$STAMP"
age -r "${BACKUP_AGE_RECIPIENT:?}" -o "$DUMP.age" "$DUMP"
age -r "$BACKUP_AGE_RECIPIENT" -o "$UPLOADS.age" "$UPLOADS"
rm -f "$DUMP" "$UPLOADS"

find "$BACKUP_DIR" -type f -mtime +14 -delete

if [[ -n "${BACKUP_REMOTE:-}" ]]; then
  rsync -a "$BACKUP_DIR/" "$BACKUP_REMOTE/"
fi

if [[ -n "${BACKUP_PING_URL:-}" ]]; then
  curl -fsS -m 10 "$BACKUP_PING_URL" >/dev/null
fi
echo "backup ok: $STAMP"
```

- [ ] **Step 2: Write the restore script**

Create `deploy/restore.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
DUMP="${1:?usage: restore.sh <dump.age> <target-db>}"
TARGET="${2:?usage: restore.sh <dump.age> <target-db>}"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT
age -d -i "${BACKUP_AGE_IDENTITY:?}" -o "$TMP" "$DUMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$TARGET\";"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  psql -U "$POSTGRES_USER" -d postgres -c "CREATE DATABASE \"$TARGET\";"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  pg_restore -U "$POSTGRES_USER" -d "$TARGET" < "$TMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$TARGET" -c 'SELECT count(*) FROM clients; SELECT count(*) FROM payments;'
echo "restore ok: $TARGET"
```

Add a check that refuses `TARGET` equal to `POSTGRES_DB`:

```bash
if [[ "$TARGET" == "${POSTGRES_DB:?}" ]]; then
  echo "refusing to restore over the live database: $TARGET" >&2
  exit 1
fi
```

- [ ] **Step 3: Write the disk alert**

Create `deploy/healthcheck.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
THRESHOLD="${DISK_THRESHOLD:-80}"
USE="$(df -P "${DATA_PATH:-/}" | awk 'NR==2 {gsub("%","",$5); print $5}')"
if (( USE >= THRESHOLD )); then
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -X POST -H 'content-type: application/json' \
      -d "{\"text\":\"YDL disk at ${USE}% on ${DATA_PATH:-/}\"}" "$ALERT_WEBHOOK_URL" >/dev/null
  fi
  echo "disk ${USE}% >= ${THRESHOLD}%"
  exit 1
fi
echo "disk ok: ${USE}%"
```

- [ ] **Step 4: Run the scripts locally**

Download `age` for the rehearsal if it is not installed:

```bash
mkdir -p /tmp/opencode/phase5/bin
curl -fsSL https://github.com/FiloSottile/age/releases/download/v1.1.1/age-v1.1.1-linux-amd64.tar.gz \
  | tar -xz -C /tmp/opencode/phase5
export PATH="/tmp/opencode/phase5/age:$PATH"
age-keygen -o /tmp/opencode/phase5/key.txt
```

Run the backup against the rehearsal stack. Seed the disposable rehearsal database
first so the restore check has rows to count:

```bash
cd deploy
docker compose -f compose.prod.yml --env-file .env run --rm --entrypoint npx migrate tsx prisma/seed.ts
export BACKUP_DIR=/tmp/opencode/phase5/backups
export BACKUP_AGE_RECIPIENT="$(grep '^# public key:' /tmp/opencode/phase5/key.txt | awk '{print $4}')"
export COMPOSE_FILE=compose.prod.yml
export ENV_FILE=.env
export POSTGRES_USER=ydl POSTGRES_DB=ydl_rehearsal
./backup.sh
ls -l "$BACKUP_DIR"/*.age
```

Run the restore into a scratch database:

```bash
export BACKUP_AGE_IDENTITY=/tmp/opencode/phase5/key.txt
./restore.sh "$BACKUP_DIR"/ydl-*.dump.age ydl_restore_check
```

Expected: `restore ok: ydl_restore_check` and non-zero client/payment counts.

Run `bash -n` and `shellcheck` on all three scripts.

- [ ] **Step 5: Commit**

```bash
git add deploy/backup.sh deploy/restore.sh deploy/healthcheck.sh
git commit -m "feat(deploy): add encrypted backups and restore drill"
```

---

### Task 6: Deploy and rollback

**Files:**
- Create: `deploy/deploy.sh`
- Create: `deploy/rollback.sh`

**Interfaces:**
- Consumes: Task 3 compose stack, Task 4 smoke.
- Produces: `deploy.sh` builds and tags `IMAGE_TAG`, writes `releases/current` and `releases/previous`; `rollback.sh` switches to the previous tag and smokes.

- [ ] **Step 1: Write the deploy script**

Create `deploy/deploy.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
PUBLIC_URL="${PUBLIC_URL:-}"
set -a; . "$ENV_FILE"; set +a
PUBLIC_URL="${PUBLIC_URL:-https://${DOMAIN}}"
CURL=(curl -fsS ${CURL_OPTS:-})

if [[ "${SKIP_SYNC:-0}" != "1" ]]; then
  if git remote | grep -q .; then git pull --ff-only; else echo "no git remote; rsync the tree before deploying"; exit 1; fi
fi

IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD)}"
mkdir -p releases
if [[ -f releases/current ]]; then cp releases/current releases/previous; fi
echo "$IMAGE_TAG" > releases/current

IMAGE_TAG="$IMAGE_TAG" docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build --pull
IMAGE_TAG="$IMAGE_TAG" docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d

ready=0
for _ in $(seq 1 60); do
  if "${CURL[@]}" "$PUBLIC_URL/api/v1/health/ready" >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then echo "health check timed out: $PUBLIC_URL" >&2; exit 1; fi
BASE_URL="$PUBLIC_URL" SMOKE_EMAIL="${SMOKE_EMAIL:?}" SMOKE_PASSWORD="${SMOKE_PASSWORD:?}" ./smoke.sh
echo "deploy ok: $IMAGE_TAG"
```

- [ ] **Step 2: Write the rollback script**

Create `deploy/rollback.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
PREVIOUS="${1:-$(cat releases/previous)}"
set -a; . "$ENV_FILE"; set +a
PUBLIC_URL="${PUBLIC_URL:-https://${DOMAIN}}"
CURL=(curl -fsS ${CURL_OPTS:-})

IMAGE_TAG="$PREVIOUS" docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d
ready=0
for _ in $(seq 1 60); do
  if "${CURL[@]}" "$PUBLIC_URL/api/v1/health/ready" >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then echo "health check timed out: $PUBLIC_URL" >&2; exit 1; fi
BASE_URL="$PUBLIC_URL" SMOKE_EMAIL="${SMOKE_EMAIL:?}" SMOKE_PASSWORD="${SMOKE_PASSWORD:?}" ./smoke.sh
echo "rollback ok: $PREVIOUS"
```

- [ ] **Step 3: Verify locally**

Run `bash -n deploy/deploy.sh deploy/rollback.sh` and `shellcheck deploy/deploy.sh deploy/rollback.sh`.

In the rehearsal stack, build two tags and exercise rollback:

```bash
cd deploy
SKIP_SYNC=1 IMAGE_TAG=rehearsal-a CURL_OPTS=-k SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 ./deploy.sh
SKIP_SYNC=1 IMAGE_TAG=rehearsal-b CURL_OPTS=-k SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 ./deploy.sh
CURL_OPTS=-k SMOKE_EMAIL=owner@example.com SMOKE_PASSWORD=rehearsal-password-123 ./rollback.sh rehearsal-a
```

Expected: both deploys and the rollback print `ok`. `PUBLIC_URL` comes from `.env`.

- [ ] **Step 4: Commit**

```bash
git add deploy/deploy.sh deploy/rollback.sh
git commit -m "feat(deploy): add deploy and rollback scripts"
```

---

### Task 7: Launch runbook and evidence

**Files:**
- Create: `docs/runbooks/production-launch.md`
- Create: `docs/superpowers/plans/2026-12-01-phase-5-evidence.md`

**Interfaces:**
- Consumes: every earlier task.
- Produces: the operator runbook and the local rehearsal evidence.

- [ ] **Step 1: Write the runbook**

Cover, in order:

1. Owner inputs: VPS, domain/DNS, TLS email, `age` key, alert URLs, owner credentials, GSTIN/rates/prefixes, catalog data, payments/AI decision, git remote or rsync.
2. Provision: Ubuntu 24.04, Docker + Compose, `age`, firewall 22/80/443, deploy user, checkout, `.env` 0600.
3. First start: Postgres/Redis, `migrate`, `bootstrap:prod`, API/web/Caddy.
4. Rehearsal: full financial flow in the local stack, two-tab websocket check.
5. Production checks: HTTPS, redirect, secure cookie, CSRF 403, owner login, read-only dashboard/members/billing, socket `ready`, health.
6. Owner setup: real plans/services/batches/classes, GSTIN and receipt settings.
7. Backups: encrypted backup, scratch restore, rollback drill before the first write.
8. Launch and 24-hour monitoring.
9. Legacy decommission after 14 days.
10. Stop conditions and the Phase 0 reopening rule.

- [ ] **Step 2: Write the evidence**

Record:
- Date, commit SHA, Docker/Compose/Caddy versions.
- Image build results, compose config, Caddy validation.
- Rehearsal stack health, smoke, socket check, secure cookie, CSRF.
- Backup and restore results with checksums (no secrets).
- Deploy/rollback results.
- Manual two-tab observations.
- Known limits: no VPS/domain yet, mock payments/AI unless keys, one API instance, no live Razorpay, legacy untouched.

- [ ] **Step 3: Run the final gates**

Run: `cd api && npm test` (full suite) and `cd api && npm run build && npm run lint && npm run check:schema`.
Run: `cd frontend && npm run typecheck && npm run lint && npm run build`.
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add docs/runbooks/production-launch.md docs/superpowers/plans/2026-12-01-phase-5-evidence.md
git commit -m "docs(phase-5): add launch runbook and rehearsal evidence"
```

# Phase 0 — Foundation, Migration, and Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the NestJS + Postgres + Redis foundation, port the session-auth contract, migrate a production SQLite snapshot into Postgres with a validation report, and wire the Next shell to the new API.

**Architecture:** A separate `api/` npm package (ESM, NestJS 12, Prisma 7) serves `/api/v1` on port 3002. Postgres 17 + pgvector and Redis 8 run in Compose. The legacy Express app stays untouched in production except for a maintenance-mode switch and a backup script. The Next app keeps its existing data layer and switches its rewrite target to the new API.

**Tech Stack:** Node 24.22.2, npm 11.19.1, NestJS 12.4.0, Prisma 7.10.1, Postgres 17 + pgvector, Redis 8, Vitest 5.1.0, Supertest 7.3.2, TypeScript 5.9.3, Zod 4.6.7, Next.js 16.4.5, React 19.3.1.

**Spec:** `docs/superpowers/specs/2026-11-08-backend-modernization-design.md`

**Phase split:** This plan covers Phase 0 only. Phases 1–5 each get their own plan after Phase 0 exits, because each phase must produce working, testable software on its own. Do not build member, billing, class, AI, or payment screens in this plan except the navigation shell and placeholder route.

## Global Constraints

- Node 24.22.2, npm 11.19.1, Docker 29.9.3, Compose v5.7.0.
- Pin the exact versions in this plan. Do not use `latest` or floating ranges for the new `api/` package.
- `api/` is a separate npm package with its own lockfile. Do not add npm workspaces.
- API base path is `/api/v1`. Error envelope is exactly `{ "error": { "code": string, "message": string, "fields"?: Record<string, string> } }`.
- Session cookie name is `ydl_session`; CSRF header is `x-csrf-token`.
- Money is integer paise. Date-only values are ISO `YYYY-MM-DD`; timestamps are `timestamptz`; display timezone is `Asia/Kolkata`.
- No Prisma enums for status fields. Use strings plus service-level validation.
- Every query is branch-scoped from the session, never from the request body.
- The production SQLite snapshot is the only data source. The checked-in `backend/data/ydl.sqlite` is synthetic and is used only as a test fixture.
- Legacy tables keep their names; new tables are additive. All 64 legacy tables and the 6 new tables in this plan must exist after the initial migration.
- The legacy app must not gain feature work. The only legacy changes are the maintenance switch and the backup script.

## Review Focus

These are the failure modes no happy-path test covers. Each is pinned to the task that owns the code.

1. **A production write slips through during the cutover freeze.** A non-GET request must return `503 MAINTENANCE` before any handler or database write runs; a GET must still render. Task 1.
2. **A SQLite backup misses committed WAL data.** The backup must use `VACUUM INTO` and survive an integrity check plus a row-count comparison. Task 1.
3. **The Prisma schema silently drops a legacy table or column.** A static check compares the migrated legacy schema, including the nine columns `backend/src/db.js` adds with `ALTER TABLE` at runtime, against the Prisma models. Task 3.
4. **Login and CSRF drift from the existing Next frontend contract.** The five legacy auth API tests are ported verbatim, plus the scrypt-to-Argon2id upgrade. Task 6.
5. **Migration changes money or duplicates receipt numbers.** The report asserts source and target totals, duplicate receipt/invoice numbers, and the next numbering suffix. Task 9.
6. **Member files become public or 404.** Paths are rewritten to `storage_key`, missing files are listed, and the legacy public routes are not mounted. Tasks 8 and 9.

---

## Task 1: Legacy freeze switch and WAL-safe backup

**Files:**
- Create: `backend/src/maintenance.js`
- Modify: `backend/src/app.js` (after `app.use(express.json({ limit: "1mb" }));`)
- Create: `backend/scripts/backup-sqlite.js`
- Test: `backend/tests/maintenance.test.js`, `backend/tests/backup.test.js`

**Interfaces:**
- Produces: `maintenanceMode(env = process.env)` → Express middleware that returns `503` with code `MAINTENANCE` for any method other than `GET`, `HEAD`, `OPTIONS`.
- Produces: `backupDatabase(sourcePath: string, targetPath: string): { integrity: string; clients: number }`. Uses `VACUUM INTO`, opens the target read-only, and returns the integrity check plus a row count.

- [ ] **Step 1: Write the failing maintenance test**

```js
// backend/tests/maintenance.test.js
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test backend/tests/maintenance.test.js`
Expected: FAIL because `POST /api/v1/auth/login` currently reaches CSRF and returns `403`.

- [ ] **Step 3: Implement the middleware**

```js
// backend/src/maintenance.js
export function maintenanceMode(env = process.env) {
  return (req, res, next) => {
    if (env.MAINTENANCE_MODE !== "1") return next();
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    return res.status(503).json({
      error: {
        code: "MAINTENANCE",
        message: "Writes are paused for the migration. Try again shortly."
      }
    });
  };
}
```

Mount it in `backend/src/app.js` immediately after the JSON body parser and before `sessionMiddleware(db)`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test backend/tests/maintenance.test.js`
Expected: PASS.

- [ ] **Step 5: Write the failing backup test**

```js
// backend/tests/backup.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDb, migrate } from "../src/db.js";
import { seedBase } from "../src/seed.js";
import { backupDatabase } from "../scripts/backup-sqlite.js";

test("VACUUM INTO backup reads committed WAL data", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ydl-backup-"));
  const source = path.join(dir, "source.sqlite");
  const target = path.join(dir, "backup.sqlite");
  const db = createDb(source);
  migrate(db);
  seedBase(db, { today: "2026-11-05" });
  const expected = db.prepare("SELECT COUNT(*) AS n FROM clients").get().n;

  // Keep the source connection open so the backup must read through the WAL.
  const result = backupDatabase(source, target);
  db.close();

  assert.equal(result.integrity, "ok");
  assert.equal(result.clients, expected);
  assert.ok(fs.statSync(target).size > 0);
});
```

- [ ] **Step 6: Run it to verify it fails**

Run: `node --test backend/tests/backup.test.js`
Expected: FAIL because `backupDatabase` does not exist.

- [ ] **Step 7: Implement the backup script**

```js
// backend/scripts/backup-sqlite.js
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function backupDatabase(sourcePath, targetPath) {
  if (fs.existsSync(targetPath)) throw new Error(`Backup target already exists: ${targetPath}`);
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  source.exec(`VACUUM INTO '${targetPath.replaceAll("'", "''")}'`);
  source.close();

  const target = new DatabaseSync(targetPath, { readOnly: true });
  const integrity = target.prepare("PRAGMA integrity_check").get().integrity_check;
  const clients = target.prepare("SELECT COUNT(*) AS n FROM clients").get().n;
  target.close();
  return { integrity, clients };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [source, target] = process.argv.slice(2);
  if (!source || !target) {
    console.error("Usage: node backend/scripts/backup-sqlite.js <source.sqlite> <target.sqlite>");
    process.exit(1);
  }
  console.log(backupDatabase(source, target));
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `node --test backend/tests/backup.test.js`
Expected: PASS.

- [ ] **Step 9: Run the full legacy suite**

Run: `npm test`
Expected: all existing tests plus the two new files pass.

- [ ] **Step 10: Commit**

```bash
git add backend/src/maintenance.js backend/src/app.js backend/scripts/backup-sqlite.js backend/tests/maintenance.test.js backend/tests/backup.test.js
git commit -m "feat(legacy): add maintenance switch and WAL-safe backup"
```

---

## Task 2: Compose services, API scaffold, and health endpoints

**Files:**
- Create: `docker-compose.yml`
- Create: `docker/postgres/init.sql`
- Modify: `.gitignore` (add `api/src/generated/` and `uploads/`)
- Create: `api/package.json`, `api/tsconfig.json`, `api/tsconfig.build.json`, `api/nest-cli.json`, `api/eslint.config.js`, `api/vitest.config.ts`, `api/.env.example`
- Create: `api/prisma/schema.prisma` (bootstrap generator, datasource, and `Branch` model; Task 3 completes it)
- Create: `api/src/main.ts`, `api/src/app.module.ts`, `api/src/config/env.ts`
- Create: `api/src/db/prisma.service.ts`, `api/src/db/redis.service.ts`
- Create: `api/src/health/health.controller.ts`, `api/src/health/health.service.ts`, `api/src/health/health.module.ts`
- Test: `api/test/health.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /api/v1/health/live` → `200 { status: "ok" }`.
- Produces: `GET /api/v1/health/ready` → `200 { status: "ok", database: true, redis: true }`, or `503 { status: "error", database: boolean, redis: boolean }`.
- Produces: `PrismaService` with `$queryRaw`, and `RedisService` with `ping()`, `incr(key)`, `expire(key, seconds)`, `get(key)`, `del(key)`.
- Produces: `loadEnv()` → `{ DATABASE_URL: string; REDIS_URL: string; PORT: number; SESSION_COOKIE_SECURE: boolean; OPENAPI_ENABLED: boolean }`.

- [ ] **Step 1: Create the package manifest**

Use these exact versions:

```json
{
  "name": "ydl-api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "nest build",
    "start": "node dist/main.js",
    "start:dev": "nest start --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint src test",
    "db:generate": "prisma generate",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:seed": "prisma db seed",
    "check:schema": "tsx scripts/check-schema.ts",
    "openapi:generate": "tsx scripts/generate-openapi.ts"
  },
  "dependencies": {
    "@nestjs/common": "12.4.0",
    "@nestjs/config": "12.1.1",
    "@nestjs/core": "12.4.0",
    "@nestjs/platform-express": "12.4.0",
    "@nestjs/swagger": "12.1.1",
    "@prisma/adapter-pg": "7.10.1",
    "@prisma/client": "7.10.1",
    "argon2": "0.45.2",
    "cookie-parser": "1.4.7",
    "dotenv": "18.0.9",
    "ioredis": "6.0.0",
    "pg": "8.23.1",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@nestjs/cli": "12.0.12",
    "@nestjs/schematics": "12.0.13",
    "@nestjs/testing": "12.4.0",
    "@swc/core": "1.16.22",
    "@types/cookie-parser": "1.4.10",
    "@types/express": "5.0.6",
    "@types/node": "24.19.2",
    "@types/pg": "8.23.1",
    "@types/supertest": "7.2.1",
    "eslint": "10.14.0",
    "openapi-typescript": "7.13.0",
    "prisma": "7.10.1",
    "supertest": "7.3.2",
    "tsx": "4.23.15",
    "typescript": "5.9.3",
    "typescript-eslint": "8.72.1",
    "unplugin-swc": "2.0.0",
    "vite": "8.3.6",
    "vitest": "5.1.0"
  }
}
```

- [ ] **Step 2: Install, add the bootstrap Prisma schema, and generate the client**

Create `api/prisma/schema.prisma` with the `prisma-client` generator (`output = "../src/generated/prisma"`), an empty `datasource db { provider = "postgresql" }` block (Task 3 adds the URL via `prisma.config.ts`), and a three-field `Branch` model (`id`, `name`, `code @unique`) mapped to `branches`. Task 3 replaces it with the complete schema. Add `api/src/generated/` and `uploads/` to `.gitignore`. Then run:

Run: `npm --prefix api install && npm --prefix api run db:generate`
Expected: lockfile created, no peer errors, and `api/src/generated/prisma/client.ts` exists. The generated client must exist before `PrismaService` can import it in Step 9.

- [ ] **Step 3: Write the Compose file**

```yaml
# docker-compose.yml
services:
  postgres:
    image: pgvector/pgvector:pg17
    profiles: ["dev"]
    environment:
      POSTGRES_USER: ydl
      POSTGRES_PASSWORD: ydl
      POSTGRES_DB: ydl
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./docker/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ydl -d ydl"]
      interval: 5s
      timeout: 3s
      retries: 10

  redis:
    image: redis:8-alpine
    profiles: ["dev"]
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  pgdata:
```

```sql
-- docker/postgres/init.sql
CREATE DATABASE ydl_test;
```

- [ ] **Step 4: Add the environment template**

```bash
# api/.env.example
DATABASE_URL=postgresql://ydl:ydl@localhost:5432/ydl?schema=public
TEST_DATABASE_URL=postgresql://ydl:ydl@localhost:5432/ydl_test?schema=public
REDIS_URL=redis://localhost:6379
PORT=3002
SESSION_COOKIE_SECURE=false
OPENAPI_ENABLED=true
UPLOAD_DIR=../uploads
```

- [ ] **Step 5: Write the TypeScript, lint, and test config**

`api/tsconfig.json` must set `"module": "nodenext"`, `"moduleResolution": "nodenext"`, `"target": "ES2023"`, `"strict": true`, `"experimentalDecorators": true`, `"emitDecoratorMetadata": true`, `"esModuleInterop": true`, `"skipLibCheck": true`, `"outDir": "./dist"`, and `"types": ["node", "vitest/globals"]`. `api/tsconfig.build.json` excludes `test` and `scripts`. `api/nest-cli.json` points `sourceRoot` at `src`.

`api/eslint.config.js` uses the `typescript-eslint` flat config:

```js
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "src/generated", "openapi.json"] },
  ...tseslint.configs.recommended
);
```

`api/vitest.config.ts` must use the SWC plugin; Vitest's default esbuild transform drops `emitDecoratorMetadata`, and Nest cannot resolve constructor dependencies without it:

```ts
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 30000
  }
});
```

Do not add `globalSetup` here: the Prisma schema does not exist until Task 3, and the database setup lands in Task 4 with the first test that needs Postgres.

- [ ] **Step 6: Create the local environment file**

Run: `cp api/.env.example api/.env`
Expected: `api/.env` exists and is ignored by git. Edit `UPLOAD_DIR` to an absolute path only when the default `../uploads` is not desired.

- [ ] **Step 7: Write the failing health test**

```ts
// api/test/health.e2e-spec.ts
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/db/prisma.service.js";
import { RedisService } from "../src/db/redis.service.js";

describe("health", () => {
  let app: INestApplication;

  async function boot(dbOk = true, redisOk = true) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: vi.fn().mockImplementation(() => (dbOk ? Promise.resolve([{ ok: 1 }]) : Promise.reject(new Error("db down")))) })
      .overrideProvider(RedisService)
      .useValue({ ping: vi.fn().mockImplementation(() => (redisOk ? Promise.resolve("PONG") : Promise.reject(new Error("redis down")))) })
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  }

  afterEach(async () => app?.close());

  it("returns live", async () => {
    await boot();
    await request(app.getHttpServer()).get("/api/v1/health/live").expect(200, { status: "ok" });
  });

  it("returns ready when both dependencies answer", async () => {
    await boot();
    await request(app.getHttpServer()).get("/api/v1/health/ready").expect(200, {
      status: "ok",
      database: true,
      redis: true
    });
  });

  it("returns 503 when the database is down", async () => {
    await boot(false, true);
    const res = await request(app.getHttpServer()).get("/api/v1/health/ready").expect(503);
    expect(res.body).toMatchObject({ status: "error", database: false, redis: true });
  });
});
```

- [ ] **Step 8: Run it to verify it fails**

Run: `npm --prefix api test -- health.e2e-spec`
Expected: FAIL because `AppModule` and the health files do not exist.

- [ ] **Step 9: Implement the bootstrap, env, Prisma, Redis, and health**

`api/src/main.ts` creates the Nest app, sets the global prefix `api/v1`, enables cookie parsing and shutdown hooks, and listens on `PORT` (default 3002). `api/src/config/env.ts` starts with `import "dotenv/config"` so tests that import `AppModule` directly still read `api/.env`, validates the environment with Zod, and fails fast on a missing `DATABASE_URL` or `REDIS_URL`. `PrismaService` constructs `PrismaClient` with `new PrismaPg({ connectionString })` and calls `$disconnect()` in `onModuleDestroy`. `RedisService` wraps `ioredis` and calls `quit()` in `onModuleDestroy`; otherwise the OpenAPI script and tests cannot exit. `HealthService` runs `SELECT 1` and `PING`.

- [ ] **Step 10: Run the health test and build**

Run: `npm --prefix api test -- health.e2e-spec && npm --prefix api run build`
Expected: PASS and a clean build.

- [ ] **Step 11: Start Compose and verify both services**

Run: `docker compose --profile dev up -d postgres redis && docker compose --profile dev ps`
Expected: both healthy. Run `docker compose --profile dev exec postgres psql -U ydl -d ydl -c 'select 1'` and `docker compose --profile dev exec redis redis-cli ping`; expect `1` and `PONG`. If `ydl_test` is missing, the volume predates `docker/postgres/init.sql`; recreate it with `docker compose --profile dev down -v` (development data only), then start again.

- [ ] **Step 12: Commit**

```bash
git add .gitignore docker-compose.yml docker/postgres/init.sql api/package.json api/package-lock.json api/prisma/schema.prisma api/tsconfig.json api/tsconfig.build.json api/nest-cli.json api/eslint.config.js api/vitest.config.ts api/.env.example api/src api/test
git commit -m "feat(api): scaffold NestJS service with Postgres and Redis health checks"
```

---

## Task 3: Prisma schema for every legacy table and the six additions

**Files:**
- Modify: `api/prisma/schema.prisma` (bootstrap model from Task 2)
- Create: `api/prisma.config.ts`
- Create: `api/scripts/check-schema.ts`
- Modify: `api/package.json` (add `check:schema`, `db:*` scripts if not already present)
- Test: `api/scripts/check-schema.ts` is the test; it exits non-zero on drift.

**Interfaces:**
- Produces: Prisma models for all 64 tables in `backend/db/schema.sql`.
- Produces: new models `UserBranch`, `StaffTask`, `WebhookEvent`, `GatewaySubscription`, `AiRun`, `AiInsight`.
- Produces: new columns `User.clientId`, `Document.storageKey`, `Payment.gatewayPaymentId`, `Payment.gatewayOrderId`, `Payment.gatewaySubscriptionId`, `Payment.gatewayStatus`, `Payment.gatewayFeePaise`, `MembershipPlan.gatewayPlanId`.
- Produces: `prisma.config.ts` with `schema`, `migrations.path`, and `datasource.url` from `DATABASE_URL`.

- [ ] **Step 1: Write the schema checker first**

`api/scripts/check-schema.ts` imports `createDb` and `migrate` from `../../backend/src/db.js` (add `// @ts-expect-error` on the import; the legacy module has no types), opens an in-memory database, runs `migrate(db)`, then reads the real table and column names from `sqlite_master` and `PRAGMA table_info(<table>)`. This includes the nine columns that `backend/src/db.js` adds with `ALTER TABLE` at runtime, which a parser of `backend/db/schema.sql` alone would miss. It reads `api/prisma/schema.prisma`, builds a map of `@@map("table")` → fields with `@map("column")` or their field names, prints every missing table and missing column, and exits `1`. It ignores the six new tables and new columns that have no source column. Close the in-memory database before exiting.

Run: `npm --prefix api run check:schema`
Expected: FAIL with 63 missing legacy tables and missing columns on `branches` (Task 2 created a three-field bootstrap model).

- [ ] **Step 2: Complete the Prisma schema**

Extend the bootstrap `Branch` model and translate the other 63 tables in `backend/db/schema.sql` with these rules:

- `Int @id @default(autoincrement())`.
- `INTEGER` → `Int`; nullable columns add `?`.
- `TEXT` → `String`; `TEXT NOT NULL DEFAULT ''` → `String @default("")`.
- SQLite booleans (`INTEGER NOT NULL DEFAULT 0/1`) → `Boolean @default(false/true)`. Only map columns that are actually flags (`active`, `is_active`, `show_in_app`, `deduct_absent`, `allow_*`, `visible`); counters, sort orders, session counts, and money stay `Int`.
- `REAL`/money columns stay `Int` because the source stores paise.
- Date-only columns (`dob`, `start_date`, `end_date`, `due_date`, `date`, `from_date`, `to_date`, `month`, `paid_at` where it is a date, etc.) → `DateTime @db.Date`; timestamps (`created_at`, `updated_at`, `sent_at`, `expires_at`, `linked_at`) → `DateTime @db.Timestamptz(6)`.
- JSON text columns (`permissions_json`, `settings_json`, `categories_json`, `rules`, etc.) → `Json` only where the source always stores valid JSON; otherwise keep `String` and validate in services. When in doubt, keep `String`.
- Use `@map("snake_case")` on every field whose name differs from the column. Use `@@map("snake_case")` on every model.
- Add `@relation` fields for every `REFERENCES` clause, with `onDelete` matching the source. Do not add relation fields just to satisfy Prisma if the source has no FK.
- Add `@@index` for every source `CREATE INDEX`.
- Add `@@unique` for every source `UNIQUE`.
- `backend/db/schema.sql:324` has a **partial** unique index, `CREATE UNIQUE INDEX idx_attendance_open ON attendance(client_id) WHERE checkout_at IS NULL`. Prisma cannot express it. Do **not** add a full `@@unique` on `Attendance.clientId` (that would allow only one attendance row per client ever). Add the partial index to the initial migration SQL by hand in Step 5.
- Apply `@default(now())` wherever the source default is `datetime('now')`.
- Add the six new models and the new columns exactly as named above.

The six new models:

```prisma
model UserBranch {
  id        Int      @id @default(autoincrement())
  userId    Int      @map("user_id")
  branchId  Int      @map("branch_id")
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  branch    Branch   @relation(fields: [branchId], references: [id], onDelete: Cascade)
  @@unique([userId, branchId])
  @@map("user_branches")
}

model StaffTask {
  id          Int      @id @default(autoincrement())
  branchId    Int      @map("branch_id")
  clientId    Int?     @map("client_id")
  assignedTo  Int?     @map("assigned_to")
  kind        String
  title       String
  body        String?
  status      String   @default("open")
  dueDate     DateTime? @map("due_date") @db.Date
  metadata    Json?
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)
  @@index([branchId, status])
  @@map("staff_tasks")
}
```

`WebhookEvent` needs `id`, `gateway`, `eventId` (`@unique`), `eventType`, `payload Json`, `status` default `received`, `createdAt`, `processedAt`. `GatewaySubscription` needs `id`, `gatewaySubscriptionId` (`@unique`), `clientId`, `planId`, `status`, `currentStart`, `currentEnd`, `createdAt`, `updatedAt`. `AiRun` needs `id`, `branchId`, `userId`, `kind`, `context Json`, `output String?`, `promptTokens`, `completionTokens`, `latencyMs`, `status`, `createdAt`. `AiInsight` needs `id`, `branchId`, `kind`, `forDate @db.Date`, `payload Json`, `createdAt`, and `@@unique([branchId, kind, forDate])`.

- [ ] **Step 3: Run the schema checker**

Run: `npm --prefix api run check:schema`
Expected: PASS, printing `64 legacy tables checked`.

- [ ] **Step 4: Write `prisma.config.ts`**

```ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: env("DATABASE_URL") }
});
```

- [ ] **Step 5: Generate the client and the initial migration**

Run: `npm --prefix api run db:generate && npm --prefix api run db:migrate -- --create-only --name init`
Expected: `prisma/migrations/<timestamp>_init/migration.sql` is created but not applied. Append the partial index that Prisma cannot model:

```sql
CREATE UNIQUE INDEX "idx_attendance_open" ON "attendance"("client_id") WHERE "checkout_at" IS NULL;
```

Then apply it with `npm --prefix api run db:migrate`. Expected: the migration applies cleanly.

- [ ] **Step 6: Verify the migrated table count**

Run: `docker compose --profile dev exec postgres psql -U ydl -d ydl -tAc "select count(*) from information_schema.tables where table_schema='public' and table_name <> '_prisma_migrations'"`
Expected: `70` (64 legacy + 6 new; `_prisma_migrations` is excluded).

- [ ] **Step 7: Commit**

```bash
git add api/prisma api/scripts/check-schema.ts api/package.json api/package-lock.json
git commit -m "feat(api): add Prisma schema for all legacy tables"
```

---

## Task 4: Password compatibility and the development seed

**Files:**
- Create: `api/src/auth/password.ts`
- Create: `api/prisma/seed.ts`
- Test: `api/test/password.spec.ts`, `api/test/seed.e2e-spec.ts`
- Create: `api/test/helpers/db.ts`, `api/test/helpers/test-app.ts`, `api/test/global-setup.ts`
- Modify: `api/vitest.config.ts`, `api/prisma.config.ts` (add the seed command)

**Interfaces:**
- Produces: `hashScrypt(password: string): string` → `scrypt$<salt-hex>$<hash-hex>`, 64-byte key.
- Produces: `verifyScrypt(password: string, stored: string): boolean`.
- Produces: `hashArgon2(password: string): Promise<string>` and `verifyArgon2(hash: string, password: string): Promise<boolean>`.
- Produces: `createTestApp()` → `{ app, prisma, close() }` with a real Postgres test database.
- Produces: `resetDb(prisma)` → truncates every public table with `RESTART IDENTITY CASCADE`.

- [ ] **Step 1: Write the failing password test**

```ts
// api/test/password.spec.ts
import { describe, expect, it } from "vitest";
import { hashArgon2, hashScrypt, verifyArgon2, verifyScrypt } from "../src/auth/password.js";

describe("password compatibility", () => {
  it("verifies the legacy scrypt format", () => {
    const stored = hashScrypt("admin123");
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyScrypt("admin123", stored)).toBe(true);
    expect(verifyScrypt("wrong", stored)).toBe(false);
  });

  it("round-trips argon2id", async () => {
    const stored = await hashArgon2("admin123");
    expect(stored.startsWith("$argon2id$")).toBe(true);
    expect(await verifyArgon2(stored, "admin123")).toBe(true);
    expect(await verifyArgon2(stored, "wrong")).toBe(false);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- password.spec`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement `password.ts`**

Use `node:crypto` `scryptSync` with a 16-byte random hex salt and a 64-byte key; use `timingSafeEqual`. Use `argon2` with `{ type: argon2.argon2id }` for the modern format.

- [ ] **Step 4: Run the password test**

Run: `npm --prefix api test -- password.spec`
Expected: PASS.

- [ ] **Step 5: Write the failing seed test**

```ts
// api/test/seed.e2e-spec.ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createTestApp } from "./helpers/test-app.js";
import { resetDb } from "./helpers/db.js";

describe("seed", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    execFileSync("npm", ["run", "db:seed"], { cwd: new URL("..", import.meta.url), env: process.env, stdio: "pipe" });
  });

  afterAll(async () => ctx.close());

  it("creates the demo owner and branch", async () => {
    const owner = await ctx.prisma.user.findUnique({ where: { email: "admin@ydl.local" } });
    expect(owner?.role).toBe("owner");
    expect(owner?.passwordHash.startsWith("scrypt$")).toBe(true);
    const branch = await ctx.prisma.branch.findUnique({ where: { code: "KALYANPUR" } });
    expect(branch?.name).toBe("619 Fitness Studio (Kalyanpur)");
  });

  it("is idempotent", async () => {
    const before = await ctx.prisma.user.count();
    execFileSync("npm", ["run", "db:seed"], { cwd: new URL("..", import.meta.url), env: process.env, stdio: "pipe" });
    expect(await ctx.prisma.user.count()).toBe(before);
  });
});
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npm --prefix api test -- seed.e2e-spec`
Expected: FAIL because the seed and test helpers do not exist.

- [ ] **Step 7: Implement the test helpers and seed**

`api/test/helpers/test-app.ts` builds `AppModule` with `Test.createTestingModule`, applies the same global prefix and cookie parser as `main.ts`, and returns the app plus the real `PrismaService`. `api/test/helpers/db.ts` truncates every table returned by `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`; truncating the migration history would break the next `migrate deploy`.

Add `seed: "tsx prisma/seed.ts"` to the `migrations` block in `api/prisma.config.ts` so `prisma db seed` can find the script. `api/prisma/seed.ts` upserts, in order: one branch (`code: "KALYANPUR"`, name `619 Fitness Studio (Kalyanpur)`, city `Kalyanpur`, state `Uttar Pradesh`); users `admin@ydl.local` (owner, `Abhishek Katiyar`), `narayan@ydl.local` (trainer), `riya@ydl.local` (trainer), `sonam@ydl.local` (front desk), all with the scrypt hash of `admin123`; settings rows for `cgst_rate=0`, `sgst_rate=0`, `expiring_days=7`, `freeze_max_days=30`, `receipt_prefix=RCPT`, `invoice_prefix=INV`, `support_email`, `support_phone`; three plans `Monthly` (200000 paise, 1 month), `Quarterly` (540000, 3 months), `Annual` (1800000, 12 months); `user_branches` rows linking each user to the branch. Use `upsert` or count-guarded creates so a second run does not duplicate rows.

- [ ] **Step 8: Run the seed test**

Run: `npm --prefix api test -- seed.e2e-spec`
Expected: PASS.

- [ ] **Step 9: Add the Postgres test bootstrap**

`api/test/global-setup.ts` starts with `import "dotenv/config"`, sets `process.env.DATABASE_URL` to `TEST_DATABASE_URL` (throw with a clear message when it is missing), and runs `execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe" })`. Vitest runs global setup before test workers spawn, so the seed test's child process inherits the test database URL. Add `globalSetup: ["test/global-setup.ts"]` to `api/vitest.config.ts`, then run `npm --prefix api test` and expect all tests, including the seed test, to pass against `ydl_test`.

- [ ] **Step 10: Commit**

```bash
git add api/src/auth/password.ts api/prisma/seed.ts api/prisma.config.ts api/test/password.spec.ts api/test/seed.e2e-spec.ts api/test/helpers api/test/global-setup.ts api/vitest.config.ts
git commit -m "feat(api): add password compatibility and development seed"
```

---

## Task 5: Error envelope, request ids, Zod validation, and OpenAPI

**Files:**
- Create: `api/src/common/api-error.ts`, `api/src/common/http-exception.filter.ts`, `api/src/common/request-id.middleware.ts`, `api/src/common/zod-validation.pipe.ts`
- Create: `api/src/openapi.ts`, `api/src/app.setup.ts`
- Modify: `api/src/main.ts`, `api/src/app.module.ts`, `api/test/helpers/test-app.ts`
- Test: `api/test/http.e2e-spec.ts`

**Interfaces:**
- Produces: `ApiError(status: number, code: string, message: string, fields?: Record<string, string>)`.
- Produces: `ZodValidationPipe(schema: ZodType)` for `@Body()` and `@Query()`.
- Produces: `X-Request-Id` on every response; incoming value reused, otherwise `randomUUID()`.
- Produces: `GET /api/docs-json` when `OPENAPI_ENABLED=true`.

- [ ] **Step 1: Write the failing HTTP contract test**

```ts
// api/test/http.e2e-spec.ts
import { Body, Controller, Post } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { APP_FILTER } from "@nestjs/core";
import { HttpExceptionFilter } from "../src/common/http-exception.filter.js";
import { ZodValidationPipe } from "../src/common/zod-validation.pipe.js";
import { RequestIdMiddleware } from "../src/common/request-id.middleware.js";

const schema = z.object({ name: z.string().min(1) }).strict();

@Controller("test")
class TestController {
  @Post("echo")
  echo(@Body(new ZodValidationPipe(schema)) body: { name: string }) {
    return body;
  }
}

describe("HTTP contract", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestController],
      providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }]
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(RequestIdMiddleware);
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => app.close());

  it("rejects unknown fields with the standard envelope", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/test/echo")
      .send({ name: "ok", extra: true })
      .expect(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.fields.extra).toBeTruthy();
  });

  it("returns the standard 404 envelope", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/nope").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("echoes or creates a request id", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/nope")
      .set("x-request-id", "req-123")
      .expect(404);
    expect(res.headers["x-request-id"]).toBe("req-123");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- http.e2e-spec`
Expected: FAIL because the filter, pipe, and middleware do not exist.

- [ ] **Step 3: Implement the common layer**

The filter maps `ApiError` to its status/code/message/fields, `ZodError` to `400 VALIDATION_FAILED` with `fields` keyed by path, Nest `NotFoundException` to `404 NOT_FOUND`, and unknown errors to `500 INTERNAL_ERROR` without leaking the stack. The pipe calls `schema.safeParse(value)` and throws `ApiError` with the first issue per field. The middleware sets `x-request-id` and attaches `req.requestId`.

Create `api/src/app.setup.ts` exporting `configureApp(app)`: it sets the `api/v1` global prefix, enables the cookie parser, applies `RequestIdMiddleware`, and registers `new HttpExceptionFilter()` with `app.useGlobalFilters`. Call it from `main.ts` and from `createTestApp()` so the auth tests see the same error envelope as production.

- [ ] **Step 4: Run the HTTP test**

Run: `npm --prefix api test -- http.e2e-spec`
Expected: PASS.

- [ ] **Step 5: Add OpenAPI generation**

`api/src/openapi.ts` exports `buildOpenApiDocument(app)` using `DocumentBuilder` with title `YDL API`, version `1.0`, and a cookie security scheme named `ydl_session`. `api/src/main.ts` calls `SwaggerModule.setup("api/docs", app, document)` and exposes `GET /api/docs-json` only when `OPENAPI_ENABLED` is true.

- [ ] **Step 6: Add the generated-types script**

`api/scripts/generate-openapi.ts` boots `AppModule` with `NestFactory.create(AppModule, { logger: false })`, builds the document, writes `openapi.json` in the `api/` package root (the command runs with `api/` as its working directory), closes the app, and exits. Replace the `openapi:generate` script in `api/package.json` with:

```json
"openapi:generate": "tsx scripts/generate-openapi.ts && openapi-typescript openapi.json -o ../frontend/src/lib/generated/api.ts"
```

- [ ] **Step 7: Verify OpenAPI and types**

Run: `npm --prefix api run openapi:generate`
Expected: `api/openapi.json` and `frontend/src/lib/generated/api.ts` are created; the JSON contains the health paths with the `api/v1` global prefix.

- [ ] **Step 8: Commit**

```bash
git add api/src/common api/src/openapi.ts api/src/app.setup.ts api/src/main.ts api/src/app.module.ts api/test/helpers/test-app.ts api/test/http.e2e-spec.ts api/scripts/generate-openapi.ts api/openapi.json frontend/src/lib/generated/api.ts
git commit -m "feat(api): add error envelope, request ids, validation, and OpenAPI"
```

---

## Task 6: Session auth, CSRF, throttling, and password upgrade

**Files:**
- Create: `api/src/auth/auth.module.ts`, `api/src/auth/auth.controller.ts`, `api/src/auth/auth.service.ts`
- Create: `api/src/auth/session.guard.ts`, `api/src/auth/csrf.guard.ts`, `api/src/auth/current-user.decorator.ts`, `api/src/auth/auth.types.ts`
- Modify: `api/src/app.module.ts`
- Generated: `api/openapi.json`, `frontend/src/lib/generated/api.ts`
- Test: `api/test/auth.e2e-spec.ts`

**Interfaces:**
- Produces: `GET /api/v1/auth/me` → `{ user: PublicUser | null, branch: Branch, csrfToken: string }`. Creates an anonymous session when no cookie is present.
- Produces: `POST /api/v1/auth/login` body `{ email, password }` → `{ user: PublicUser, csrfToken: string }`, sets `ydl_session`.
- Produces: `POST /api/v1/auth/logout` → `204`, clears the cookie.
- Produces: `PublicUser = { id: number; name: string; email: string; role: string; branch_id: number }`.
- Produces: `SessionGuard` and `CsrfGuard`; `@CurrentUser()`.
- Produces: `AuthService.attemptLogin(email, password, ip)` with throttling and Argon2id rehash.

- [ ] **Step 1: Port the five legacy auth tests**

Copy the five auth scenarios from `backend/tests/api.test.js` into `api/test/auth.e2e-spec.ts` and adapt them to Supertest + the test app. In `beforeAll`, call `resetDb(ctx.prisma)`, create one branch, and create the owner directly with `hashScrypt("admin123")`; do not depend on another test file's seed. Delete the throttle key in `beforeEach` (or use a unique email per run) so repeated runs do not start throttled.

1. Anonymous `/auth/me` creates a session and returns a CSRF token.
2. Login without CSRF returns `403 CSRF_INVALID`.
3. Wrong credentials return `401 INVALID_CREDENTIALS`.
4. Login returns the user and a live session cookie.
5. Logout destroys the session.

Add two tests:

6. After 10 failed logins for the same IP + email, the 11th returns `429 TOO_MANY_ATTEMPTS`.
7. A successful scrypt login rewrites the stored hash to an `$argon2id$` string.

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- auth.e2e-spec`
Expected: FAIL because the auth module does not exist.

- [ ] **Step 3: Implement the session and CSRF primitives**

- Raw token: `randomBytes(32).toString("base64url")`; store `sha256(raw)` in `sessions.token_hash`.
- CSRF token: `randomBytes(24).toString("base64url")` per session.
- Cookie: `httpOnly`, `sameSite: "lax"`, `secure: env.SESSION_COOKIE_SECURE`, `path: "/"`, `maxAge: 7 days`.
- Anonymous `/auth/me`: create a session with `userId: null`, 1-day expiry, and return its CSRF token.
- `SessionGuard`: parse the cookie, look up the session with the user, reject expired sessions, attach `req.user`, `req.session`, `req.sessionRaw`.
- `CsrfGuard`: require `x-csrf-token` or `body._csrf` on non-GET requests and compare it to `session.csrfToken`; on failure throw `ApiError(403, "CSRF_INVALID", "Security token missing or expired.")`.

- [ ] **Step 4: Implement login, logout, throttle, and rehash**

- Normalize email with `trim().toLowerCase()`.
- Throttle key: `login:fail:${ip}:${email}`; increment on failure and expire after 300 seconds; block before attempting when the count is greater than or equal to 10, matching `isThrottled` in `backend/src/lib/login-throttle.js`.
- Look up `User` by email and `isActive`.
- If `passwordHash` starts with `scrypt$`, verify with `verifyScrypt`; on success, replace it with `hashArgon2(password)`.
- If it starts with `$argon2id$`, verify with `verifyArgon2`.
- On success, delete the anonymous session, create a new 7-day session, write `audit_log` action `auth.login`.
- On failure, write `audit_log` action `auth.login_failed` with the email.
- Logout deletes the session, clears the cookie, writes `audit_log` action `auth.logout`, returns `204`.

- [ ] **Step 5: Run the auth tests**

Run: `npm --prefix api test -- auth.e2e-spec`
Expected: all 7 tests pass.

- [ ] **Step 6: Verify against the Next client contract**

Run: `npm --prefix frontend run typecheck`
Expected: PASS. The response fields must remain `user`, `branch`, `csrfToken`, and `branch_id` exactly.

- [ ] **Step 7: Regenerate OpenAPI after auth lands**

Run: `npm --prefix api run openapi:generate`
Expected: `api/openapi.json` now contains `/auth/me`, `/auth/login`, and `/auth/logout`, and `frontend/src/lib/generated/api.ts` is regenerated. Task 5 generated a placeholder document before auth existed. Phase 0 publishes paths only; request/response schemas arrive with each module's DTOs in later phases, and the existing hand-written frontend types remain the contract until then.

- [ ] **Step 8: Commit**

```bash
git add api/src/auth api/src/app.module.ts api/test/auth.e2e-spec.ts api/openapi.json frontend/src/lib/generated/api.ts
git commit -m "feat(api): port session auth, CSRF, throttling, and password upgrade"
```

---

## Task 7: Permission matrix and branch scope

**Files:**
- Create: `api/src/auth/permissions.ts`, `api/src/auth/permission.guard.ts`, `api/src/auth/require-permission.decorator.ts`, `api/src/auth/branch-scope.ts`
- Test: `api/test/permissions.e2e-spec.ts`

**Interfaces:**
- Produces: `rolePermissions(role: string): string[]` with `resource:action`, `resource:*`, `*`, and `assigned` semantics.
- Produces: `can(user, permission: string): boolean`.
- Produces: `@RequirePermission("payroll:write")` and `PermissionGuard`.
- Produces: `resolveBranchId(user, requestedBranchId?: number): number`; reads the request's `x-branch-id` header, and throws `403 BRANCH_FORBIDDEN` when the user lacks the branch.

- [ ] **Step 1: Write the failing permission test**

Create an inline test controller with `@RequirePermission("payroll:write")` on `GET /test/payroll` and `@RequirePermission("members:assigned")` on `GET /test/assigned`. Boot the real auth guards plus `PermissionGuard`, seed two branches and one user per role (front desk linked only to branch 1 in `user_branches`), and assert:

- owner → `200` on `/test/payroll`.
- manager → `403` on `/test/payroll`.
- front desk → `403` on `/test/payroll`.
- trainer → `403` on `/test/payroll`.
- trainer → `200` on `/test/assigned`.
- front desk with `user_branches` = `[1]` requesting branch `2` → `403 BRANCH_FORBIDDEN`.
- owner requesting branch `2` → `200`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- permissions.e2e-spec`
Expected: FAIL because the guard and decorator do not exist.

- [ ] **Step 3: Implement the matrix**

Defaults:

- `owner`: `["*"]`.
- `manager`: `["members:*", "enquiries:*", "billing:*", "attendance:*", "classes:*", "appointments:*", "staff:read", "reports:read", "settings:read", "tasks:*", "notifications:*", "trainer-content:*", "facility:*", "expenses:*", "vendors:*", "app-content:*", "community:*", "wallet:*", "store:*", "biometrics:read", "sms:*", "reports:*"]`.
- `front_desk`: `["members:*", "enquiries:*", "billing:*", "attendance:*", "appointments:*", "payments:*", "tasks:*", "notifications:*"]`.
- `trainer`: `["members:assigned", "classes:*", "trainer-content:*", "measurements:*", "appointments:*", "feedback:*"]`.
- `member`: `["self:*"]`.

Wildcard matching: `*` matches everything; `resource:*` matches `resource:anything`; exact match otherwise. Imported `permissions_json` overrides merge on top of the role defaults. `all: true` means `*`.

- [ ] **Step 4: Implement branch scope**

`resolveBranchId(user, requestedBranchId?)` uses `user_branches` for non-owner roles. Owners may request any branch; managers may request any branch in their `user_branches`; front desk and trainers only their assigned branches. The requested branch comes from the `x-branch-id` header parsed as an integer, never from the request body. When the header is absent, use `user.branchId`.

- [ ] **Step 5: Run the permission tests**

Run: `npm --prefix api test -- permissions.e2e-spec`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/auth/permissions.ts api/src/auth/permission.guard.ts api/src/auth/require-permission.decorator.ts api/src/auth/branch-scope.ts api/test/permissions.e2e-spec.ts
git commit -m "feat(api): add permission matrix and branch scoping"
```

---

## Task 8: SQLite extractor and value transforms

**Files:**
- Create: `api/scripts/extract-sqlite.ts`, `api/scripts/transform.ts`
- Test: `api/test/transform.spec.ts`, `api/test/extract.e2e-spec.ts`

**Interfaces:**
- Produces: `extractSqlite(sourcePath: string): { tables: Record<string, unknown[]>; counts: Record<string, number> }` using `node:sqlite` read-only.
- Produces: `toBool(value): boolean`, `toJson(value): unknown`, `toDate(value): Date | null`, `toTimestamp(value): Date | null`, `emptyToNull(value): string | null`, `storageKey(table: string, id: number, originalPath: string): string`.

- [ ] **Step 1: Write the failing transform tests**

```ts
// api/test/transform.spec.ts
import { describe, expect, it } from "vitest";
import { emptyToNull, storageKey, toBool, toDate, toTimestamp } from "../scripts/transform.js";

describe("migration transforms", () => {
  it("converts SQLite booleans", () => {
    expect(toBool(1)).toBe(true);
    expect(toBool("0")).toBe(false);
    expect(toBool(null)).toBe(false);
  });

  it("converts date-only and timestamp strings", () => {
    expect(toDate("2026-11-05")?.toISOString()).toBe("2026-11-05T00:00:00.000Z");
    expect(toDate("")).toBeNull();
    expect(toTimestamp("2026-11-05 10:00:00")?.toISOString()).toBe("2026-11-05T10:00:00.000Z");
    expect(toTimestamp("2026-11-05T10:00:00+05:30")?.toISOString()).toBe("2026-11-05T04:30:00.000Z");
  });

  it("normalizes empty strings and upload paths", () => {
    expect(emptyToNull("")).toBeNull();
    expect(emptyToNull("x")).toBe("x");
    expect(storageKey("documents", 5, "/static/uploads/a.pdf")).toBe("documents/5/a.pdf");
    expect(() => storageKey("documents", 5, "/static/uploads/../../etc/passwd")).toThrow();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- transform.spec`
Expected: FAIL because the helpers do not exist.

- [ ] **Step 3: Implement `transform.ts`**

`toTimestamp` accepts `YYYY-MM-DD HH:MM:SS` (treat as UTC), ISO with an offset, and ISO with `Z`; return `null` for empty strings and invalid values. `storageKey` normalizes separators, takes the basename, rejects any path containing a `..` segment, and prefixes `${table}/${id}/`; leading `/static/uploads/` or `/uploads/` directories are expected and stripped with the basename.

- [ ] **Step 4: Run the transform tests**

Run: `npm --prefix api test -- transform.spec`
Expected: PASS.

- [ ] **Step 5: Write the failing extract test**

```ts
// api/test/extract.e2e-spec.ts
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractSqlite } from "../scripts/extract-sqlite.js";

describe("SQLite extractor", () => {
  it("reads every legacy table without modifying the source", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ydl-extract-"));
    const fixture = path.join(dir, "fixture.sqlite");
    execFileSync("node", ["backend/src/seed-demo.js"], {
      cwd: new URL("../..", import.meta.url),
      env: { ...process.env, DATABASE_FILE: fixture },
      stdio: "pipe"
    });
    const before = fs.statSync(fixture).size;
    const result = extractSqlite(fixture);
    expect(Object.keys(result.tables)).toHaveLength(64);
    expect(result.counts.clients).toBe(70);
    expect(result.counts.payments).toBe(62);
    expect(fs.statSync(fixture).size).toBe(before);
  });
});
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npm --prefix api test -- extract.e2e-spec`
Expected: FAIL because `extract-sqlite.ts` does not exist.

- [ ] **Step 7: Implement the extractor**

Open the source with `new DatabaseSync(path, { readOnly: true })`, list tables from `sqlite_master` excluding `sqlite_%`, read each table with `SELECT *`, and return the rows plus counts. Do not write to the source. Keep `sessions` in the extract; the importer decides whether to skip it.

- [ ] **Step 8: Run the extract test**

Run: `npm --prefix api test -- extract.e2e-spec`
Expected: PASS. If the fixture generation is slow, keep the test timeout at 30 seconds.

- [ ] **Step 9: Commit**

```bash
git add api/scripts/extract-sqlite.ts api/scripts/transform.ts api/test/transform.spec.ts api/test/extract.e2e-spec.ts
git commit -m "feat(api): add SQLite extractor and migration transforms"
```

---

## Task 9: Postgres importer, file migration, and validation report

**Files:**
- Create: `api/scripts/import-postgres.ts`, `api/scripts/migration-report.ts`
- Test: `api/test/migration.e2e-spec.ts`
- Create: `api/test/fixtures/` (only if a committed fixture is needed; prefer generating it in the test)

**Interfaces:**
- Produces: `importSnapshot(prisma, extract, options: { sourceUploadsDir: string; targetUploadsDir: string; asOfDate: string }): Promise<MigrationReport>`.
- Produces: `api/scripts/import-postgres.ts` CLI with `--source <sqlite>`, `--uploads <dir>`, `--target-uploads <dir>`, `--as-of <YYYY-MM-DD>`, and `--out <dir>`; it calls `importSnapshot` and `writeReport`. The rehearsal runbook depends on these flags.
- Produces: `MigrationReport`:
  ```ts
  type MigrationReport = {
    source: string;
    startedAt: string;
    finishedAt: string;
    tables: Array<{ name: string; source: number; target: number; missing: number; extra: number }>;
    skipped: string[];
    financials: { paymentsTotalPaise: number; subscriptionsTotalPaise: number; balancesTotalPaise: number };
    duplicates: { receiptNos: string[]; invoiceNos: string[] };
    activeStatus: { changed: number; rows: Array<{ clientId: number; from: string; to: string }> };
    files: { copied: number; missing: string[] };
    permissions: Array<{ userId: number; legacy: unknown; mapped: string[] }>;
    numbering: { maxReceipt: string; maxInvoice: string; nextReceipt: string; nextInvoice: string };
    errors: string[];
  };
  ```
  `financials.balancesTotalPaise` is the sum over all subscriptions of `max(0, total_amount_paise - paid)`, where `paid` is the sum of `payments.amount_paise` with `status != 'cancelled'`, matching `getSubscriptionBalance` in `backend/src/services/billing.js`.
- Produces: `writeReport(report, path)` writing JSON and a human-readable Markdown summary.

- [ ] **Step 1: Write the failing migration test**

Generate a fixture with `node backend/src/seed-demo.js` into a temp directory, extract it, reset the test database, and import with `sourceUploadsDir` and `targetUploadsDir` set to temp directories and `asOfDate` set to today's ISO date. Compute the source totals with `node:sqlite` before importing:

```ts
const db = new DatabaseSync(fixture, { readOnly: true });
const sourcePaymentsTotal = db.prepare("SELECT COALESCE(SUM(total_paise), 0) AS n FROM payments").get().n;
const sourceSubscriptionsTotal = db.prepare("SELECT COALESCE(SUM(total_amount_paise), 0) AS n FROM subscriptions").get().n;
const maxSourceReceiptNumber = Math.max(...db.prepare("SELECT receipt_no AS n FROM payments").all().map((row) => Number(row.n.split("-").pop())));
db.close();
```

Assert:

```ts
expect(report.errors).toEqual([]);
expect(report.skipped).toEqual(["sessions"]);
expect(report.tables.find((t) => t.name === "clients")).toMatchObject({ source: 70, target: 70 });
expect(report.tables.find((t) => t.name === "subscriptions")).toMatchObject({ source: 62, target: 62 });
expect(report.tables.find((t) => t.name === "payments")).toMatchObject({ source: 62, target: 62 });
expect(report.tables.find((t) => t.name === "attendance")).toMatchObject({ source: 668, target: 668 });
expect(report.financials.paymentsTotalPaise).toBe(sourcePaymentsTotal);
expect(report.financials.subscriptionsTotalPaise).toBe(sourceSubscriptionsTotal);
expect(report.duplicates.receiptNos).toEqual([]);
expect(report.duplicates.invoiceNos).toEqual([]);
expect(report.activeStatus.changed).toBeGreaterThan(0);
expect(report.numbering.nextReceipt).toBe(`RCPT-${String(maxSourceReceiptNumber + 1).padStart(6, "0")}`);
```

Also assert that creating a new client through Prisma after the import gets an id greater than the source maximum, proving the sequence reset worked.

Add a second test that proves upload copying and missing-file reporting. Generate a fresh fixture, insert two documents for client 1 with `node:sqlite`, write only `scan.pdf` into the source uploads directory, then extract and import:

```ts
const db = new DatabaseSync(fixture);
const scanId = Number(db.prepare("INSERT INTO documents (client_id, name, path) VALUES (1, 'Scan', '/static/uploads/scan.pdf')").run().lastInsertRowid);
db.prepare("INSERT INTO documents (client_id, name, path) VALUES (1, 'Missing', '/static/uploads/missing.pdf')").run();
db.close();
fs.mkdirSync(sourceUploadsDir, { recursive: true });
fs.writeFileSync(path.join(sourceUploadsDir, "scan.pdf"), "pdf");

expect(report.files.copied).toBe(1);
expect(report.files.missing).toEqual(["/static/uploads/missing.pdf"]);
expect(fs.readFileSync(path.join(targetUploadsDir, "documents", String(scanId), "scan.pdf"), "utf8")).toBe("pdf");
expect(await prisma.document.findUnique({ where: { id: scanId } })).toMatchObject({
  storageKey: `documents/${scanId}/scan.pdf`
});
```

The missing document keeps `storage_key` null.

- [ ] **Step 2: Run it to verify it fails**

Run: `npm --prefix api test -- migration.e2e-spec`
Expected: FAIL because the importer does not exist.

- [ ] **Step 3: Implement the importer**

Insert in this order, preserving explicit ids:

`branches`, `users`, `settings`, `services`, `membership_plans`, `plan_trainers`, `clients`, `emergency_contacts`, `client_medical`, `documents`, `enquiries`, `followups`, `subscriptions`, `subscription_events`, `payments`, `attendance`, `staff_attendance`, `batches`, `batch_slots`, `batch_members`, `class_sessions`, `class_bookings`, `class_feedback`, `session_feedback`, `programs`, `program_members`, `appointments`, `exercises`, `workout_plans`, `diet_plans`, `client_workouts`, `client_diets`, `equipment`, `notices`, `rules`, `events`, `feedback`, `expenses`, `vendors`, `payroll`, `leave_requests`, `targets`, `transformation_records`, `coupons`, `combo_offers`, `combo_items`, `messages`, `content_assets`, `community_posts`, `challenges`, `challenge_teams`, `challenge_members`, `wallet_categories`, `wallet_activities`, `wallet_transactions`, `stores`, `products`, `orders`, `order_items`, `biometric_devices`, `sms_recharges`, `write_offs`, `audit_log`.

Skip `sessions`: staff log in again, and importing old sessions is a security risk. Add `"sessions"` to `report.skipped` so the row-count difference is explained rather than reported as missing data; `tables` still lists `sessions` with its source count and `target: 0`, and the report writer must not count skipped tables as missing data or errors.

After `users`, derive `user_branches`; there is no source table. Insert one row per user with a non-null legacy `users.branch_id`, and add one row for every branch when the user's role is `owner`. Managers and other roles keep only their own branch; extra branch grants are made later in Settings. Do not invent rows for branches a user never had.

Use `createMany({ data, skipDuplicates: false })` per table inside one interactive transaction with `{ timeout: 600_000 }`; the Prisma default is 5 seconds and a real snapshot will exceed it. Apply `toBool`, `toDate`, `toTimestamp`, `toJson`, and `emptyToNull` from Task 8. Preserve `id` values. After each table, reset the sequence:

```sql
SELECT setval(pg_get_serial_sequence('"clients"', 'id'), COALESCE(MAX(id), 1)) FROM "clients";
```

Files: for every non-null `documents.path`, `clients.photo`, `branches.logo`, and `content_assets.image`, take the basename, copy `sourceUploadsDir/<basename>` to `targetUploadsDir/<storageKey>`, and write the key back to the same column (documents use the new `storage_key` column). Leave values that start with `http` unchanged. Count each copied file once. When the source file does not exist, leave the column null and append the original stored path to `report.files.missing`. Never copy a path that escapes the uploads directory.

Financials: after the import, compute `paymentsTotalPaise` as `SUM(total_paise)` over `payments`, `subscriptionsTotalPaise` as `SUM(total_amount_paise)` over `subscriptions`, and `balancesTotalPaise` with the balance formula in the Interfaces block, all from the Postgres tables. The report proves what landed in Postgres, and the test compares it to the source totals.

Active status: after importing `clients` and `subscriptions`, derive each client's status from its subscriptions as of `options.asOfDate` (a subscription is current when `start_date <= asOfDate <= end_date` and `status = 'active'`) and compare it to the imported `clients.status`. Write every change to the report and update `clients.status` to the derived value. The rehearsal passes the snapshot date as `asOfDate` so two runs produce identical reports.

Permissions: parse each `users.permissions_json` and map known legacy keys to the Task 7 strings: `clients` → `members:*`, `billing` → `billing:*`, `attendance` → `attendance:*`, `appointments` → `appointments:*`, `classes` → `classes:*`, `store` → `store:*`, `payroll` → `payroll:*`, `reports` → `reports:*`, `settings` → `settings:*`, and `all: true` → `*`. Preserve every unknown key in the report and do not map it. Write the mapped permissions to the user's `permissions_json` only when the legacy value is not `{}`, and record every mapping in `report.permissions` for sign-off.

Numbering: parse every `receipt_no` and `invoice_no`, find the maximum numeric suffix, and set the next value. Keep numbers global across branches.

- [ ] **Step 4: Implement the report writer**

`writeReport` writes `<out>/migration-report.json` and `<out>/migration-report.md`. The Markdown summary lists table counts, financial totals, duplicate numbers, status changes, missing files, permission mappings, and numbering.

- [ ] **Step 5: Run the migration test**

Run: `npm --prefix api test -- migration.e2e-spec`
Expected: PASS with a report written to the temp directory.

- [ ] **Step 6: Rehearse twice and compare**

Create two empty databases `ydl_rehearsal_a` and `ydl_rehearsal_b` on the same Postgres instance, run `prisma migrate deploy` against each, import the same snapshot into each with the same `asOfDate` (the snapshot date), and write both reports. Compare `tables`, `skipped`, `financials`, `duplicates`, `activeStatus.changed`, `files.copied`, `permissions`, and `numbering`; they must be identical. Timestamps and the database name are expected to differ. Save the two reports under `/tmp` for the Phase 0 exit check; do not commit generated reports with production data.

- [ ] **Step 7: Commit**

```bash
git add api/scripts/import-postgres.ts api/scripts/migration-report.ts api/test/migration.e2e-spec.ts
git commit -m "feat(api): import SQLite snapshots into Postgres with a validation report"
```

---

## Task 10: Next shell — API origin, grouped navigation, placeholder routes

**Files:**
- Modify: `frontend/src/lib/api-server.ts`, `frontend/next.config.ts`
- Create: `frontend/src/lib/navigation.ts`
- Modify: `frontend/src/components/app-shell.tsx`
- Create: `frontend/src/app/(app)/[...slug]/page.tsx`
- Generated: `frontend/src/lib/generated/api.ts` (regenerated in Task 6)

**Interfaces:**
- Produces: `navigation: Array<{ label: string; icon: LucideIcon; items: Array<{ label: string; href: string; phase: string }> }>` covering every module group in the spec.
- Produces: a catch-all page that resolves the current slug against `navigation` and renders the module label, its phase, and a short "not built yet" message. Unknown slugs call `notFound()`.

- [ ] **Step 1: Switch the API origin**

Change the default in `frontend/src/lib/api-server.ts` and `frontend/next.config.ts` from `http://localhost:3000` to `http://localhost:3002`.

- [ ] **Step 2: Add the navigation data**

Create `frontend/src/lib/navigation.ts` with exactly this data. Phases match the spec's migration phases; later phases add the rest of each module's links.

```ts
import {
  BarChart3, Building2, CalendarCheck, CalendarDays, Clock, CreditCard, Dumbbell,
  Fingerprint, GitBranch, HelpCircle, LayoutDashboard, MessageSquare, Receipt,
  Search, Settings, ShoppingBag, Smartphone, Sparkles, Trophy, UserCog, Users, Wallet
} from "lucide-react";

export const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, items: [{ label: "Dashboard", href: "/dashboard", phase: "1" }] },
  { label: "Members", icon: Users, items: [
    { label: "Members", href: "/members", phase: "1" },
    { label: "Birthdays", href: "/members/birthdays", phase: "1" }
  ] },
  { label: "Enquiries", icon: Search, items: [{ label: "Enquiries", href: "/enquiries", phase: "2" }] },
  { label: "Memberships", icon: CreditCard, items: [{ label: "Plans & subscriptions", href: "/memberships", phase: "1" }] },
  { label: "Billing", icon: Receipt, items: [
    { label: "Payments", href: "/billing", phase: "1" },
    { label: "Dues", href: "/billing/dues", phase: "1" }
  ] },
  { label: "Attendance", icon: CalendarCheck, items: [{ label: "Check-ins", href: "/attendance", phase: "2" }] },
  { label: "Classes", icon: CalendarDays, items: [{ label: "Classes", href: "/classes", phase: "2" }] },
  { label: "Appointments", icon: Clock, items: [{ label: "Appointments", href: "/appointments", phase: "2" }] },
  { label: "Staff", icon: UserCog, items: [{ label: "Staff", href: "/staff", phase: "2" }] },
  { label: "Trainer content", icon: Dumbbell, items: [
    { label: "Workout plans", href: "/trainer-content/workouts", phase: "3b" },
    { label: "Diet plans", href: "/trainer-content/diets", phase: "3b" }
  ] },
  { label: "Facility", icon: Building2, items: [
    { label: "Equipment", href: "/facility/equipment", phase: "3" },
    { label: "Notices", href: "/facility/notices", phase: "3" }
  ] },
  { label: "Payroll & expenses", icon: Wallet, items: [
    { label: "Payroll", href: "/payroll", phase: "3b" },
    { label: "Expenses", href: "/expenses", phase: "3b" }
  ] },
  { label: "Multi-branch", icon: GitBranch, items: [{ label: "Branches", href: "/branches", phase: "3b" }] },
  { label: "App content", icon: Smartphone, items: [{ label: "App content", href: "/app-content", phase: "3" }] },
  { label: "Community & wallet", icon: Trophy, items: [
    { label: "Community", href: "/community", phase: "3b" },
    { label: "Wallet", href: "/wallet", phase: "3b" }
  ] },
  { label: "Store & e-commerce", icon: ShoppingBag, items: [
    { label: "Store", href: "/store", phase: "3c" },
    { label: "Course orders", href: "/store/course-orders", phase: "3c" }
  ] },
  { label: "Biometrics", icon: Fingerprint, items: [{ label: "Biometrics", href: "/biometrics", phase: "3c" }] },
  { label: "SMS & email", icon: MessageSquare, items: [
    { label: "Messaging", href: "/messaging", phase: "3c" },
    { label: "SMS recharges", href: "/messaging/sms-recharges", phase: "3c" }
  ] },
  { label: "Reports", icon: BarChart3, items: [{ label: "Reports", href: "/reports", phase: "3" }] },
  { label: "Settings", icon: Settings, items: [{ label: "Settings", href: "/settings", phase: "3" }] },
  { label: "Help", icon: HelpCircle, items: [{ label: "Help", href: "/help", phase: "3" }] },
  { label: "AI", icon: Sparkles, items: [{ label: "AI assistant", href: "/ai", phase: "4" }] }
] as const;
```

- [ ] **Step 3: Render grouped navigation**

Import `navigation` from `@/lib/navigation` in `app-shell.tsx` and replace the local two-item array with a `navigation.map(...)` that renders each group's small uppercase heading and its links. Keep the existing sidebar, mobile sheet, active state, icons, and user block. Add `overflow-y-auto` to the sidebar list container so the 22 groups scroll.

- [ ] **Step 4: Add the catch-all placeholder**

```tsx
// frontend/src/app/(app)/[...slug]/page.tsx
import { notFound } from "next/navigation";
import { navigation } from "@/lib/navigation";

export default async function PlaceholderPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = `/${slug.join("/")}`;
  const match = navigation.flatMap((group) => group.items).find((item) => item.href === href);
  if (!match) notFound();
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Phase {match.phase}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{match.label}</h1>
      <p className="text-sm text-muted-foreground">
        This module is scheduled for Phase {match.phase} of the rebuild. The legacy screen remains available until cutover.
      </p>
    </div>
  );
}
```

- [ ] **Step 5: Verify the shell**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build`
Expected: all pass. Then run `npm --prefix api run db:seed` if the dev database is empty, start the new API on 3002 with `npm --prefix api run start:dev`, start the frontend on 3001, log in at `http://localhost:3001/login`, and confirm the grouped nav and one placeholder route render.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/lib/api-server.ts frontend/next.config.ts frontend/src/lib/navigation.ts frontend/src/components/app-shell.tsx "frontend/src/app/(app)/[...slug]/page.tsx" frontend/src/lib/generated/api.ts
git commit -m "feat(web): point the app at the new API and add grouped navigation"
```

---

## Task 11: Phase 0 exit verification and runbooks

**Files:**
- Create: `docs/runbooks/sqlite-backup-restore.md`
- Create: `docs/runbooks/migration-rehearsal.md`
- Create: `api/scripts/smoke.sh` (curl-based login and health check)

**Interfaces:**
- Produces: a runbook that a second person can follow to take the snapshot, verify the restore, and run the import twice.
- Produces: `api/scripts/smoke.sh` that exits non-zero if login, `/auth/me`, or `/health/ready` fails.

- [ ] **Step 1: Write the backup/restore runbook**

Document: stop writes with `MAINTENANCE_MODE=1`; run `node backend/scripts/backup-sqlite.js <source> <target>`; copy the target and the uploads directory off the host; restore into a scratch database; run `PRAGMA integrity_check`; compare `clients`, `payments`, and `subscriptions` counts; record the results. Include the exact commands and the expected output.

- [ ] **Step 2: Write the migration rehearsal runbook**

Document: obtain the snapshot plus WAL; take the backup; run extract + import into an empty Postgres database; run the report; compare counts and financial totals; check duplicates, missing files, status changes, permissions, and numbering; repeat the whole run a second time from a fresh database; record both reports. Include rollback: restore the pre-migration Postgres backup, switch traffic back only if the first Postgres write has not happened.

- [ ] **Step 3: Write the smoke script**

```bash
#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE:-http://localhost:3002}"
COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT

curl -fsS "$BASE/api/v1/health/ready" >/dev/null
CSRF="$(curl -fsS -c "$COOKIE" "$BASE/api/v1/auth/me" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).csrfToken')"
curl -fsS -b "$COOKIE" -c "$COOKIE" -H "content-type: application/json" -H "x-csrf-token: $CSRF" \
  -d '{"email":"admin@ydl.local","password":"admin123"}' "$BASE/api/v1/auth/login" >/dev/null
curl -fsS -b "$COOKIE" "$BASE/api/v1/auth/me" | node -e '
  const body = JSON.parse(require("fs").readFileSync(0, "utf8"));
  if (!body.user || body.user.role !== "owner") process.exit(1);
'
echo "smoke ok"
```

Make it executable: `chmod +x api/scripts/smoke.sh`.

- [ ] **Step 4: Run the full verification**

Run each command and record the result:

```bash
npm test
npm --prefix api run db:generate
npm --prefix api run check:schema
npm --prefix api test
npm --prefix api run lint
npm --prefix api run build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
docker compose --profile dev up -d postgres redis
DATABASE_URL=postgresql://ydl:ydl@localhost:5432/ydl?schema=public npm --prefix api run db:deploy
DATABASE_URL=postgresql://ydl:ydl@localhost:5432/ydl?schema=public npm --prefix api run db:seed
npm --prefix api run start:dev &
API_PID=$!
trap 'kill $API_PID' EXIT
for _ in $(seq 1 60); do curl -fsS http://localhost:3002/api/v1/health/ready >/dev/null 2>&1 && break; sleep 1; done
BASE=http://localhost:3002 api/scripts/smoke.sh
```

Expected: every command exits 0; both migration rehearsals produce identical counts and totals; the backup restores with `ok`; the smoke script prints `smoke ok`.

- [ ] **Step 5: Record the exit evidence**

Create `docs/superpowers/plans/2026-11-09-phase-0-evidence.md` with the command output summary, the two rehearsal totals, the backup/restore result, and any open data issues. If deployment access exists, run the login smoke against the staging API origin and record it; if deployment/DNS access has not been supplied, record staging login as a blocked exit item instead of claiming Phase 0 complete. Do not commit the production snapshot, uploads, or reports.

- [ ] **Step 6: Commit**

```bash
git add docs/runbooks api/scripts/smoke.sh docs/superpowers/plans/2026-11-09-phase-0-evidence.md
git commit -m "docs: add Phase 0 backup, migration, and exit runbooks"
```

---

## Phase 0 Exit Criteria

- All legacy tests pass; the new `api/` tests pass against a real Postgres test database.
- The schema checker reports 64 legacy tables and no missing columns.
- The initial migration creates 70 tables.
- The seed creates the demo owner, trainers, front desk, plans, and settings; it is idempotent.
- The five legacy auth scenarios plus CSRF, throttle, and Argon2id upgrade pass.
- A production SQLite snapshot imports twice with identical row counts and financial totals.
- The migration report has no errors, lists any source duplicate invoice numbers for staff review, and has a complete missing-file list.
- The backup restores with `PRAGMA integrity_check = ok`.
- The Next app builds and logs in against the new API on port 3002 with grouped navigation.
- Staging login against Postgres has passed; this stays blocked until deployment/DNS access is supplied.
- `MAINTENANCE_MODE=1` blocks writes and allows reads.
- The snapshot, WAL, uploads, and staff hashes have been received from the owner and rehearsed.

After these pass, write the Phase 1 plan (members, memberships, billing, dashboard) using the same format. Do not start Phase 1 screens in this plan.

# Community and Wallet Implementation Plan (Phase 3b, Slice 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship community post moderation, challenge teams with a check-in leaderboard, and an append-only wallet catalog/register with branch scope, permissions, audits, and four Next.js admin screens.

**Architecture:** Two NestJS modules, `community` and `wallet`, follow the existing controller/service/schema/serializer layout. Community owns posts, challenges, teams, members and the leaderboard; wallet owns categories, activities, transactions and the client register. The admin uses focused client components because these screens need status filters, custom row actions, dynamic selects, money fields and a challenge detail panel.

**Tech Stack:** NestJS, Prisma/Postgres, Zod, Vitest/Supertest, Next.js App Router, React Query, Tailwind/shadcn components.

**Spec:** `docs/superpowers/specs/2026-11-11-phase-3b-remaining-modules-design.md`

## Global Constraints

- No database schema changes and no new runtime dependencies. Every table already exists.
- Responses use snake_case keys; request bodies use camelCase, matching `payroll` and `expenses`.
- Strict Zod schemas; reject unknown keys. Validation errors use the shared `ZodValidationPipe` and produce `VALIDATION_FAILED`.
- Every write audits with `writeAudit` inside the same transaction.
- Branch scope always comes from `resolveBranchId(user)`. Never trust a branch id from the body. Rows with `branch_id = null` are invisible, not global.
- Community list responses are `{ rows }`; wallet category/activity lists are `{ rows }`; wallet transactions use `{ rows, total, page, limit }`; the register returns `{ client, credit_paise, debit_paise, balance_paise, rows }`. Pagination is `page` (default 1) and `limit` (default 25, max 200).
- Money stays integer paise; dates stay ISO strings. Challenge dates are date-only. Leaderboard check-ins use `kolkataDayStart(start)` and `kolkataDayEnd(end)`.
- Wallet transactions are append-only: only `GET` and `POST` routes exist. Corrections are reversing entries.
- Permissions: add `community:read`, `community:write`, `wallet:read`, `wallet:write` to `GRANTABLE_PERMISSIONS`. Manager defaults already contain `community:*` and `wallet:*`; front desk and trainers do not.
- Frontend verification is typecheck, lint, and production build (`-- --webpack`). There is no frontend test framework.
- Do not claim production or staging deployment; this slice only runs locally.

## Review Focus

- A client already on any team in a challenge must be rejected from a second team with `409 CLIENT_ALREADY_TEAMED`, so leaderboard check-ins are never double-counted. Task 3 test.
- A challenge end date before the start date must fail on create and on a partial update that supplies only one of the dates. Task 2 test.
- Leaderboard order is member count desc, then in-range check-ins desc (both boundary days count, out-of-range check-ins do not), then team name. Task 3 test.
- Deleting a category with activities or an activity with transactions returns `409` and cascades nothing; the row is deactivated instead. Tasks 4–5 tests.
- Wallet transactions have no update/delete routes; the register balance is all-time credits minus debits, so a reversing entry changes the balance without removing history. Task 5 test.

---

### Task 1: Community post moderation API

**Files:**
- Create: `api/src/community/community.schemas.ts`
- Create: `api/src/community/community.serializers.ts`
- Create: `api/src/community/community.service.ts`
- Create: `api/src/community/community.controller.ts`
- Create: `api/src/community/community.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Test: `api/test/community.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `SessionUser`, `ApiError`, `writeAudit`, `PrismaService`.
- Produces:
  - `communityPostQuerySchema`, `communityPostModerateSchema` and their inferred types.
  - `serializeCommunityPost(row)` returning `{ id, branch_id, client_id, client_name, client_code, client_phone, body, image, status, moderated_by, moderated_by_name, created_at }`.
  - `CommunityService.listPosts(user, query)` and `CommunityService.moderatePost(user, id, input)`.
  - Routes: `GET /api/v1/community/posts`, `POST /api/v1/community/posts/:id/moderate` (HTTP 200).
- The shared e2e file declared here is appended to by Tasks 2–3. Helpers available in it: `post(path, body, agent, csrf)`, `patch(path, body, agent, csrf)`, `remove(path, agent, csrf)`, and agents `manager`, `managerB`, `desk`, `trainer` with their CSRF tokens. Branch A clients `clientA`, `clientB` are created in `beforeEach`; branch B clients are created by tests that need them.

- [ ] **Step 1: Write the failing test**

Create `api/test/community.e2e-spec.ts` with the shared setup and the first case:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("community", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let managerUser: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
  let managerBCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let clientA: { id: number };
  let clientB: { id: number };

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    managerUser = await createUser(ctx.prisma, {
      branchId: branchA.id,
      role: "manager",
      email: "manager@example.com"
    });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    clientA = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", lastName: "Rao", phone: "9000000001" }
    });
    clientB = await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", lastName: "Shah", phone: "9000000002" }
    });
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  it("lists branch posts and moderates pending posts", async () => {
    const pending = await ctx.prisma.communityPost.create({
      data: { branchId: branchA.id, clientId: clientA.id, body: "Great session", status: "pending" }
    });
    const approved = await ctx.prisma.communityPost.create({
      data: { branchId: branchA.id, clientId: clientA.id, body: "Already approved", status: "approved" }
    });
    const foreign = await ctx.prisma.communityPost.create({
      data: { branchId: branchB.id, clientId: clientB.id, body: "Other branch", status: "pending" }
    });
    const orphan = await ctx.prisma.communityPost.create({
      data: { branchId: null, clientId: null, body: "No branch", status: "pending" }
    });

    const list = await manager.get("/api/v1/community/posts").expect(200);
    expect(list.body.rows.map((row: { id: number }) => row.id)).toEqual([pending.id]);
    expect(list.body.rows[0]).toMatchObject({
      branch_id: branchA.id,
      client_id: clientA.id,
      client_name: "Asha Rao",
      client_code: "A-1",
      client_phone: "9000000001",
      body: "Great session",
      status: "pending",
      moderated_by: null,
      moderated_by_name: null
    });

    const all = await manager.get("/api/v1/community/posts?status=all").expect(200);
    expect(all.body.rows.map((row: { id: number }) => row.id).sort()).toEqual(
      [pending.id, approved.id].sort()
    );
    expect(all.body.rows.map((row: { id: number }) => row.id)).not.toContain(foreign.id);
    expect(all.body.rows.map((row: { id: number }) => row.id)).not.toContain(orphan.id);

    const moderated = await post(`/community/posts/${pending.id}/moderate`, { status: "approved" }).expect(200);
    expect(moderated.body).toMatchObject({
      id: pending.id,
      status: "approved",
      moderated_by: managerUser.id,
      moderated_by_name: "manager@example.com"
    });

    await post(`/community/posts/${pending.id}/moderate`, { status: "rejected" }).expect(200);
    await post(`/community/posts/${foreign.id}/moderate`, { status: "approved" }).expect(404);
    await post(`/community/posts/${orphan.id}/moderate`, { status: "approved" }).expect(404);
    const invalid = await post(`/community/posts/${pending.id}/moderate`, { status: "pending" }).expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_FAILED");

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.post.moderate", branchId: branchA.id } })
    ).toBe(2);
    const rejectedList = await manager.get("/api/v1/community/posts?status=rejected").expect(200);
    expect(rejectedList.body.rows.map((row: { id: number }) => row.id)).toEqual([pending.id]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix api test -- test/community.e2e-spec.ts -t "lists branch posts and moderates pending posts"`

Expected: FAIL — `/api/v1/community/posts` returns 404 because the module does not exist.

- [ ] **Step 3: Write the post schemas**

In `api/src/community/community.schemas.ts`:

```ts
import { z } from "zod";

export const communityPostQuerySchema = z
  .object({
    status: z.enum(["pending", "approved", "rejected", "all"]).default("pending")
  })
  .strict();

export const communityPostModerateSchema = z
  .object({ status: z.enum(["approved", "rejected"]) })
  .strict();

export type CommunityPostQuery = z.infer<typeof communityPostQuerySchema>;
export type CommunityPostModerateInput = z.infer<typeof communityPostModerateSchema>;
```

- [ ] **Step 4: Write the post serializer**

In `api/src/community/community.serializers.ts`:

```ts
import type { Client, CommunityPost, User } from "../generated/prisma/client.js";

type CommunityPostRow = CommunityPost & {
  client: Pick<Client, "code" | "firstName" | "lastName" | "phone"> | null;
  moderator: Pick<User, "name"> | null;
};

export function clientName(client: Pick<Client, "firstName" | "lastName">) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

export function serializeCommunityPost(row: CommunityPostRow) {
  return {
    id: row.id,
    branch_id: row.branchId,
    client_id: row.clientId,
    client_name: row.client ? clientName(row.client) : null,
    client_code: row.client?.code ?? null,
    client_phone: row.client?.phone ?? null,
    body: row.body,
    image: row.image,
    status: row.status,
    moderated_by: row.moderatedBy,
    moderated_by_name: row.moderator?.name ?? null,
    created_at: row.createdAt.toISOString()
  };
}
```

- [ ] **Step 5: Write the service**

In `api/src/community/community.service.ts`, follow `ExpensesService`:

- `listPosts(user, query)`: resolve the branch; `findMany` where `{ branchId, ...(query.status === "all" ? {} : { status: query.status }) }`; include `client: { select: { code, firstName, lastName, phone } }` and `moderator: { select: { name } }`; order by `createdAt desc, id desc`; take 200; return `{ rows: rows.map(serializeCommunityPost) }`.
- `moderatePost(user, id, input)`: resolve the branch; `findFirst({ where: { id, branchId }, include: postInclude })`; throw `new ApiError(404, "NOT_FOUND", "Community post not found.")` when absent; inside a `$transaction`, update `{ status: input.status, moderatedBy: user.id }` and write audit `community.post.moderate` with entity `community_post` and details `{ status: input.status }`; return the serialized updated row. Include the same `client` and `moderator` selections on the update.

- [ ] **Step 6: Write the controller and module**

`api/src/community/community.controller.ts` uses `@Controller("community")` and `@UseGuards(SessionGuard, PermissionGuard)`. The list route uses `community:read`; the moderate route uses `community:write`, `CsrfGuard`, and `@HttpCode(200)`. Validate the query and body with `ZodValidationPipe`.

`api/src/community/community.module.ts` imports `AuthModule` and provides `CommunityService` and `CommunityController`.

- [ ] **Step 7: Register the module and permissions**

- Add `CommunityModule` to `api/src/app.module.ts`.
- Add `"community:read"` and `"community:write"` to `GRANTABLE_PERMISSIONS` in `api/src/staff/staff.schemas.ts` (manager defaults already contain `community:*`).

- [ ] **Step 8: Run test to verify it passes**

Run: `npm --prefix api test -- test/community.e2e-spec.ts -t "lists branch posts and moderates pending posts"`

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/community api/src/app.module.ts api/src/staff/staff.schemas.ts api/test/community.e2e-spec.ts
git commit -m "feat(api): moderate community posts"
```

---

### Task 2: Challenge and team API

**Files:**
- Modify: `api/src/community/community.schemas.ts`
- Modify: `api/src/community/community.serializers.ts`
- Modify: `api/src/community/community.service.ts`
- Modify: `api/src/community/community.controller.ts`
- Test: `api/test/community.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 1's module, service, serializer file and test helpers.
- Produces:
  - `challengeCreateSchema`, `challengeUpdateSchema`, `challengeTeamCreateSchema` and their inferred types.
  - `serializeChallenge(row)` returning `{ id, branch_id, title, description, start_date, end_date, rules, status, created_at, teams }` where each team is `{ id, challenge_id, name, member_count }`.
  - `serializeChallengeTeam(row)` with the same team shape.
  - `CommunityService` methods: `listChallenges(user)`, `createChallenge(user, input)`, `updateChallenge(user, id, input)`, `removeChallenge(user, id)`, `listTeams(user, challengeId)`, `createTeam(user, challengeId, input)`, `removeTeam(user, challengeId, teamId)`.
  - Routes: `GET/POST /api/v1/community/challenges`, `PATCH/DELETE /api/v1/community/challenges/:id`, `GET/POST /api/v1/community/challenges/:id/teams`, `DELETE /api/v1/community/challenges/:challengeId/teams/:teamId`.

- [ ] **Step 1: Append the failing tests**

Append these cases inside the same `describe` block:

```ts
  it("creates, updates and deletes branch challenges with date validation", async () => {
    const created = await post("/community/challenges", {
      title: "February Burn",
      description: "Four weeks of strength",
      startDate: "2026-02-01",
      endDate: "2026-02-28",
      rules: "Check in at least twice a week"
    }).expect(201);
    expect(created.body).toMatchObject({
      branch_id: branchA.id,
      title: "February Burn",
      start_date: "2026-02-01",
      end_date: "2026-02-28",
      status: "draft",
      teams: []
    });

    const bad = await post("/community/challenges", {
      title: "Bad dates",
      startDate: "2026-02-10",
      endDate: "2026-02-01"
    }).expect(400);
    expect(bad.body.error.fields.endDate).toBeDefined();

    await post("/community/challenges", { title: "Missing end", startDate: "2026-02-01" }).expect(400);
    await post("/community/challenges", {
      title: "Bad status",
      startDate: "2026-03-01",
      endDate: "2026-03-02",
      status: "cancelled"
    }).expect(400);

    const foreign = await post(
      "/community/challenges",
      { title: "Branch B challenge", startDate: "2026-03-01", endDate: "2026-03-31" },
      managerB,
      managerBCsrf
    ).expect(201);

    const list = await manager.get("/api/v1/community/challenges").expect(200);
    expect(list.body.rows.map((row: { id: number }) => row.id)).toEqual([created.body.id]);

    const badUpdate = await patch(`/community/challenges/${created.body.id}`, {
      endDate: "2026-01-31"
    }).expect(400);
    expect(badUpdate.body.error.fields.endDate).toBeDefined();

    const updated = await patch(`/community/challenges/${created.body.id}`, {
      title: "February Burn 2",
      status: "active"
    }).expect(200);
    expect(updated.body).toMatchObject({
      title: "February Burn 2",
      status: "active",
      start_date: "2026-02-01",
      end_date: "2026-02-28"
    });

    await patch(`/community/challenges/${created.body.id}`, { description: "Updated description" }).expect(200);
    await patch(`/community/challenges/${foreign.body.id}`, { title: "Nope" }).expect(404);
    await remove(`/community/challenges/${foreign.body.id}`).expect(404);
    await remove(`/community/challenges/${created.body.id}`).expect(200);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.challenge.create", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.challenge.update", branchId: branchA.id } })
    ).toBe(2);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.challenge.delete", branchId: branchA.id } })
    ).toBe(1);
  });

  it("creates, lists and deletes challenge teams", async () => {
    const challenge = await post("/community/challenges", {
      title: "Team challenge",
      startDate: "2026-02-01",
      endDate: "2026-02-28"
    }).expect(201);

    const alpha = await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Alpha" }).expect(201);
    expect(alpha.body).toEqual({
      id: alpha.body.id,
      challenge_id: challenge.body.id,
      name: "Alpha",
      member_count: 0
    });
    const beta = await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Beta" }).expect(201);
    await post(`/community/challenges/${challenge.body.id}/teams`, { name: "" }).expect(400);

    const teams = await manager.get(`/api/v1/community/challenges/${challenge.body.id}/teams`).expect(200);
    expect(teams.body.rows.map((row: { name: string }) => row.name)).toEqual(["Alpha", "Beta"]);

    const challengeList = await manager.get("/api/v1/community/challenges").expect(200);
    expect(challengeList.body.rows[0].teams).toEqual([
      { id: alpha.body.id, challenge_id: challenge.body.id, name: "Alpha", member_count: 0 },
      { id: beta.body.id, challenge_id: challenge.body.id, name: "Beta", member_count: 0 }
    ]);

    await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Nope" }, managerB, managerBCsrf).expect(404);
    await remove(`/community/challenges/${challenge.body.id}/teams/${beta.body.id}`).expect(200);
    expect(
      (await manager.get(`/api/v1/community/challenges/${challenge.body.id}/teams`).expect(200)).body.rows.map(
        (row: { name: string }) => row.name
      )
    ).toEqual(["Alpha"]);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.team.create", branchId: branchA.id } })
    ).toBe(2);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.team.delete", branchId: branchA.id } })
    ).toBe(1);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix api test -- test/community.e2e-spec.ts -t "challenge"`

Expected: FAIL — `/api/v1/community/challenges` returns 404.

- [ ] **Step 3: Add the challenge schemas**

Append to `api/src/community/community.schemas.ts` (add the two helpers above the new schemas):

```ts
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const challengeFields = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    description: optionalText(5000),
    startDate: dateString,
    endDate: dateString,
    rules: optionalText(5000),
    status: z.enum(["draft", "active", "completed"]).optional()
  })
  .strict();

const datesInOrder = (input: { startDate: string; endDate: string }) =>
  input.endDate >= input.startDate;

export const challengeCreateSchema = challengeFields.refine(datesInOrder, {
  message: "End date cannot be before start date",
  path: ["endDate"]
});

export const challengeUpdateSchema = challengeFields
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field")
  .refine(
    (input) => !input.startDate || !input.endDate || datesInOrder({ startDate: input.startDate, endDate: input.endDate }),
    { message: "End date cannot be before start date", path: ["endDate"] }
  );

export const challengeTeamCreateSchema = z
  .object({ name: z.string().trim().min(1, "Team name is required").max(120) })
  .strict();

export type ChallengeCreateInput = z.infer<typeof challengeCreateSchema>;
export type ChallengeUpdateInput = z.infer<typeof challengeUpdateSchema>;
export type ChallengeTeamCreateInput = z.infer<typeof challengeTeamCreateSchema>;
```

- [ ] **Step 4: Add the challenge serializers**

Append to `api/src/community/community.serializers.ts`:

```ts
import { isoDate } from "../common/dates.js";
import type { Challenge, ChallengeTeam } from "../generated/prisma/client.js";

type TeamWithCount = ChallengeTeam & { _count: { members: number } };
type ChallengeWithTeams = Challenge & { teams: TeamWithCount[] };

export function serializeChallengeTeam(row: TeamWithCount) {
  return {
    id: row.id,
    challenge_id: row.challengeId,
    name: row.name,
    member_count: row._count.members
  };
}

export function serializeChallenge(row: ChallengeWithTeams) {
  return {
    id: row.id,
    branch_id: row.branchId,
    title: row.title,
    description: row.description,
    start_date: row.startDate ? isoDate(row.startDate) : null,
    end_date: row.endDate ? isoDate(row.endDate) : null,
    rules: row.rules,
    status: row.status,
    created_at: row.createdAt.toISOString(),
    teams: row.teams.map(serializeChallengeTeam)
  };
}
```

Combine the `import` statements so the file has one import from `../common/dates.js` and one from the generated client.

- [ ] **Step 5: Implement the challenge and team service methods**

In `api/src/community/community.service.ts` (add a local `nullableText` helper like the one in `expenses.service.ts`, plus the `dateOnly`/`isoDate` imports):

- Add `challengeInclude` with `teams: { include: { _count: { select: { members: true } } }, orderBy: [{ name: "asc" }, { id: "asc" }] }`.
- `listChallenges(user)`: resolve the branch; `findMany({ where: { branchId }, include: challengeInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })`; return `{ rows: rows.map(serializeChallenge) }`.
- `createChallenge(user, input)`: resolve the branch; create with `title`, nullable text fields, `startDate: dateOnly(input.startDate)`, `endDate: dateOnly(input.endDate)`, `status: input.status ?? "draft"`; include `challengeInclude`; audit `community.challenge.create` with `{ title, startDate, endDate }`; return the serialized row.
- `updateChallenge(user, id, input)`: load `{ id, branchId }` or throw `404 NOT_FOUND "Challenge not found."`. Merge dates with the existing values. If both merged dates exist and `end < start`, throw `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { endDate: "End date cannot be before start date" })`. Build an update object from the defined fields, converting dates with `dateOnly` and text with `nullableText`; update with `include: challengeInclude`; audit `community.challenge.update`; return the serialized row.
- `removeChallenge(user, id)`: load `{ id, branchId }` or `404`; delete inside a transaction with audit `community.challenge.delete`; return `{ deleted: true }`.
- `listTeams(user, challengeId)`: load the challenge `{ id, branchId }` or `404`; `findMany` teams where `challengeId` with `_count` include, ordered by `name asc, id asc`; return `{ rows: rows.map(serializeChallengeTeam) }`.
- `createTeam(user, challengeId, input)`: load the challenge `{ id, branchId }` or `404`; create the team with `challengeId` and `name`; include `_count`; audit `community.team.create`; return the serialized team.
- `removeTeam(user, challengeId, teamId)`: load the team with `{ id: teamId, challengeId, challenge: { branchId } }` (use `findFirst`) or `404 "Team not found."`; delete inside a transaction with audit `community.team.delete`; return `{ deleted: true }`.

- [ ] **Step 6: Add the controller routes**

Add to `api/src/community/community.controller.ts`:

- `@Get("challenges")`, `@Post("challenges")`, `@Patch("challenges/:id")`, `@Delete("challenges/:id")`.
- `@Get("challenges/:id/teams")`, `@Post("challenges/:id/teams")`, `@Delete("challenges/:challengeId/teams/:teamId")`.
- All reads use `community:read`; all writes use `community:write` and `CsrfGuard`.
- Use `ParseIntPipe` for ids and the Zod pipe for bodies.

- [ ] **Step 7: Run tests to verify they pass**

Run: `npm --prefix api test -- test/community.e2e-spec.ts`

Expected: all three cases PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src/community api/test/community.e2e-spec.ts
git commit -m "feat(api): add challenge and team management"
```

---

### Task 3: Team members, leaderboard, and community permissions

**Files:**
- Modify: `api/src/community/community.schemas.ts`
- Modify: `api/src/community/community.serializers.ts`
- Modify: `api/src/community/community.service.ts`
- Modify: `api/src/community/community.controller.ts`
- Test: `api/test/community.e2e-spec.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - `challengeMemberCreateSchema` and `ChallengeMemberCreateInput`.
  - `serializeChallengeMember(row)` returning `{ id, team_id, client_id, client_code, client_name, phone }`.
  - `CommunityService` methods: `listMembers(user, teamId)`, `addMember(user, teamId, input)`, `removeMember(user, teamId, clientId)`, `leaderboard(user, challengeId)`.
  - Routes: `GET/POST /api/v1/community/teams/:teamId/members`, `DELETE /api/v1/community/teams/:teamId/members/:clientId`, `GET /api/v1/community/challenges/:id/leaderboard`.
  - Leaderboard response: `{ rows: Array<{ rank, team_id, team_name, member_count, check_ins }> }`.

- [ ] **Step 1: Append the failing tests**

Append these cases inside the same `describe` block, and add `import { kolkataDateTime } from "../src/common/dates.js";` to the test imports:

```ts
  it("adds one team per client and cascades team members", async () => {
    const challenge = await post("/community/challenges", {
      title: "Member challenge",
      startDate: "2026-02-01",
      endDate: "2026-02-28"
    }).expect(201);
    const alpha = await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Alpha" }).expect(201);
    const beta = await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Beta" }).expect(201);

    const added = await post(`/community/teams/${alpha.body.id}/members`, { clientId: clientA.id }).expect(201);
    expect(added.body).toMatchObject({
      team_id: alpha.body.id,
      client_id: clientA.id,
      client_code: "A-1",
      client_name: "Asha Rao",
      phone: "9000000001"
    });

    const duplicate = await post(`/community/teams/${beta.body.id}/members`, { clientId: clientA.id }).expect(409);
    expect(duplicate.body.error.code).toBe("CLIENT_ALREADY_TEAMED");

    const foreign = await post(`/community/teams/${alpha.body.id}/members`, { clientId: clientB.id }).expect(400);
    expect(foreign.body.error.fields.clientId).toBeDefined();

    const members = await manager.get(`/api/v1/community/teams/${alpha.body.id}/members`).expect(200);
    expect(members.body.rows.map((row: { client_id: number }) => row.client_id)).toEqual([clientA.id]);

    const challengeList = await manager.get("/api/v1/community/challenges").expect(200);
    expect(challengeList.body.rows[0].teams).toEqual([
      { id: alpha.body.id, challenge_id: challenge.body.id, name: "Alpha", member_count: 1 },
      { id: beta.body.id, challenge_id: challenge.body.id, name: "Beta", member_count: 0 }
    ]);

    await remove(`/community/teams/${alpha.body.id}/members/${clientA.id}`).expect(200);
    await post(`/community/teams/${beta.body.id}/members`, { clientId: clientA.id }).expect(201);
    await remove(`/community/challenges/${challenge.body.id}/teams/${beta.body.id}`).expect(200);
    expect(await ctx.prisma.challengeMember.count({ where: { clientId: clientA.id } })).toBe(0);

    await managerB.get(`/api/v1/community/teams/${alpha.body.id}/members`).expect(404);
    await remove(`/community/challenges/${challenge.body.id}/teams/${alpha.body.id}`, managerB, managerBCsrf).expect(404);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.team.member.add", branchId: branchA.id } })
    ).toBe(2);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.team.member.remove", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "community.team.delete", branchId: branchA.id } })
    ).toBe(1);
  });

  it("ranks teams by members, then check-ins in range, then name", async () => {
    const challenge = await post("/community/challenges", {
      title: "Leaderboard challenge",
      startDate: "2026-02-01",
      endDate: "2026-02-28"
    }).expect(201);
    const challengeId = challenge.body.id;
    const alpha = await post(`/community/challenges/${challengeId}/teams`, { name: "Alpha" }).expect(201);
    const beta = await post(`/community/challenges/${challengeId}/teams`, { name: "Beta" }).expect(201);
    const gamma = await post(`/community/challenges/${challengeId}/teams`, { name: "Gamma" }).expect(201);
    const zeta = await post(`/community/challenges/${challengeId}/teams`, { name: "Zeta" }).expect(201);

    const extra = await Promise.all(
      ["A-2", "A-3", "A-4", "A-5", "A-6", "A-7"].map((code, index) =>
        ctx.prisma.client.create({
          data: {
            branchId: branchA.id,
            code,
            firstName: `Client ${index + 2}`,
            phone: `90000000${index + 2}`
          }
        })
      )
    );
    const [a2, a3, a4, a5, a6, a7] = extra;

    for (const clientId of [clientA.id, a2.id]) {
      await post(`/community/teams/${alpha.body.id}/members`, { clientId }).expect(201);
    }
    for (const clientId of [a3.id, a4.id]) {
      await post(`/community/teams/${beta.body.id}/members`, { clientId }).expect(201);
    }
    await post(`/community/teams/${gamma.body.id}/members`, { clientId: a5.id }).expect(201);
    for (const clientId of [a6.id, a7.id]) {
      await post(`/community/teams/${zeta.body.id}/members`, { clientId }).expect(201);
    }

    const checkIn = (clientId: number, date: string) =>
      ctx.prisma.attendance.create({
        data: { branchId: branchA.id, clientId, checkinAt: kolkataDateTime(date, "10:00") }
      });
    await checkIn(clientA.id, "2026-02-01");
    await checkIn(clientA.id, "2026-02-28");
    await checkIn(clientA.id, "2026-01-31");
    await checkIn(clientA.id, "2026-03-01");
    await checkIn(a2.id, "2026-02-10");
    await checkIn(a3.id, "2026-02-10");
    await checkIn(a4.id, "2026-02-11");
    for (const date of ["2026-02-05", "2026-02-06", "2026-02-07", "2026-02-08", "2026-02-09"]) {
      await checkIn(a5.id, date);
    }
    await checkIn(a6.id, "2026-02-10");
    await checkIn(a7.id, "2026-02-11");

    const board = await manager.get(`/api/v1/community/challenges/${challengeId}/leaderboard`).expect(200);
    expect(
      board.body.rows.map((row: { team_name: string; member_count: number; check_ins: number }) => [
        row.team_name,
        row.member_count,
        row.check_ins
      ])
    ).toEqual([
      ["Alpha", 2, 3],
      ["Beta", 2, 2],
      ["Zeta", 2, 2],
      ["Gamma", 1, 5]
    ]);
    expect(board.body.rows.map((row: { rank: number }) => row.rank)).toEqual([1, 2, 3, 4]);

    await managerB.get(`/api/v1/community/challenges/${challengeId}/leaderboard`).expect(404);
  });

  it("enforces community permissions and branch scope", async () => {
    const challenge = await post("/community/challenges", {
      title: "Permission challenge",
      startDate: "2026-02-01",
      endDate: "2026-02-28"
    }).expect(201);

    for (const agent of [desk, trainer]) {
      await agent.get("/api/v1/community/posts").expect(403);
      await agent.get("/api/v1/community/challenges").expect(403);
      await agent.get(`/api/v1/community/challenges/${challenge.body.id}/leaderboard`).expect(403);
      await agent.get(`/api/v1/community/challenges/${challenge.body.id}/teams`).expect(403);
    }
    await desk
      .post("/api/v1/community/posts/1/moderate")
      .set("x-csrf-token", deskCsrf)
      .send({ status: "approved" })
      .expect(403);
    await desk
      .post("/api/v1/community/challenges")
      .set("x-csrf-token", deskCsrf)
      .send({ title: "Nope", startDate: "2026-02-01", endDate: "2026-02-28" })
      .expect(403);
    await trainer
      .post(`/api/v1/community/challenges/${challenge.body.id}/teams`)
      .set("x-csrf-token", trainerCsrf)
      .send({ name: "Nope" })
      .expect(403);

    const branchBView = await managerB.get("/api/v1/community/challenges").expect(200);
    expect(branchBView.body.rows).toEqual([]);
    await post(`/community/challenges/${challenge.body.id}/teams`, { name: "Nope" }, managerB, managerBCsrf).expect(404);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix api test -- test/community.e2e-spec.ts -t "leaderboard"`

Expected: FAIL — `/api/v1/community/challenges/:id/leaderboard` returns 404.

- [ ] **Step 3: Add the member schema**

Append to `api/src/community/community.schemas.ts`:

```ts
export const challengeMemberCreateSchema = z
  .object({ clientId: z.number().int().positive() })
  .strict();

export type ChallengeMemberCreateInput = z.infer<typeof challengeMemberCreateSchema>;
```

- [ ] **Step 4: Add the member serializer**

Append to `api/src/community/community.serializers.ts`:

```ts
import type { ChallengeMember } from "../generated/prisma/client.js";

type ChallengeMemberRow = ChallengeMember & {
  client: Pick<Client, "code" | "firstName" | "lastName" | "phone">;
};

export function serializeChallengeMember(row: ChallengeMemberRow) {
  return {
    id: row.id,
    team_id: row.teamId,
    client_id: row.clientId,
    client_code: row.client.code,
    client_name: clientName(row.client),
    phone: row.client.phone
  };
}
```

Merge this generated-client import with the existing one.

- [ ] **Step 5: Implement members and the leaderboard**

In `api/src/community/community.service.ts`:

- `memberInclude = { client: { select: { code: true, firstName: true, lastName: true, phone: true } } } as const`.
- `listMembers(user, teamId)`: load the team with `{ id: teamId, challenge: { branchId } }` or `404 "Team not found."`; `findMany` members where `teamId`, include `memberInclude`, order by `id asc`; return `{ rows: rows.map(serializeChallengeMember) }`.
- `addMember(user, teamId, input)`: load the team including its `challengeId` and `challenge.branchId`; `404` when absent. Load the client with `{ id: input.clientId, branchId }`; when absent throw `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { clientId: "Choose a client in this branch" })`. Check `challengeMember.findFirst({ where: { clientId: input.clientId, team: { challengeId: team.challengeId } } })`; when found throw `new ApiError(409, "CLIENT_ALREADY_TEAMED", "This client is already on a team in this challenge.")`. Create the membership, include `memberInclude`, audit `community.team.member.add` with `{ teamId, clientId }`, return the serialized row.
- `removeMember(user, teamId, clientId)`: load `challengeMember.findFirst({ where: { teamId, clientId, team: { challenge: { branchId } } } })` or `404 "Team member not found."`; delete inside a transaction with audit `community.team.member.remove`; return `{ deleted: true }`.
- `leaderboard(user, challengeId)`: load the challenge with `{ id: challengeId, branchId }`, `startDate`, `endDate`, and `teams: { include: { members: { select: { clientId: true } } }, orderBy: [{ name: "asc" }, { id: "asc" }] }`; `404` when absent. Collect all member client ids. When there are members and both dates exist, `attendance.groupBy({ by: ["clientId"], where: { clientId: { in: ids }, checkinAt: { gte: kolkataDayStart(isoDate(startDate)), lte: kolkataDayEnd(isoDate(endDate)) } }, _count: { _all: true } })`; build a `Map` of client id to count. Map each team to `{ team_id, team_name, member_count, check_ins }`, sort by member count desc, check-ins desc, team name asc, then assign `rank` from 1. Return `{ rows }`.

- [ ] **Step 6: Add the controller routes**

Add to `api/src/community/community.controller.ts`:

- `@Get("teams/:teamId/members")`, `@Post("teams/:teamId/members")`, `@Delete("teams/:teamId/members/:clientId")`.
- `@Get("challenges/:id/leaderboard")`.
- Reads use `community:read`; writes use `community:write` and `CsrfGuard`.

- [ ] **Step 7: Run the full community spec**

Run: `npm --prefix api test -- test/community.e2e-spec.ts`

Expected: all six cases PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src/community api/test/community.e2e-spec.ts
git commit -m "feat(api): add challenge members and leaderboard"
```

---

### Task 4: Wallet categories and activities API

**Files:**
- Create: `api/src/wallet/wallet.schemas.ts`
- Create: `api/src/wallet/wallet.serializers.ts`
- Create: `api/src/wallet/wallet.service.ts`
- Create: `api/src/wallet/wallet.controller.ts`
- Create: `api/src/wallet/wallet.module.ts`
- Modify: `api/src/app.module.ts`
- Modify: `api/src/staff/staff.schemas.ts`
- Test: `api/test/wallet.e2e-spec.ts`

**Interfaces:**
- Consumes: `resolveBranchId`, `SessionUser`, `ApiError`, `writeAudit`, `PrismaService`.
- Produces:
  - `walletCategoryCreateSchema`, `walletCategoryUpdateSchema`, `walletActivityCreateSchema`, `walletActivityUpdateSchema` and their inferred types.
  - `serializeWalletCategory(row)` returning `{ id, branch_id, name, active }`.
  - `serializeWalletActivity(row)` returning `{ id, category_id, category_name, name, price_paise, sessions, active }`.
  - `WalletService` methods: `listCategories(user)`, `createCategory(user, input)`, `updateCategory(user, id, input)`, `removeCategory(user, id)`, `listActivities(user)`, `createActivity(user, input)`, `updateActivity(user, id, input)`, `removeActivity(user, id)`.
  - Routes: `GET/POST /api/v1/wallet/categories`, `PATCH/DELETE /api/v1/wallet/categories/:id`, `GET/POST /api/v1/wallet/activities`, `PATCH/DELETE /api/v1/wallet/activities/:id`.
- The shared e2e file declared here is appended to by Task 5. It uses the same users, branches, agents and `clientA`/`clientB` setup as the community spec.

- [ ] **Step 1: Write the failing test**

Create `api/test/wallet.e2e-spec.ts` with the shared setup and the first case:

```ts
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createUser, loginAgent } from "./helpers/auth.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

type Agent = ReturnType<typeof request.agent>;

describe("wallet", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let app: INestApplication;
  let branchA: { id: number };
  let branchB: { id: number };
  let manager: Agent;
  let managerCsrf: string;
  let managerB: Agent;
  let managerBCsrf: string;
  let desk: Agent;
  let deskCsrf: string;
  let trainer: Agent;
  let trainerCsrf: string;
  let clientA: { id: number };
  let clientB: { id: number };

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });

  afterAll(async () => {
    await ctx.close();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    branchA = await ctx.prisma.branch.create({ data: { name: "Branch A", code: "BRANCH-A" } });
    branchB = await ctx.prisma.branch.create({ data: { name: "Branch B", code: "BRANCH-B" } });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "owner", email: "owner@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "manager", email: "manager@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "front_desk", email: "desk@example.com" });
    await createUser(ctx.prisma, { branchId: branchA.id, role: "trainer", email: "trainer@example.com" });
    await createUser(ctx.prisma, { branchId: branchB.id, role: "manager", email: "manager-b@example.com" });
    ({ agent: manager, csrfToken: managerCsrf } = await loginAgent(app, "manager@example.com"));
    ({ agent: managerB, csrfToken: managerBCsrf } = await loginAgent(app, "manager-b@example.com"));
    ({ agent: desk, csrfToken: deskCsrf } = await loginAgent(app, "desk@example.com"));
    ({ agent: trainer, csrfToken: trainerCsrf } = await loginAgent(app, "trainer@example.com"));
    clientA = await ctx.prisma.client.create({
      data: { branchId: branchA.id, code: "A-1", firstName: "Asha", lastName: "Rao", phone: "9000000001" }
    });
    clientB = await ctx.prisma.client.create({
      data: { branchId: branchB.id, code: "B-1", firstName: "Bela", lastName: "Shah", phone: "9000000002" }
    });
  });

  function post(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.post(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function patch(path: string, body: Record<string, unknown>, agent = manager, csrf = managerCsrf) {
    return agent.patch(`/api/v1${path}`).set("x-csrf-token", csrf).send(body);
  }

  function remove(path: string, agent = manager, csrf = managerCsrf) {
    return agent.delete(`/api/v1${path}`).set("x-csrf-token", csrf);
  }

  it("manages branch categories and activities and blocks destructive deletes", async () => {
    const category = await post("/wallet/categories", { name: "Personal training" }).expect(201);
    expect(category.body).toMatchObject({
      branch_id: branchA.id,
      name: "Personal training",
      active: true
    });

    const foreign = await post(
      "/wallet/categories",
      { name: "Branch B category" },
      managerB,
      managerBCsrf
    ).expect(201);
    await ctx.prisma.walletCategory.create({ data: { name: "Global category", branchId: null } });

    const categories = await manager.get("/api/v1/wallet/categories").expect(200);
    expect(categories.body.rows.map((row: { id: number }) => row.id)).toEqual([category.body.id]);

    const activity = await post("/wallet/activities", {
      categoryId: category.body.id,
      name: "PT session",
      pricePaise: 150000,
      sessions: 1
    }).expect(201);
    expect(activity.body).toMatchObject({
      category_id: category.body.id,
      category_name: "Personal training",
      name: "PT session",
      price_paise: 150000,
      sessions: 1,
      active: true
    });

    await post("/wallet/activities", {
      categoryId: foreign.body.id,
      name: "Foreign activity",
      pricePaise: 100
    }).expect(400);

    const updated = await patch(`/wallet/activities/${activity.body.id}`, {
      pricePaise: 160000,
      sessions: null,
      active: false
    }).expect(200);
    expect(updated.body).toMatchObject({ price_paise: 160000, sessions: null, active: false });

    await patch(`/wallet/categories/${category.body.id}`, { name: "Nope" }, managerB, managerBCsrf).expect(404);

    const blockedCategory = await remove(`/wallet/categories/${category.body.id}`).expect(409);
    expect(blockedCategory.body.error.code).toBe("CATEGORY_IN_USE");

    await remove(`/wallet/activities/${activity.body.id}`).expect(200);
    await remove(`/wallet/categories/${category.body.id}`).expect(200);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.category.create", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.category.delete", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.create", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.update", branchId: branchA.id } })
    ).toBe(1);
    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.activity.delete", branchId: branchA.id } })
    ).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix api test -- test/wallet.e2e-spec.ts -t "manages branch categories"`

Expected: FAIL — `/api/v1/wallet/categories` returns 404.

- [ ] **Step 3: Write the catalog schemas**

In `api/src/wallet/wallet.schemas.ts`:

```ts
import { z } from "zod";

export const walletCategoryCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    active: z.boolean().optional()
  })
  .strict();

export const walletCategoryUpdateSchema = walletCategoryCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export const walletActivityCreateSchema = z
  .object({
    categoryId: z.number().int().positive(),
    name: z.string().trim().min(1, "Name is required").max(160),
    pricePaise: z.number().int().min(0),
    sessions: z.number().int().min(0).nullable().optional(),
    active: z.boolean().optional()
  })
  .strict();

export const walletActivityUpdateSchema = walletActivityCreateSchema
  .partial()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one field");

export type WalletCategoryCreateInput = z.infer<typeof walletCategoryCreateSchema>;
export type WalletCategoryUpdateInput = z.infer<typeof walletCategoryUpdateSchema>;
export type WalletActivityCreateInput = z.infer<typeof walletActivityCreateSchema>;
export type WalletActivityUpdateInput = z.infer<typeof walletActivityUpdateSchema>;
```

- [ ] **Step 4: Write the catalog serializers**

In `api/src/wallet/wallet.serializers.ts`:

```ts
import type { WalletActivity, WalletCategory } from "../generated/prisma/client.js";

type ActivityWithCategory = WalletActivity & { category: Pick<WalletCategory, "name"> };

export function serializeWalletCategory(row: WalletCategory) {
  return {
    id: row.id,
    branch_id: row.branchId,
    name: row.name,
    active: row.active
  };
}

export function serializeWalletActivity(row: ActivityWithCategory) {
  return {
    id: row.id,
    category_id: row.categoryId,
    category_name: row.category.name,
    name: row.name,
    price_paise: row.pricePaise,
    sessions: row.sessions,
    active: row.active
  };
}
```

- [ ] **Step 5: Write the service**

In `api/src/wallet/wallet.service.ts`:

- `categoryInclude`/`activityInclude`: `{ category: { select: { name: true } } }`.
- `listCategories`: resolve the branch; `findMany({ where: { branchId }, orderBy: { name: "asc" } })`; return `{ rows: rows.map(serializeWalletCategory) }`.
- `createCategory`: resolve the branch; create with `branchId`, `name`, `active: input.active ?? true`; audit `wallet.category.create`; return the serialized row.
- `updateCategory`: load `{ id, branchId }` or `404 "Wallet category not found."`; build the update object; audit `wallet.category.update`; return the serialized row.
- `removeCategory`: load `{ id, branchId }` or `404`; count activities where `categoryId`; when greater than zero throw `new ApiError(409, "CATEGORY_IN_USE", "Category has activities. Deactivate it instead.")`; delete inside a transaction with audit `wallet.category.delete`; return `{ deleted: true }`.
- `listActivities`: resolve the branch; `findMany({ where: { category: { branchId } }, include: activityInclude, orderBy: [{ name: "asc" }, { id: "asc" }] })`; return `{ rows }`.
- `assertCategory(tx, branchId, categoryId)`: `findFirst({ where: { id: categoryId, branchId } })`; when absent throw `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { categoryId: "Choose a category in this branch" })`.
- `createActivity`: resolve the branch; inside a transaction call `assertCategory`; create with `categoryId`, `name`, `pricePaise`, `sessions: input.sessions ?? null`, `active: input.active ?? true`; include `activityInclude`; audit `wallet.activity.create`; return the serialized row.
- `updateActivity`: load `{ id, category: { branchId } }` or `404 "Wallet activity not found."`; build the update object; when `categoryId` is defined call `assertCategory` inside the transaction; update with include; audit `wallet.activity.update`; return the serialized row.
- `removeActivity`: load `{ id, category: { branchId } }` or `404`; count transactions where `activityId`; when greater than zero throw `new ApiError(409, "ACTIVITY_IN_USE", "Activity has transactions. Deactivate it instead.")`; delete with audit `wallet.activity.delete`; return `{ deleted: true }`.

- [ ] **Step 6: Write the controller and module**

`api/src/wallet/wallet.controller.ts` uses `@Controller("wallet")` and `@UseGuards(SessionGuard, PermissionGuard)`. Reads use `wallet:read`; writes use `wallet:write` and `CsrfGuard`. Validate bodies with `ZodValidationPipe`.

`api/src/wallet/wallet.module.ts` imports `AuthModule` and provides `WalletService` and `WalletController`.

- [ ] **Step 7: Register the module and permissions**

- Add `WalletModule` to `api/src/app.module.ts`.
- Add `"wallet:read"` and `"wallet:write"` to `GRANTABLE_PERMISSIONS` in `api/src/staff/staff.schemas.ts` (manager defaults already contain `wallet:*`).

- [ ] **Step 8: Run test to verify it passes**

Run: `npm --prefix api test -- test/wallet.e2e-spec.ts -t "manages branch categories"`

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/wallet api/src/app.module.ts api/src/staff/staff.schemas.ts api/test/wallet.e2e-spec.ts
git commit -m "feat(api): add wallet categories and activities"
```

---

### Task 5: Wallet transactions and register API

**Files:**
- Modify: `api/src/wallet/wallet.schemas.ts`
- Modify: `api/src/wallet/wallet.serializers.ts`
- Modify: `api/src/wallet/wallet.service.ts`
- Modify: `api/src/wallet/wallet.controller.ts`
- Test: `api/test/wallet.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 4's module, helpers, `clientA`/`clientB`, and the catalog endpoints.
- Produces:
  - `walletTransactionCreateSchema`, `walletTransactionQuerySchema`, `walletRegisterQuerySchema` and their inferred types.
  - `serializeWalletTransaction(row)` returning `{ id, client_id, client_name, client_code, activity_id, activity_name, category_name, amount_paise, type, date, notes, created_at }`.
  - `WalletService` methods: `listTransactions(user, query)`, `createTransaction(user, input)`, `register(user, clientId)`.
  - Routes: `GET/POST /api/v1/wallet/transactions`, `GET /api/v1/wallet/register?clientId=`.
  - No `PATCH` or `DELETE` transaction route exists.

- [ ] **Step 1: Append the failing tests**

Append these cases inside the same `describe` block:

```ts
  it("records append-only credits and debits and returns the client register", async () => {
    const category = await post("/wallet/categories", { name: "PT" }).expect(201);
    const activity = await post("/wallet/activities", {
      categoryId: category.body.id,
      name: "PT session",
      pricePaise: 150000
    }).expect(201);

    const credit = await post("/wallet/transactions", {
      clientId: clientA.id,
      activityId: activity.body.id,
      amountPaise: 100000,
      type: "credit",
      date: "2026-02-10",
      notes: "Wallet top-up"
    }).expect(201);
    expect(credit.body).toMatchObject({
      client_id: clientA.id,
      client_name: "Asha Rao",
      client_code: "A-1",
      activity_id: activity.body.id,
      activity_name: "PT session",
      category_name: "PT",
      amount_paise: 100000,
      type: "credit",
      date: "2026-02-10",
      notes: "Wallet top-up"
    });

    const debit = await post("/wallet/transactions", {
      clientId: clientA.id,
      amountPaise: 30000,
      type: "debit",
      date: "2026-02-11"
    }).expect(201);
    expect(debit.body.activity_id).toBeNull();

    const list = await manager.get("/api/v1/wallet/transactions").expect(200);
    expect(list.body).toMatchObject({ total: 2, page: 1, limit: 25 });
    expect(list.body.rows.map((row: { id: number }) => row.id)).toEqual([debit.body.id, credit.body.id]);

    const filtered = await manager
      .get(`/api/v1/wallet/transactions?clientId=${clientA.id}`)
      .expect(200);
    expect(filtered.body.total).toBe(2);

    const register = await manager
      .get(`/api/v1/wallet/register?clientId=${clientA.id}`)
      .expect(200);
    expect(register.body).toMatchObject({
      client: { id: clientA.id, code: "A-1", name: "Asha Rao", phone: "9000000001" },
      credit_paise: 100000,
      debit_paise: 30000,
      balance_paise: 70000
    });
    expect(register.body.rows.map((row: { id: number }) => row.id)).toEqual([
      debit.body.id,
      credit.body.id
    ]);

    await post("/wallet/transactions", {
      clientId: clientA.id,
      amountPaise: 100000,
      type: "debit",
      date: "2026-02-12",
      notes: "Reverse credit"
    }).expect(201);
    const afterReverse = await manager
      .get(`/api/v1/wallet/register?clientId=${clientA.id}`)
      .expect(200);
    expect(afterReverse.body).toMatchObject({
      credit_paise: 100000,
      debit_paise: 130000,
      balance_paise: -30000
    });

    const before = await ctx.prisma.walletTransaction.count();
    await manager
      .patch(`/api/v1/wallet/transactions/${credit.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .send({ notes: "Nope" })
      .expect(404);
    await manager
      .delete(`/api/v1/wallet/transactions/${credit.body.id}`)
      .set("x-csrf-token", managerCsrf)
      .expect(404);
    expect(await ctx.prisma.walletTransaction.count()).toBe(before);

    const blockedActivity = await remove(`/wallet/activities/${activity.body.id}`).expect(409);
    expect(blockedActivity.body.error.code).toBe("ACTIVITY_IN_USE");
    const blockedCategory = await remove(`/wallet/categories/${category.body.id}`).expect(409);
    expect(blockedCategory.body.error.code).toBe("CATEGORY_IN_USE");

    await post("/wallet/transactions", {
      clientId: clientB.id,
      amountPaise: 100,
      type: "debit",
      date: "2026-02-10"
    }).expect(400);

    expect(
      await ctx.prisma.auditLog.count({ where: { action: "wallet.transaction.create", branchId: branchA.id } })
    ).toBe(3);
  });

  it("keeps wallet permissions, client scope and activity scope", async () => {
    const foreignCategory = await post(
      "/wallet/categories",
      { name: "Branch B category" },
      managerB,
      managerBCsrf
    ).expect(201);
    const foreignActivity = await post(
      "/wallet/activities",
      { categoryId: foreignCategory.body.id, name: "Branch B activity", pricePaise: 100 },
      managerB,
      managerBCsrf
    ).expect(201);

    await post("/wallet/transactions", {
      clientId: clientA.id,
      activityId: foreignActivity.body.id,
      amountPaise: 100,
      type: "debit",
      date: "2026-02-10"
    }).expect(400);

    const branchBView = await managerB.get("/api/v1/wallet/transactions").expect(200);
    expect(branchBView.body.total).toBe(0);
    await managerB.get(`/api/v1/wallet/register?clientId=${clientA.id}`).expect(404);

    for (const agent of [desk, trainer]) {
      await agent.get("/api/v1/wallet/categories").expect(403);
      await agent.get("/api/v1/wallet/activities").expect(403);
      await agent.get("/api/v1/wallet/transactions").expect(403);
      await agent.get(`/api/v1/wallet/register?clientId=${clientA.id}`).expect(403);
    }
    await desk
      .post("/api/v1/wallet/categories")
      .set("x-csrf-token", deskCsrf)
      .send({ name: "Nope" })
      .expect(403);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm --prefix api test -- test/wallet.e2e-spec.ts -t "append-only"`

Expected: FAIL — `/api/v1/wallet/transactions` returns 404.

- [ ] **Step 3: Add the transaction schemas**

Append to `api/src/wallet/wallet.schemas.ts` (add the two helpers above the new schemas):

```ts
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const walletTransactionCreateSchema = z
  .object({
    clientId: z.number().int().positive(),
    activityId: z.number().int().positive().nullable().optional(),
    amountPaise: z.number().int().min(1, "Amount must be greater than zero"),
    type: z.enum(["credit", "debit"]),
    date: dateString,
    notes: optionalText(2000)
  })
  .strict();

export const walletTransactionQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
    clientId: z.coerce.number().int().positive().optional(),
    from: dateString.optional(),
    to: dateString.optional()
  })
  .strict()
  .refine((input) => !input.from || !input.to || input.to >= input.from, {
    message: "End date cannot be before start date",
    path: ["to"]
  });

export const walletRegisterQuerySchema = z
  .object({ clientId: z.coerce.number().int().positive() })
  .strict();

export type WalletTransactionCreateInput = z.infer<typeof walletTransactionCreateSchema>;
export type WalletTransactionQuery = z.infer<typeof walletTransactionQuerySchema>;
export type WalletRegisterQuery = z.infer<typeof walletRegisterQuerySchema>;
```

- [ ] **Step 4: Add the transaction serializer**

Append to `api/src/wallet/wallet.serializers.ts`:

```ts
import { isoDate } from "../common/dates.js";
import type { Client, WalletTransaction } from "../generated/prisma/client.js";

type TransactionRow = WalletTransaction & {
  client: Pick<Client, "code" | "firstName" | "lastName">;
  activity: (Pick<WalletActivity, "name"> & { category: Pick<WalletCategory, "name"> }) | null;
};

export function transactionClientName(client: Pick<Client, "firstName" | "lastName">) {
  return [client.firstName, client.lastName].filter(Boolean).join(" ");
}

export function serializeWalletTransaction(row: TransactionRow) {
  return {
    id: row.id,
    client_id: row.clientId,
    client_name: transactionClientName(row.client),
    client_code: row.client.code,
    activity_id: row.activityId,
    activity_name: row.activity?.name ?? null,
    category_name: row.activity?.category.name ?? null,
    amount_paise: row.amountPaise,
    type: row.type,
    date: isoDate(row.date),
    notes: row.notes,
    created_at: row.createdAt.toISOString()
  };
}
```

Merge the `isoDate` import and the generated-client import with the existing ones.

- [ ] **Step 5: Implement transactions and the register**

In `api/src/wallet/wallet.service.ts` (add a local `nullableText` helper like the one in `expenses.service.ts`):

- `transactionInclude`: `{ client: { select: { code: true, firstName: true, lastName: true } }, activity: { select: { name: true, category: { select: { name: true } } } } }`.
- `transactionOrder`: `[{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }]`.
- `listTransactions(user, query)`: resolve the branch. Build `where` with `client: { branchId }`, optional `clientId`, and optional `date` bounds using `dateOnly(from)` / `dateOnly(to)`. Run `findMany` with include, order, pagination and `count` in a `$transaction`; return `{ rows, total, page: query.page, limit: query.limit }`.
- `createTransaction(user, input)`: resolve the branch. Inside a transaction: load the client with `{ id: input.clientId, branchId }`; when absent throw `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { clientId: "Choose a client in this branch" })`. When `input.activityId` is non-null, load `walletActivity.findFirst({ where: { id: input.activityId, category: { branchId } } })`; when absent throw `new ApiError(400, "VALIDATION_FAILED", "Validation failed", { activityId: "Choose an activity in this branch" })`. Create with `clientId`, `activityId: input.activityId ?? null`, `amountPaise`, `type`, `date: dateOnly(input.date)`, `notes: nullableText(input.notes)`; include `transactionInclude`; audit `wallet.transaction.create` with `{ clientId, amountPaise, type }`; return the serialized row.
- `register(user, clientId)`: resolve the branch; load the client `{ id: clientId, branchId }` with `{ id, code, firstName, lastName, phone }` or throw `404 "Client not found."`; `groupBy({ by: ["type"], where: { clientId }, _sum: { amountPaise: true } })`; compute `credit`, `debit`, `balance`; load the latest 200 transactions with include and order; return `{ client: { id, code, name, phone }, credit_paise, debit_paise, balance_paise, rows: rows.map(serializeWalletTransaction) }`.

- [ ] **Step 6: Add the controller routes**

Add to `api/src/wallet/wallet.controller.ts`:

- `@Get("transactions")` and `@Post("transactions")`.
- `@Get("register")`.
- Reads use `wallet:read`; the transaction write uses `wallet:write` and `CsrfGuard`.
- Do not add `@Patch` or `@Delete` transaction handlers.

- [ ] **Step 7: Run the full wallet spec**

Run: `npm --prefix api test -- test/wallet.e2e-spec.ts`

Expected: all three cases PASS.

- [ ] **Step 8: Commit**

```bash
git add api/src/wallet api/test/wallet.e2e-spec.ts
git commit -m "feat(api): add wallet transactions and register"
```

---

### Task 6: Community moderation screen

**Files:**
- Create: `frontend/src/app/(app)/community/page.tsx`
- Create: `frontend/src/components/community/moderation-queue.tsx`
- Modify: `frontend/src/lib/types.ts`
- Modify: `frontend/src/lib/navigation.ts`

**Interfaces:**
- Produces: `CommunityPostStatus`, `CommunityPostJson`, `CommunityPostsResponse`; `ModerationQueue` with props `{ initialData: CommunityPostsResponse }`; the `/community` route; nav items for Community and Challenges guarded by `community:read`.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export type CommunityPostStatus = "pending" | "approved" | "rejected";

export interface CommunityPostJson {
  id: number;
  branch_id: number | null;
  client_id: number | null;
  client_name: string | null;
  client_code: string | null;
  client_phone: string | null;
  body: string | null;
  image: string | null;
  status: CommunityPostStatus;
  moderated_by: number | null;
  moderated_by_name: string | null;
  created_at: string;
}

export interface CommunityPostsResponse {
  rows: CommunityPostJson[];
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/community/page.tsx`:

```tsx
import { ModerationQueue } from "@/components/community/moderation-queue";
import { apiGetServer } from "@/lib/api-server";
import type { CommunityPostsResponse } from "@/lib/types";

export default async function CommunityPage() {
  const data = await apiGetServer<CommunityPostsResponse>("/community/posts?status=pending");
  return <ModerationQueue initialData={data} />;
}
```

- [ ] **Step 3: Write the moderation queue**

Create `frontend/src/components/community/moderation-queue.tsx` as a client component:

- Props: `{ initialData: CommunityPostsResponse }`.
- `canWrite = can(user, "community:write")`.
- State `status` defaults to `"pending"`.
- Query key `["community", "posts", status]`; fetch `` `/community/posts?status=${status}` ``; use `initialData` only when `status === "pending"`; keep previous data while switching.
- Status select options: Pending, Approved, Rejected, All.
- Mutation: `POST /community/posts/:id/moderate` with `{ status: "approved" | "rejected" }`; after success toast, invalidate `["community", "posts"]`, and `router.refresh()`.
- Table columns: Client (name plus code/phone when present), Post (body plus an `Image` link when `image` is set), Submitted (`formatDateTime`), Status (`Badge`; `pending` outline, `approved` secondary, `rejected` destructive), Actions when `canWrite` (Approve and Reject buttons; disable while pending).
- Show errors in the same destructive banner pattern as `PayrollTable`.
- Title `Community`; subtitle `Moderate member posts for this branch.`; empty state `No posts in this queue.`

- [ ] **Step 4: Add the navigation items**

In the `Community & wallet` group in `frontend/src/lib/navigation.ts`, replace the two placeholder items with:

```ts
{ label: "Community", href: "/community", phase: "3b", permission: "community:read" },
{ label: "Challenges", href: "/community/challenges", phase: "3b", permission: "community:read" },
{ label: "Wallet", href: "/wallet", phase: "3b", permission: "wallet:read" },
{ label: "Transactions", href: "/wallet/transactions", phase: "3b", permission: "wallet:read" }
```

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/community`.

- [ ] **Step 6: Commit**

```bash
git add "frontend/src/app/(app)/community/page.tsx" frontend/src/components/community/moderation-queue.tsx frontend/src/lib/types.ts frontend/src/lib/navigation.ts
git commit -m "feat(web): add the community moderation queue"
```

---

### Task 7: Challenge management screen

**Files:**
- Create: `frontend/src/app/(app)/community/challenges/page.tsx`
- Create: `frontend/src/components/community/challenge-manager.tsx`
- Create: `frontend/src/components/community/challenge-detail.tsx`
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Consumes: Task 6's nav types.
- Produces:
  - `ChallengeStatus`, `ChallengeTeamJson`, `ChallengeJson`, `ChallengesResponse`, `TeamMemberJson`, `TeamMembersResponse`, `LeaderboardRow`, `LeaderboardResponse`.
  - `ChallengeManager` with props `{ initialData: ChallengesResponse; members: Member[] }`.
  - `ChallengeDetail` with props `{ challenge: ChallengeJson; members: Member[]; canWrite: boolean }`.
  - The `/community/challenges` route.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export type ChallengeStatus = "draft" | "active" | "completed";

export interface ChallengeTeamJson {
  id: number;
  challenge_id: number;
  name: string;
  member_count: number;
}

export interface ChallengeJson {
  id: number;
  branch_id: number | null;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  rules: string | null;
  status: ChallengeStatus;
  created_at: string;
  teams: ChallengeTeamJson[];
}

export interface ChallengesResponse {
  rows: ChallengeJson[];
}

export interface TeamMemberJson {
  id: number;
  team_id: number;
  client_id: number;
  client_code: string;
  client_name: string;
  phone: string;
}

export interface TeamMembersResponse {
  rows: TeamMemberJson[];
}

export interface LeaderboardRow {
  rank: number;
  team_id: number;
  team_name: string;
  member_count: number;
  check_ins: number;
}

export interface LeaderboardResponse {
  rows: LeaderboardRow[];
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/community/challenges/page.tsx`:

```tsx
import { ChallengeManager } from "@/components/community/challenge-manager";
import { apiGetServer } from "@/lib/api-server";
import type { ChallengesResponse, MembersResponse } from "@/lib/types";

export default async function ChallengesPage() {
  const [challenges, members] = await Promise.all([
    apiGetServer<ChallengesResponse>("/community/challenges"),
    apiGetServer<MembersResponse>("/members?status=active&limit=200")
  ]);
  return <ChallengeManager initialData={challenges} members={members.rows} />;
}
```

- [ ] **Step 3: Write the challenge manager**

Create `frontend/src/components/community/challenge-manager.tsx` as a client component:

- Props `{ initialData: ChallengesResponse; members: Member[] }`.
- `canWrite = can(user, "community:write")`.
- Query key `["community", "challenges"]`; `apiGet<ChallengesResponse>("/community/challenges")`; `initialData`.
- State `selectedId: number | null`; selected challenge is `data.rows.find((row) => row.id === selectedId) ?? data.rows[0] ?? null`.
- Challenge form state: `{ title, description, startDate, endDate, rules, status }`. New defaults: empty text, `startDate = todayISO()`, `endDate = todayISO()`, `status = "draft"`. Edit maps `start_date ?? todayISO()`, `end_date ?? todayISO()`.
- Create/update payload: `{ title: form.title.trim(), description: form.description, startDate: form.startDate, endDate: form.endDate, rules: form.rules, status: form.status }`; `POST /community/challenges` or `PATCH /community/challenges/:id`. After success: toast, close dialog, invalidate `["community", "challenges"]`, set `selectedId` to the saved id, `router.refresh()`.
- Delete: `DELETE /community/challenges/:id` with a confirmation dialog; after success clear selection, invalidate, refresh.
- Layout: header with `New challenge`; a challenge list (cards or table) showing title, dates, status badge, team count; selecting a row renders `<ChallengeDetail challenge={selected} members={members} canWrite={canWrite} />` below.
- Form dialog fields: title text required, description textarea, start date, end date (`min={form.startDate}`), rules textarea, status select (`Draft`, `Active`, `Completed`).
- Empty state: `No challenges yet.`

- [ ] **Step 4: Write the challenge detail**

Create `frontend/src/components/community/challenge-detail.tsx` as a client component:

- Props `{ challenge: ChallengeJson; members: Member[]; canWrite: boolean }`.
- Use `Tabs` with `Teams` and `Leaderboard`.
- Teams tab:
  - Render `challenge.teams` with name and member count.
  - Add-team input + button calls `POST /community/challenges/:id/teams` with the trimmed name; delete button calls `DELETE /community/challenges/:challengeId/teams/:teamId`. Both invalidate `["community", "challenges"]` and `["community", "teams"]`, then `router.refresh()`.
  - For each team, a `Members` button opens a panel/dialog that queries `["community", "teams", teamId, "members"]` and fetches `/community/teams/${teamId}/members`.
  - Member panel: table of `client_name`, `client_code`, `phone`, remove action. Remove calls `DELETE /community/teams/:teamId/members/:clientId`.
  - Add member: select from `members` (active branch members) and call `POST /community/teams/:teamId/members` with `{ clientId }`. Display the API error (the duplicate across teams returns 409) in the panel.
- Leaderboard tab: query `["community", "challenges", challenge.id, "leaderboard"]`; fetch `/community/challenges/${challenge.id}/leaderboard`; table columns Rank, Team, Members, Check-ins. Empty state `No teams yet.`
- After any team/member mutation, invalidate `["community", "challenges"]`, `["community", "teams"]` and `["community", "challenges", challenge.id, "leaderboard"]`, then `router.refresh()`.
- Show errors in a destructive banner.

- [ ] **Step 5: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/community/challenges`.

- [ ] **Step 6: Commit**

```bash
git add "frontend/src/app/(app)/community/challenges/page.tsx" frontend/src/components/community/challenge-manager.tsx frontend/src/components/community/challenge-detail.tsx frontend/src/lib/types.ts
git commit -m "feat(web): add the challenge management screen"
```

---

### Task 8: Wallet catalog screen

**Files:**
- Create: `frontend/src/app/(app)/wallet/page.tsx`
- Create: `frontend/src/components/wallet/wallet-catalog.tsx`
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Produces: `WalletCategoryJson`, `WalletCategoryListResponse`, `WalletActivityJson`, `WalletActivityListResponse`; `WalletCatalog` with props `{ initialCategories: WalletCategoryListResponse; initialActivities: WalletActivityListResponse }`; the `/wallet` route.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export interface WalletCategoryJson {
  id: number;
  branch_id: number | null;
  name: string;
  active: boolean;
}

export interface WalletCategoryListResponse {
  rows: WalletCategoryJson[];
}

export interface WalletActivityJson {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  price_paise: number;
  sessions: number | null;
  active: boolean;
}

export interface WalletActivityListResponse {
  rows: WalletActivityJson[];
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/wallet/page.tsx`:

```tsx
import { WalletCatalog } from "@/components/wallet/wallet-catalog";
import { apiGetServer } from "@/lib/api-server";
import type { WalletActivityListResponse, WalletCategoryListResponse } from "@/lib/types";

export default async function WalletPage() {
  const [categories, activities] = await Promise.all([
    apiGetServer<WalletCategoryListResponse>("/wallet/categories"),
    apiGetServer<WalletActivityListResponse>("/wallet/activities")
  ]);
  return <WalletCatalog initialCategories={categories} initialActivities={activities} />;
}
```

- [ ] **Step 3: Write the catalog component**

Create `frontend/src/components/wallet/wallet-catalog.tsx` as a client component:

- Props `{ initialCategories: WalletCategoryListResponse; initialActivities: WalletActivityListResponse }`.
- `canWrite = can(user, "wallet:write")`.
- Two React Query hooks: key `["wallet", "categories"]` and `["wallet", "activities"]`, each with its initial data.
- Category dialog state: `{ name, active }`; create/update `POST/PATCH /wallet/categories`; delete `DELETE /wallet/categories/:id` with a confirmation dialog.
- Activity dialog state: `{ categoryId, name, pricePaise, sessions, active }`; create/update `POST/PATCH /wallet/activities`; delete `DELETE /wallet/activities/:id`. `sessions` is sent as `null` when the input is blank, otherwise a number.
- Category form: name text required, active checkbox/select.
- Activity form: category select from the categories response (required), name text, `MoneyInput` for price, sessions number, active select.
- Tables:
  - Categories: Name, Active badge, Actions.
  - Activities: Name, Category, Price (`formatINR`), Sessions (`—` when null), Active badge, Actions.
- Deletion errors are rendered in a destructive banner; a `CATEGORY_IN_USE` or `ACTIVITY_IN_USE` response tells the user to deactivate instead.
- After every mutation, invalidate both wallet query keys and `router.refresh()`.
- Title `Wallet`; subtitle `Categories, activities and prices for this branch.`; empty states `No categories yet.` and `No activities yet.`

- [ ] **Step 4: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/wallet`.

- [ ] **Step 5: Commit**

```bash
git add "frontend/src/app/(app)/wallet/page.tsx" frontend/src/components/wallet/wallet-catalog.tsx frontend/src/lib/types.ts
git commit -m "feat(web): add the wallet catalog screen"
```

---

### Task 9: Wallet transactions screen

**Files:**
- Create: `frontend/src/app/(app)/wallet/transactions/page.tsx`
- Create: `frontend/src/components/wallet/wallet-transactions.tsx`
- Modify: `frontend/src/lib/types.ts`

**Interfaces:**
- Consumes: Task 8's wallet catalog types and Task 5's transaction/register routes.
- Produces:
  - `WalletTransactionType`, `WalletTransactionJson`, `WalletTransactionsResponse`, `WalletRegisterResponse`.
  - `WalletTransactions` with props `{ initialTransactions: WalletTransactionsResponse; activities: WalletActivityJson[] }`.
  - The `/wallet/transactions` route.

- [ ] **Step 1: Add the types**

Append to `frontend/src/lib/types.ts`:

```ts
export type WalletTransactionType = "credit" | "debit";

export interface WalletTransactionJson {
  id: number;
  client_id: number;
  client_name: string;
  client_code: string;
  activity_id: number | null;
  activity_name: string | null;
  category_name: string | null;
  amount_paise: number;
  type: WalletTransactionType;
  date: string;
  notes: string | null;
  created_at: string;
}

export interface WalletTransactionsResponse {
  rows: WalletTransactionJson[];
  total: number;
  page: number;
  limit: number;
}

export interface WalletRegisterResponse {
  client: { id: number; code: string; name: string; phone: string };
  credit_paise: number;
  debit_paise: number;
  balance_paise: number;
  rows: WalletTransactionJson[];
}
```

- [ ] **Step 2: Add the page**

Create `frontend/src/app/(app)/wallet/transactions/page.tsx`:

```tsx
import { WalletTransactions } from "@/components/wallet/wallet-transactions";
import { apiGetServer } from "@/lib/api-server";
import type {
  WalletActivityListResponse,
  WalletTransactionsResponse
} from "@/lib/types";

export default async function WalletTransactionsPage() {
  const [transactions, activities] = await Promise.all([
    apiGetServer<WalletTransactionsResponse>("/wallet/transactions?page=1&limit=25"),
    apiGetServer<WalletActivityListResponse>("/wallet/activities")
  ]);
  return (
    <WalletTransactions
      initialTransactions={transactions}
      activities={activities.rows}
    />
  );
}
```

- [ ] **Step 3: Write the transactions component**

Create `frontend/src/components/wallet/wallet-transactions.tsx` as a client component:

- Props `{ initialTransactions: WalletTransactionsResponse; activities: WalletActivityJson[] }`.
- `canWrite = can(user, "wallet:write")`.
- Member search state: `search`, debounced `debouncedSearch`, `selected: Member | null`. Query `["members", "wallet", debouncedSearch]` with `/members?q=${encodeURIComponent(debouncedSearch)}&limit=10`, enabled when the search is non-empty. Render results as buttons; clicking one selects the member and clears the search.
- Register query: `["wallet", "register", selected?.id]`, fetch `/wallet/register?clientId=${selected.id}`, enabled when selected. Show credit, debit and balance cards with `formatINR`, plus a table of the latest 200 rows (Date, Activity, Type, Amount, Notes). `Amount` uses a leading `+` for credit and `-` for debit.
- Recent transactions query: `["wallet", "transactions", page]`, fetch `/wallet/transactions?page=${page}&limit=25`; use `initialTransactions` on page 1. Table columns Client (name plus code), Date, Activity (`activity_name ?? "—"`), Type badge, Amount, Notes. Pagination buttons follow `ExpenseTable`.
- Add-transaction dialog: only reachable when `selected` is set. Form state `{ activityId, amountPaise, type, date, notes }`; defaults `activityId = "none"`, `amountPaise = 0`, `type = "debit"`, `date = todayISO()`, `notes = ""`. Activity select includes `None` plus the activities from props. Payload `{ clientId: selected.id, activityId: form.activityId === "none" ? null : Number(form.activityId), amountPaise, type, date, notes }`; `POST /wallet/transactions`. After success: toast, close, invalidate `["wallet"]`, `router.refresh()`.
- When no client is selected, the register card shows `Search for a member to open their wallet register.` and the add button is hidden.
- Title `Wallet transactions`; subtitle `Record credits and debits; history is never edited.`; errors in a destructive banner.

- [ ] **Step 4: Verify**

Run: `npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack`

Expected: PASS; the build output lists `/wallet/transactions`.

- [ ] **Step 5: Commit**

```bash
git add "frontend/src/app/(app)/wallet/transactions/page.tsx" frontend/src/components/wallet/wallet-transactions.tsx frontend/src/lib/types.ts
git commit -m "feat(web): add the wallet transactions screen"
```

---

### Task 10: Exit evidence and browser walkthrough

**Files:**
- Modify: `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`

**Interfaces:**
- Consumes every route and screen from Tasks 1–9 and the local dev database seeded by `api/prisma/seed.ts` (`admin@ydl.local`, `narayan@ydl.local`, `sonam@ydl.local`, password `admin123`). A `manager@ydl.local` account exists locally; if its password is unknown, the owner resets it through `/staff` before the manager checks.

- [ ] **Step 1: Run the full suite**

Run:

```bash
npm --prefix api test && npm test && npm --prefix frontend run typecheck && npm --prefix frontend run lint && npm --prefix frontend run build -- --webpack
```

Expected: all API tests pass (including the 9 new cases), the legacy suite passes, and typecheck/lint/build pass. Record the actual counts.

- [ ] **Step 2: Start the local stack**

```bash
docker start phase-3-reports-settings-postgres-1 phase-3-reports-settings-redis-1
npm --prefix api run build
npm --prefix api start > /tmp/opencode/slice3-api.log 2>&1 &
npm --prefix frontend start -- -p 3101 > /tmp/opencode/slice3-web.log 2>&1 &
```

Wait until `http://localhost:3101/login` responds. Record the PIDs and stop both servers before finishing.

- [ ] **Step 3: Create a pending community post for the walkthrough**

Run:

```bash
docker exec phase-3-reports-settings-postgres-1 psql -U ydl -d ydl -c \
  "INSERT INTO community_posts (branch_id, client_id, body, status) SELECT branch_id, id, 'Slice 3 walkthrough post', 'pending' FROM clients ORDER BY id LIMIT 1;"
```

Expected: `INSERT 0 1`.

- [ ] **Step 4: Walk the routes in a browser**

Open `http://localhost:3101` and check:

| Account | Check |
|---|---|
| Unauthenticated | `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions` redirect to `/login` |
| `admin@ydl.local` | `/community` → the pending post appears; Approve removes it from the pending queue; the approved filter shows it |
| `admin@ydl.local` | `/community/challenges` → create a challenge dated today to +30 days, add teams `Alpha` and `Beta`, add two seeded members, check the leaderboard ordering |
| `admin@ydl.local` | `/wallet` → create a category and an activity; edit the activity price; deleting the category shows the in-use error |
| `admin@ydl.local` | `/wallet/transactions` → search for a seeded member, add a credit and a debit, verify the balance is credits minus debits, and verify no edit/delete action exists |
| `manager@ydl.local` | all four routes load; the Community & wallet nav group is visible with four items |
| `sonam@ydl.local` (front desk) | each of the four routes returns the 403 page; the nav group is absent |
| `narayan@ydl.local` (trainer) | each of the four routes returns the 403 page; the nav group is absent |

- [ ] **Step 5: Record the evidence**

Append to `docs/superpowers/plans/2026-11-11-phase-3b-evidence.md`:

```markdown
## Slice 3: Community and wallet

Completed 2026-11-11.

### Scope shipped

- Community post moderation with pending/approved/rejected filters and an audit entry.
- Challenge CRUD with required dates, teams, one team per client per challenge, and a leaderboard ranked by member count, in-range check-ins, then team name.
- Wallet category and activity management with destructive-delete guards.
- Append-only wallet credits/debits, reversing entries, transaction register and all-time balance.
- Permissions `community:read/write` and `wallet:read/write`; manager defaults already grant both modules.
- Four screens: `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions`.

### Files added

- `api/src/community/*`
- `api/src/wallet/*`
- `api/test/community.e2e-spec.ts`
- `api/test/wallet.e2e-spec.ts`
- `frontend/src/app/(app)/community/page.tsx`
- `frontend/src/app/(app)/community/challenges/page.tsx`
- `frontend/src/app/(app)/wallet/page.tsx`
- `frontend/src/app/(app)/wallet/transactions/page.tsx`
- `frontend/src/components/community/*`
- `frontend/src/components/wallet/*`

### Files modified

- `api/src/app.module.ts` — register the two modules.
- `api/src/staff/staff.schemas.ts` — grantable permissions.
- `frontend/src/lib/navigation.ts` — four items under Community & wallet.
- `frontend/src/lib/types.ts` — community and wallet types.

### Suite results

| Check | Command | Result |
|---|---|---|
| API | `npm --prefix api test` | FILL: test files and test counts |
| Legacy | `npm test` | FILL |
| Frontend types | `npm --prefix frontend run typecheck` | FILL |
| Frontend lint | `npm --prefix frontend run lint` | FILL |
| Frontend build | `npm --prefix frontend run build -- --webpack` | FILL; routes `/community`, `/community/challenges`, `/wallet`, `/wallet/transactions` emitted |

### Browser walkthrough

FILL the table from Step 4 with PASS/FAIL per row.

### Notes

- No schema migration was written or run.
- No dependency was added.
- Wallet transactions are append-only; corrections are reversing entries.
- Legacy rows with a null branch remain invisible to branch-scoped admin queries.
```

- [ ] **Step 6: Commit**

```bash
git add docs/superpowers/plans/2026-11-11-phase-3b-evidence.md
git commit -m "docs: record the Phase 3b community and wallet exit"
```

---

## Self-Review

- Spec coverage: post moderation, challenge CRUD, teams, one team per client, leaderboard, wallet categories, activities, append-only transactions, register, branch scope, permissions, four screens and the exit test all map to Tasks 1–10.
- Interfaces are consistent: serializers, schema names and route paths match between the API tasks and the frontend types/components. Wallet transaction routes are `GET/POST` only.
- The five Review Focus items each have a named test in Tasks 2–5.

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
});

import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { kolkataDateTime } from "../src/common/dates.js";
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
        data: {
          branchId: branchA.id,
          clientId,
          checkinAt: kolkataDateTime(date, "10:00"),
          checkoutAt: kolkataDateTime(date, "11:00")
        }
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
});

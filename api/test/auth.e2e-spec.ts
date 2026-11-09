import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashScrypt } from "../src/auth/password.js";
import { resetDb } from "./helpers/db.js";
import { createTestApp } from "./helpers/test-app.js";

describe("auth", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let branchId: number;
  let ownerId: number;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    const branch = await ctx.prisma.branch.create({
      data: { name: "619 Fitness Studio (Kalyanpur)", code: "KALYANPUR" }
    });
    branchId = branch.id;
    const owner = await ctx.prisma.user.create({
      data: {
        branchId: branch.id,
        role: "owner",
        name: "Abhishek Katiyar",
        email: "admin@ydl.local",
        passwordHash: hashScrypt("admin123")
      }
    });
    ownerId = owner.id;
    await ctx.prisma.userBranch.create({ data: { userId: owner.id, branchId: branch.id } });
  });

  beforeEach(async () => {
    const keys = await ctx.redis.keys("login:fail:*");
    if (keys.length > 0) await ctx.redis.del(...keys);
  });

  afterAll(async () => ctx.close());

  it("anonymous /auth/me creates a session and returns a csrf token", async () => {
    const agent = request.agent(ctx.app.getHttpServer());
    const res = await agent.get("/api/v1/auth/me").expect(200);
    expect(res.body.user).toBeNull();
    expect(res.body.branch).toMatchObject({ id: branchId, code: "KALYANPUR" });
    expect(res.body.csrfToken.length).toBeGreaterThanOrEqual(20);
    expect(String(res.headers["set-cookie"])).toMatch(/ydl_session=/);
  });

  it("login rejects a missing csrf token", async () => {
    const res = await request(ctx.app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "admin@ydl.local", password: "admin123" })
      .expect(403);
    expect(res.body.error.code).toBe("CSRF_INVALID");
  });

  it("login rejects wrong credentials", async () => {
    const agent = request.agent(ctx.app.getHttpServer());
    const anon = await agent.get("/api/v1/auth/me").expect(200);
    const res = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", anon.body.csrfToken)
      .send({ email: "admin@ydl.local", password: "wrong" })
      .expect(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("login returns the user and a live session cookie", async () => {
    const agent = request.agent(ctx.app.getHttpServer());
    const anon = await agent.get("/api/v1/auth/me").expect(200);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", anon.body.csrfToken)
      .send({ email: "admin@ydl.local", password: "admin123" })
      .expect(200);

    expect(login.body.user).toEqual({
      id: ownerId,
      name: "Abhishek Katiyar",
      email: "admin@ydl.local",
      role: "owner",
      branch_id: branchId,
      permissions: ["*"]
    });

    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.user.email).toBe("admin@ydl.local");
    expect(me.body.csrfToken).toBe(login.body.csrfToken);
  });

  it("logout destroys the session", async () => {
    const agent = request.agent(ctx.app.getHttpServer());
    const anon = await agent.get("/api/v1/auth/me").expect(200);
    const login = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", anon.body.csrfToken)
      .send({ email: "admin@ydl.local", password: "admin123" })
      .expect(200);

    await agent
      .post("/api/v1/auth/logout")
      .set("x-csrf-token", login.body.csrfToken)
      .expect(204);

    const me = await agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.user).toBeNull();
  });

  it("throttles the eleventh failed login for the same ip and email", async () => {
    const email = `throttle-${Date.now()}@ydl.local`;
    const agent = request.agent(ctx.app.getHttpServer());
    const anon = await agent.get("/api/v1/auth/me").expect(200);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      await agent
        .post("/api/v1/auth/login")
        .set("x-csrf-token", anon.body.csrfToken)
        .send({ email, password: "wrong" })
        .expect(401);
    }

    const blocked = await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", anon.body.csrfToken)
      .send({ email, password: "wrong" })
      .expect(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_ATTEMPTS");
  });

  it("rewrites a scrypt hash to argon2id on login", async () => {
    const agent = request.agent(ctx.app.getHttpServer());
    const anon = await agent.get("/api/v1/auth/me").expect(200);
    await agent
      .post("/api/v1/auth/login")
      .set("x-csrf-token", anon.body.csrfToken)
      .send({ email: "admin@ydl.local", password: "admin123" })
      .expect(200);

    const owner = await ctx.prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
    expect(owner.passwordHash.startsWith("$argon2id$")).toBe(true);
  });
});

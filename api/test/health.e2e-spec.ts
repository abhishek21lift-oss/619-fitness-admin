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

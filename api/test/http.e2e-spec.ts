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

import { expect, it } from "vitest";
import { AiQuotaService } from "../src/ai/ai.quota.js";
import type { RedisService } from "../src/db/redis.service.js";

it("fails closed when Redis is unreachable", async () => {
  const redis = {
    get: async () => {
      throw new Error("down");
    },
    incr: async () => {
      throw new Error("down");
    },
    expire: async () => 0,
    decr: async () => 0
  } as unknown as RedisService;
  const quota = new AiQuotaService(redis);
  await expect(quota.check(1, 1)).rejects.toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
});

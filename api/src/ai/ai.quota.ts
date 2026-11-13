import { Injectable, Logger } from "@nestjs/common";
import { ApiError } from "../common/api-error.js";
import { todayISO } from "../common/dates.js";
import { loadEnv } from "../config/env.js";
import { RedisService } from "../db/redis.service.js";

function quotaExceeded(message: string) {
  return new ApiError(429, "AI_QUOTA_EXCEEDED", message);
}

@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name);

  constructor(private readonly redis: RedisService) {}

  async check(userId: number, branchId: number) {
    const env = loadEnv();
    const monthKey = `ai:spend:${branchId}:${todayISO().slice(0, 7)}`;
    try {
      const spend = Number((await this.redis.get(monthKey)) ?? 0);
      if (spend >= env.AI_MONTHLY_BUDGET_PAISE) {
        throw quotaExceeded(
          "The monthly AI budget for this branch is exhausted. It resets at the start of next month."
        );
      }

      const dailyKey = `ai:quota:${userId}:${todayISO()}`;
      const count = await this.redis.incr(dailyKey);
      if (count === 1) await this.redis.expire(dailyKey, 172800);
      if (count > env.AI_DAILY_QUOTA) {
        await this.redis.decr(dailyKey);
        throw quotaExceeded("The daily AI limit is reached. Try again tomorrow.");
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, "AI_UNAVAILABLE", "The AI service is unavailable.");
    }
  }

  async recordSpend(branchId: number, promptTokens: number, completionTokens: number) {
    const env = loadEnv();
    const cost = Math.round(
      (promptTokens * env.AI_INPUT_PRICE_PAISE_PER_1K +
        completionTokens * env.AI_OUTPUT_PRICE_PAISE_PER_1K) /
        1000
    );
    try {
      const monthKey = `ai:spend:${branchId}:${todayISO().slice(0, 7)}`;
      const total = await this.redis.incrBy(monthKey, cost);
      if (total === cost) await this.redis.expire(monthKey, 35 * 86400);
    } catch {
      this.logger.warn(`Failed to record AI spend for branch ${branchId}`);
    }
  }
}

import { Injectable } from "@nestjs/common";
import { PrismaService } from "../db/prisma.service.js";
import { RedisService } from "../db/redis.service.js";

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  live() {
    return { status: "ok" as const };
  }

  async ready() {
    const database = await this.prisma
      .$queryRaw`SELECT 1`
      .then(() => true)
      .catch(() => false);
    const redis = await this.redis
      .ping()
      .then((reply: string) => reply === "PONG")
      .catch(() => false);

    return { status: database && redis ? ("ok" as const) : ("error" as const), database, redis };
  }
}

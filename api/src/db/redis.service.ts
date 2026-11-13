import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";
import { loadEnv } from "../config/env.js";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor() {
    this.client = new Redis(loadEnv().REDIS_URL, { maxRetriesPerRequest: 1 });
  }

  ping() {
    return this.client.ping();
  }

  incr(key: string) {
    return this.client.incr(key);
  }

  incrBy(key: string, amount: number) {
    return this.client.incrby(key, amount);
  }

  decr(key: string) {
    return this.client.decr(key);
  }

  expire(key: string, seconds: number) {
    return this.client.expire(key, seconds);
  }

  get(key: string) {
    return this.client.get(key);
  }

  del(...keys: string[]) {
    return this.client.del(...keys);
  }

  keys(pattern: string) {
    return this.client.keys(pattern);
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => this.client.disconnect());
  }
}

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createTestApp } from "./helpers/test-app.js";
import { resetDb } from "./helpers/db.js";

describe("seed", () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    execFileSync("npm", ["run", "db:seed"], { cwd: new URL("..", import.meta.url), env: process.env, stdio: "pipe" });
  });

  afterAll(async () => ctx.close());

  it("creates the demo owner and branch", async () => {
    const owner = await ctx.prisma.user.findUnique({ where: { email: "admin@ydl.local" } });
    expect(owner?.role).toBe("owner");
    expect(owner?.passwordHash.startsWith("scrypt$")).toBe(true);
    const branch = await ctx.prisma.branch.findUnique({ where: { code: "KALYANPUR" } });
    expect(branch?.name).toBe("619 Fitness Studio (Kalyanpur)");
  });

  it("is idempotent", async () => {
    const before = await ctx.prisma.user.count();
    execFileSync("npm", ["run", "db:seed"], { cwd: new URL("..", import.meta.url), env: process.env, stdio: "pipe" });
    expect(await ctx.prisma.user.count()).toBe(before);
  });
});

import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module.js";
import { AuthModule } from "../src/auth/auth.module.js";
import { resolveBranchId } from "../src/auth/branch-scope.js";
import { SESSION_COOKIE, type SessionRequest } from "../src/auth/auth.types.js";
import { AuthService } from "../src/auth/auth.service.js";
import { PermissionGuard } from "../src/auth/permission.guard.js";
import { RequirePermission } from "../src/auth/require-permission.decorator.js";
import { SessionGuard } from "../src/auth/session.guard.js";
import { configureApp } from "../src/app.setup.js";
import { PrismaService } from "../src/db/prisma.service.js";
import { resetDb } from "./helpers/db.js";

@Controller("test")
@UseGuards(SessionGuard, PermissionGuard)
class PermissionsController {
  @Get("payroll")
  @RequirePermission("payroll:write")
  payroll() {
    return { ok: true };
  }

  @Get("assigned")
  @RequirePermission("members:assigned")
  assigned() {
    return { ok: true };
  }

  @Get("branch")
  @RequirePermission("members:read")
  branch(@Req() req: SessionRequest) {
    const header = req.header("x-branch-id");
    return { branchId: resolveBranchId(req.user!, header ? Number(header) : undefined) };
  }
}

describe("permissions", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const cookies: Record<string, string> = {};
  let branch2Id: number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, AuthModule],
      controllers: [PermissionsController],
      providers: [PermissionGuard]
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    await resetDb(prisma);

    const branch1 = await prisma.branch.create({ data: { name: "Kalyanpur", code: "KALYANPUR" } });
    const branch2 = await prisma.branch.create({ data: { name: "Civil Lines", code: "CIVIL" } });
    branch2Id = branch2.id;

    const roles = ["owner", "manager", "front_desk", "trainer"] as const;
    const auth = app.get(AuthService, { strict: false });
    for (const role of roles) {
      const user = await prisma.user.create({
        data: {
          branchId: branch1.id,
          role,
          name: role,
          email: `${role}@ydl.local`,
          passwordHash: "unused"
        }
      });
      await prisma.userBranch.create({ data: { userId: user.id, branchId: branch1.id } });
      const session = await auth.createSession(user.id);
      cookies[role] = `${SESSION_COOKIE}=${session.raw}`;
    }
  });

  afterAll(async () => app?.close());

  it.each(["front_desk", "trainer"])("%s is denied payroll:write", async (role) => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/test/payroll")
      .set("cookie", cookies[role])
      .expect(403);
    expect(res.body.error.code).toBe("PERMISSION_DENIED");
  });

  it.each(["owner", "manager"])("%s is allowed payroll:write", async (role) => {
    await request(app.getHttpServer())
      .get("/api/v1/test/payroll")
      .set("cookie", cookies[role])
      .expect(200);
  });

  it("trainer is allowed members:assigned", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/test/assigned")
      .set("cookie", cookies.trainer)
      .expect(200);
  });

  it("denies a branch outside the user's links", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/test/branch")
      .set("cookie", cookies.front_desk)
      .set("x-branch-id", String(branch2Id))
      .expect(403);
    expect(res.body.error.code).toBe("BRANCH_FORBIDDEN");
  });

  it("allows the owner to request any branch", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/test/branch")
      .set("cookie", cookies.owner)
      .set("x-branch-id", String(branch2Id))
      .expect(200);
    expect(res.body.branchId).toBe(branch2Id);
  });
});

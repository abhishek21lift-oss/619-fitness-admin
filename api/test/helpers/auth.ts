import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { hashScrypt } from "../../src/auth/password.js";
import type { PrismaService } from "../../src/db/prisma.service.js";

export async function createUser(
  prisma: PrismaService,
  input: {
    branchId: number;
    role: string;
    email: string;
    name?: string;
    permissionsJson?: Record<string, unknown>;
  }
) {
  const user = await prisma.user.create({
    data: {
      branchId: input.branchId,
      role: input.role,
      name: input.name ?? input.email,
      email: input.email,
      passwordHash: hashScrypt("admin123"),
      permissionsJson: (input.permissionsJson ?? {}) as object
    }
  });
  await prisma.userBranch.create({ data: { userId: user.id, branchId: input.branchId } });
  return user;
}

export async function loginAgent(app: INestApplication, email: string, password = "admin123") {
  const agent = request.agent(app.getHttpServer());
  const me = await agent.get("/api/v1/auth/me").expect(200);
  const login = await agent
    .post("/api/v1/auth/login")
    .set("x-csrf-token", me.body.csrfToken)
    .send({ email, password })
    .expect(200);
  return { agent, csrfToken: login.body.csrfToken as string };
}

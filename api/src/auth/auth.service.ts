import { Injectable } from "@nestjs/common";
import type { Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { ApiError } from "../common/api-error.js";
import { loadEnv } from "../config/env.js";
import { PrismaService } from "../db/prisma.service.js";
import { RedisService } from "../db/redis.service.js";
import { accessibleBranchIds, canAccessBranch } from "./branch-scope.js";
import { SESSION_COOKIE, SESSION_DAYS, type LoadedSession, type PublicUser, type SessionUser } from "./auth.types.js";
import { hashArgon2, verifyArgon2, verifyScrypt } from "./password.js";
import { effectivePermissions } from "./permissions.js";

const MAX_ATTEMPTS = 10;
const THROTTLE_SECONDS = 300;

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async loadSession(raw?: string): Promise<LoadedSession | null> {
    if (!raw) return null;
    const found = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(raw) },
      include: { user: { include: { userBranches: true } } }
    });
    if (!found) return null;
    if (found.expiresAt.getTime() < Date.now()) {
      await this.prisma.session.delete({ where: { id: found.id } }).catch(() => undefined);
      return null;
    }

    const { user, ...session } = found;
    if (!user || !user.isActive) return { session, user: null, raw };
    const { userBranches, ...rest } = user;
    return {
      session,
      user: { ...rest, branchIds: userBranches.map((link) => link.branchId) },
      raw
    };
  }

  async createSession(userId: number | null, days = SESSION_DAYS) {
    const raw = randomBytes(32).toString("base64url");
    const csrfToken = randomBytes(24).toString("base64url");
    const session = await this.prisma.session.create({
      data: {
        tokenHash: sha256(raw),
        userId,
        csrfToken,
        expiresAt: new Date(Date.now() + days * 86400000)
      }
    });
    return { raw, session };
  }

  async deleteSession(sessionId: number) {
    await this.prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
  }

  setCookie(res: Response, raw: string, days = SESSION_DAYS) {
    res.cookie(SESSION_COOKIE, raw, {
      httpOnly: true,
      sameSite: "lax",
      secure: loadEnv().SESSION_COOKIE_SECURE,
      path: "/",
      maxAge: days * 86400000
    });
  }

  clearCookie(res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
  }

  async applyActiveBranch(user: SessionUser, header?: string): Promise<SessionUser> {
    if (header == null || header === "") return user;
    const branchId = Number(header);
    if (!Number.isInteger(branchId) || branchId <= 0 || !canAccessBranch(user, branchId)) {
      throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
    }
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true }
    });
    if (!branch) throw new ApiError(403, "BRANCH_FORBIDDEN", "You do not have access to this branch.");
    return { ...user, activeBranchId: branchId };
  }

  async accessibleBranches(user: SessionUser) {
    const where =
      user.role === "owner" || user.role === "admin" ? {} : { id: { in: accessibleBranchIds(user) } };
    return this.prisma.branch.findMany({
      where,
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true }
    });
  }

  async findBranch(user: SessionUser | null) {
    const branchId = user?.activeBranchId ?? user?.branchId;
    const branch =
      (branchId ? await this.prisma.branch.findUnique({ where: { id: branchId } }) : null) ??
      (await this.prisma.branch.findFirst({ orderBy: { id: "asc" } }));
    if (!branch) throw new ApiError(500, "NO_BRANCH", "No branch is configured.");
    return branch;
  }

  toPublicUser(user: SessionUser, branchId: number): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branch_id: user.activeBranchId ?? user.branchId ?? branchId,
      permissions: effectivePermissions(user)
    };
  }

  async attemptLogin(email: string, password: string, ip: string): Promise<SessionUser> {
    const normalized = email.trim().toLowerCase();
    const key = `login:fail:${ip}:${normalized}`;
    const failures = Number((await this.redis.get(key)) ?? 0);
    if (failures >= MAX_ATTEMPTS) {
      throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many attempts. Wait a few minutes and try again.");
    }

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: normalized, mode: "insensitive" }, isActive: true },
      include: { userBranches: true }
    });

    let valid = false;
    if (user) {
      if (user.passwordHash.startsWith("scrypt$")) {
        valid = verifyScrypt(password, user.passwordHash);
        if (valid) {
          await this.prisma.user.update({
            where: { id: user.id },
            data: { passwordHash: await hashArgon2(password) }
          });
        }
      } else if (user.passwordHash.startsWith("$argon2id$")) {
        valid = await verifyArgon2(user.passwordHash, password);
      }
    }

    if (!user || !valid) {
      const count = await this.redis.incr(key);
      if (count === 1) await this.redis.expire(key, THROTTLE_SECONDS);
      await this.prisma.auditLog.create({
        data: { action: "auth.login_failed", entity: "user", detailsJson: { email: normalized } }
      });
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }

    await this.redis.del(key);
    await this.prisma.auditLog.create({
      data: {
        branchId: user.branchId,
        userId: user.id,
        action: "auth.login",
        entity: "user",
        entityId: user.id,
        detailsJson: {}
      }
    });

    const { userBranches, ...rest } = user;
    return { ...rest, branchIds: userBranches.map((link) => link.branchId) };
  }

  async logout(sessionId: number, user: SessionUser) {
    await this.deleteSession(sessionId);
    await this.prisma.auditLog.create({
      data: {
        branchId: user.branchId,
        userId: user.id,
        action: "auth.logout",
        entity: "user",
        entityId: user.id,
        detailsJson: {}
      }
    });
  }
}

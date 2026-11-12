import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { ApiError } from "../common/api-error.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { SESSION_COOKIE, SESSION_DAYS, type SessionRequest } from "./auth.types.js";
import { AuthService } from "./auth.service.js";
import { CsrfGuard } from "./csrf.guard.js";

const loginSchema = z
  .object({ email: z.string().trim().min(1), password: z.string().min(1) })
  .strict();

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get("me")
  async me(@Req() req: SessionRequest, @Res({ passthrough: true }) res: Response) {
    let loaded = await this.auth.loadSession(req.cookies?.[SESSION_COOKIE]);
    if (!loaded) {
      const created = await this.auth.createSession(null, 1);
      this.auth.setCookie(res, created.raw, 1);
      loaded = { session: created.session, user: null, raw: created.raw };
    }

    if (loaded.user) {
      try {
        loaded.user = await this.auth.applyActiveBranch(loaded.user, req.header("x-branch-id"));
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== "BRANCH_FORBIDDEN") throw error;
      }
    }
    const branch = await this.auth.findBranch(loaded.user);
    const branches = loaded.user ? await this.auth.accessibleBranches(loaded.user) : [];
    return {
      user: loaded.user ? this.auth.toPublicUser(loaded.user, branch.id) : null,
      branch,
      branches,
      csrfToken: loaded.session.csrfToken
    };
  }

  @Post("login")
  @HttpCode(200)
  @UseGuards(CsrfGuard)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: { email: string; password: string },
    @Req() req: SessionRequest,
    @Res({ passthrough: true }) res: Response
  ) {
    const user = await this.auth.attemptLogin(body.email, body.password, req.ip ?? "unknown");
    if (req.session) await this.auth.deleteSession(req.session.id);

    const created = await this.auth.createSession(user.id);
    this.auth.setCookie(res, created.raw, SESSION_DAYS);
    const branch = await this.auth.findBranch(user);

    return {
      user: this.auth.toPublicUser(user, branch.id),
      csrfToken: created.session.csrfToken
    };
  }

  @Post("logout")
  @HttpCode(204)
  @UseGuards(CsrfGuard)
  async logout(@Req() req: SessionRequest, @Res({ passthrough: true }) res: Response) {
    if (!req.user) throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
    await this.auth.logout(req.session!.id, req.user);
    this.auth.clearCookie(res);
  }
}

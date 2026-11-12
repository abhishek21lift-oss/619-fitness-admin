import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ApiError } from "../common/api-error.js";
import { SESSION_COOKIE, type SessionRequest } from "./auth.types.js";
import { AuthService } from "./auth.service.js";

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<SessionRequest>();
    const loaded = await this.auth.loadSession(req.cookies?.[SESSION_COOKIE]);
    if (!loaded?.user) throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
    req.session = loaded.session;
    req.sessionRaw = loaded.raw;
    req.user = await this.auth.applyActiveBranch(loaded.user, req.header("x-branch-id"));
    return true;
  }
}

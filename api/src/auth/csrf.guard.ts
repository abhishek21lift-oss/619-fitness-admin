import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ApiError } from "../common/api-error.js";
import { SESSION_COOKIE, type LoadedSession, type SessionRequest } from "./auth.types.js";
import { AuthService } from "./auth.service.js";

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<SessionRequest>();
    const loaded: LoadedSession | null = req.session
      ? { session: req.session, user: req.user ?? null, raw: req.sessionRaw ?? "" }
      : await this.auth.loadSession(req.cookies?.[SESSION_COOKIE]);
    const token = req.header("x-csrf-token") ?? (req.body as { _csrf?: string } | undefined)?._csrf;

    if (!loaded || !token || token !== loaded.session.csrfToken) {
      throw new ApiError(403, "CSRF_INVALID", "Security token missing or expired.");
    }

    req.session = loaded.session;
    req.sessionRaw = loaded.raw;
    req.user = loaded.user;
    return true;
  }
}

import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiError } from "../common/api-error.js";
import type { SessionRequest } from "./auth.types.js";
import { can } from "./permissions.js";
import { PERMISSION_KEY } from "./require-permission.decorator.js";

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const required =
      this.reflector.getAllAndOverride<string[]>(PERMISSION_KEY, [
        context.getHandler(),
        context.getClass()
      ]) ?? [];
    const user = context.switchToHttp().getRequest<SessionRequest>().user;
    if (!user) throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
    if (!required.every((permission) => can(user, permission))) {
      throw new ApiError(403, "PERMISSION_DENIED", "You do not have permission to do that.");
    }
    return true;
  }
}
